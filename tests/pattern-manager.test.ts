import { it, expect, vi } from 'vitest'
import { applyNotes, previewNotes } from '../src/patterns/generate'
import { applyManagement, inventory, managePreview, type Operation } from '../src/patterns/manage'
import { parsePage } from '../src/patterns/pages'
import { dir, sample } from './pattern-vault'
import { defaultFields } from '../src/config'
import { renameProperties } from '../src/patterns/references'

const graph = dir + '/Graph.md'
const next = dir + '/Graph Algorithms.md'
async function setup(numbers=[200,695,994]) {
  const data = sample(numbers)
  const { plugin } = data
  await applyNotes(plugin,await previewNotes(plugin,dir,'interview'))
  async function apply(op: Operation) { await applyManagement(plugin,await managePreview(plugin,op)) }
  return { ...data, apply }
}

it('renames a pattern then an inferred child and preserves assignments, history and notes', async () => {
  const { plugin, files, problems, apply } = await setup()
  files.set(graph,files.get(graph)!.replace('### My Notes','### My Notes\n\nI use a queue.'))
  const [parent] = (await inventory(plugin)).defs
  const child = parent.children[0]
  const source = problems[0].path
  files.set(source,files.get(source)!.replace('practice_log: []','practice_log: ["2026-03-04 good"]'))
  await apply({kind:'rename',parent:parent.id,name:'Graph Algorithms'})
  expect(files.has(graph)).toBe(false)
  expect(files.get(next)).toContain('I use a queue.')
  expect(files.get(source)).toContain('patterns: ["Graph Algorithms"]')
  expect(files.get(source)).toContain('practice_log: ["2026-03-04 good"]')
  const before = files.get(source)
  await apply({kind:'rename',parent:parent.id,child:child.id,name:'Flood Fill'})
  const page = parsePage(files.get(next)!)
  expect(page.blocks.get('Flood Fill')!.list).toContain('Number of Islands')
  expect(page.definition.children[0].id).toBe(child.id)
  expect(files.get(source)).toBe(before)
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
  await apply({kind:'undo'})
  expect(files.get(next)).toContain('## Grid Search and Connected Components')
})

it('supports creation in an empty vault and rejects duplicate or former names', async () => {
  const { plugin, files, apply } = await setup([])
  await apply({kind:'create',name:'Graph'})
  const parent = (await inventory(plugin)).defs[0]
  await apply({kind:'create',parent:parent.id,name:'DFS'})
  expect(files.get(graph)).toContain('## DFS')
  await expect(apply({kind:'create',parent:parent.id,name:'dfs'})).rejects.toThrow('Name already')
  await apply({kind:'rename',parent:parent.id,name:'Graph Algorithms'})
  await expect(apply({kind:'create',name:'Graph'})).rejects.toThrow()
  await apply({kind:'undo'})
  expect(files.get(graph)).toContain('## DFS')
  expect(files.has(next)).toBe(false)
})

it('retargets only resolved inbound links and refuses to undo over newer edits', async () => {
  const { plugin, files, apply } = await setup()
  const parent = (await inventory(plugin)).defs[0]
  const link = '[[Graph#Multi-Source BFS|Try this]]'
  const path = 'Journal.md'
  files.set(path,link + '\nGraph\n~~~\n' + link + '\n~~~')
  vi.spyOn(plugin.app.metadataCache,'getFileCache').mockImplementation(f=>f.path===path ? {links:[
    {link:'Graph#Multi-Source BFS',original:link,position:{start:{offset:0},end:{offset:link.length}}}
  ]} as never : {})
  vi.spyOn(plugin.app.metadataCache,'getFirstLinkpathDest').mockImplementation(()=>plugin.app.vault.getFileByPath(graph))
  await apply({kind:'rename',parent:parent.id,name:'Graph Algorithms'})
  expect(files.get(path)).toBe('[[Coding/Patterns/Graph Algorithms#Multi-Source BFS|Try this]]\nGraph\n~~~\n'+link+'\n~~~')
  files.set(path,'newer')
  await expect(apply({kind:'undo'})).rejects.toThrow('newer edits')
  expect(files.get(path)).toBe('newer')
})

it('only edits mapped labels within the requested parent', async () => {
  const { plugin } = await setup()
  const parent = (await inventory(plugin)).defs[0]
  const child = parent.children[0]
  const input = '---\nparents: ["Graph"]\nskills:\n  - "' + child.name + '" # keep\n---\nMy words'
  const rename = (s:string) => renameProperties(s,{...defaultFields,patterns:'parents',subpatterns:'skills'},parent,child,'Flood Fill')
  expect(rename(input)).toBe(input.replace(child.name,'Flood Fill'))
  const tree = input.replace('Graph','Tree')
  expect(rename(tree)).toBe(tree)
  expect(()=>rename(input.replace('"Graph"','"Graph","Tree"'))).toThrow('multiple parents')
})

it('rejects stale previews and recovers partial writes after a failure', async () => {
  const { plugin, files, problems, apply, vault } = await setup()
  const parent = (await inventory(plugin)).defs[0]
  const op: Operation = {kind:'rename',parent:parent.id,name:'Graph Algorithms'}
  const preview = await managePreview(plugin,op)
  files.set(graph,files.get(graph)!+'Edited')
  await expect(applyManagement(plugin,preview)).rejects.toThrow('Preview again')
  expect(files.has(next)).toBe(false)
  const old = new Map(files)
  const process = vault.process
  vault.process = async (file,edit) => {
    if (file.path===problems[1].path) throw Error('read only')
    return process(file,edit)
  }
  await expect(apply(op)).rejects.toThrow('read only')
  vault.process = process
  await apply({kind:'undo'})
  for (const [path,text] of old) expect(files.get(path)).toBe(text)
  expect(files.has(next)).toBe(false)
})

it('rejects different classifications sharing a sanitized path before any management edit', async () => {
  const { plugin, files, problems, apply } = await setup([200])
  await apply({kind:'create', name:'A / B'})
  const first = dir+'/A - B.md'
  files.set(first,files.get(first)!+'My handwritten introduction.')
  files.set('Journal.md','[[Coding/Patterns/A - B]]')
  files.set(problems[0].path,files.get(problems[0].path)!.replace('Graph','A - B'))
  const before = new Map(files)
  await expect(managePreview(plugin,{kind:'rename',parent:'pattern/A%20-%20B',name:'C'})).rejects.toThrow('collision')
  expect(files).toEqual(before)
})

it('uses identical English labels before and after the first generation on older imports', async () => {
  const {plugin,files,problems} = sample([173])
  const p = problems[0]
  files.set(p.path,files.get(p.path)!.replace('Lazy BST Iteration','BST 惰性迭代'))
  await applyNotes(plugin,await previewNotes(plugin,dir,'interview'))
  expect(files.get(dir+'/Design.md')).toContain('Lazy BST Iteration')
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
})

it('never consumes the rating property following a multiline scalar', async () => {
  const { plugin } = await setup()
  const parent = (await inventory(plugin)).defs[0]
  const text = '---\npatterns:\n  - |-\n    Graph\npractice_log: ["2026-03-04 good"]\n---\n'
  expect(() => renameProperties(text,defaultFields,parent,undefined,'Trees')).toThrow('single-line')
})
