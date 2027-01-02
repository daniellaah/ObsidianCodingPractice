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

it('moves a whole section with its notes and redirects future generation', async () => {
  const { plugin, files, apply } = await setup()
  await apply({kind:'create',name:'Traversal'})
  files.set(graph,files.get(graph)!.replace('### My Notes','### My Notes\nCustom notes here'))
  const { defs } = await inventory(plugin)
  const parent = defs.find(d=>d.name==='Graph')!, dest = defs.find(d=>d.name==='Traversal')!
  const child = parent.children[0]
  await apply({kind:'move',parent:parent.id,child:child.id,target:dest.id})
  const text = files.get(dir+'/Traversal.md')!
  expect(text).toContain('Custom notes here')
  expect(text).toContain('200. Number of Islands')
  expect(files.get(graph)).not.toContain('Custom notes here')
  expect(parsePage(text).definition.children[0].id).toBe(child.id)
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
  await apply({kind:'undo'})
  expect(files.get(graph)).toContain('Custom notes here')
})

it('merges sibling groups without losing prose, identities or memberships', async () => {
  const { plugin, files, apply } = await setup()
  const [parent] = (await inventory(plugin)).defs
  const [a,b] = parent.children
  const before = files.get(graph)!.replace('### My Notes','### My Notes\nMy first notes').replace('## Multi-Source BFS','## Multi-Source BFS\nMy second notes')
  files.set(graph,before)
  await apply({kind:'merge',parent:parent.id,child:a.id,target:b.id})
  const merged = files.get(graph)!
  expect(merged).toContain('My first notes')
  expect(merged).toContain('My second notes')
  expect(parsePage(merged).definition.children[0].redirects).toContain(a.id)
  expect(merged.match(/^- \[\[/gm)).toHaveLength(3)
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
  await apply({kind:'undo'})
  expect(files.get(graph)).toBe(before)
})

it('merges patterns into a surviving pattern while preserving its original membership', async () => {
  const { plugin, files, apply } = await setup([200,994,1])
  const { defs } = await inventory(plugin)
  const a = defs.find(d=>d.name==='Graph')!, b = defs.find(d=>d.name==='Array & Hash')!
  files.set(graph,files.get(graph)!.replace('# Graph','# Graph\nMy graph intro'))
  await apply({kind:'merge',parent:a.id,target:b.id})
  const combined = files.get(dir+'/Array & Hash.md')!
  expect(combined).toContain('My graph intro')
  expect(combined.indexOf('My graph intro')).toBeLessThan(combined.indexOf('\n## '))
  expect(combined.match(/^- \[\[/gm)).toHaveLength(3)
  expect(files.has(graph)).toBe(false)
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
  await apply({kind:'undo'})
  expect(files.get(graph)).toContain('My graph intro')
})

it('splits by explicit problem ID and keeps summaries, review history and old assignments on undo', async () => {
  const { plugin, files, problems, apply } = await setup()
  const [parent] = (await inventory(plugin)).defs
  const source = problems.find(p=>p.number===200)!.path
  const op = {kind:'split' as const,parent:parent.id,child:parent.children[0].id,name:'Counting Islands'}
  files.set(graph,files.get(graph)!.replace('### My Notes','### My Notes\nMy summary'))
  const original = files.get(source)!
  await expect(apply({...op,problems:['leetcode:994']})).rejects.toThrow('subset')
  await apply({...op,problems:['leetcode:200']})
  const page = parsePage(files.get(graph)!)
  expect(files.get(source)).toContain('cp_group_overrides')
  expect(page.blocks.get('Counting Islands')!.list).toContain('Number of Islands')
  expect(page.blocks.get(parent.children[0].name)!.list).not.toContain('Number of Islands')
  expect(page.text.indexOf('My summary')).toBeLessThan(page.blocks.get('Counting Islands')!.heading)
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
  await apply({kind:'undo'})
  expect(files.get(source)).toBe(original)
})

it('only deletes unused custom groups without content and restores both levels', async () => {
  const { plugin, files, apply } = await setup()
  const [graphDef] = (await inventory(plugin)).defs
  await expect(apply({kind:'delete',parent:graphDef.id})).rejects.toThrow('unused')
  await apply({kind:'create',name:'Extra'})
  const extra = dir+'/Extra.md'
  const { id } = parsePage(files.get(extra)!).definition
  await apply({kind:'create',parent:id,name:'Spare'})
  const clean = files.get(extra)!
  const child = parsePage(clean).definition.children[0]
  files.set(extra,clean.replace('### My Notes','### My Notes\nHandwritten'))
  await expect(apply({kind:'delete',parent:id,child:child.id})).rejects.toThrow('unused')
  files.set(extra,clean)
  await apply({kind:'delete',parent:id,child:child.id})
  expect(files.get(extra)).not.toContain('Spare')
  await apply({kind:'delete',parent:id})
  expect(files.has(extra)).toBe(false)
  await apply({kind:'undo'})
  expect(files.has(extra)).toBe(true)
})

it('keeps custom parents still used to resolve moved assignments', async () => {
  const { plugin, files, apply, problems } = await setup([200])
  await apply({kind:'create',name:'Custom A'})
  const a = parsePage(files.get(dir+'/Custom A.md')!).definition
  await apply({kind:'create',name:'X',parent:a.id})
  await apply({kind:'create',name:'Custom B'})
  const b = parsePage(files.get(dir+'/Custom B.md')!).definition
  const path = problems[0].path
  files.set(path,files.get(path)!.replace('Graph','Custom A').replace(/^subpatterns:.*/m,'subpatterns: ["X"]'))
  await applyNotes(plugin,await previewNotes(plugin,dir,'interview'))
  const child = parsePage(files.get(dir+'/Custom A.md')!).definition.children[0]
  await apply({kind:'move',parent:a.id,child:child.id,target:b.id})
  await expect(apply({kind:'delete',parent:a.id})).rejects.toThrow('unused')
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
})

it('retargets nested headings and block IDs and keeps outgoing local links on move', async () => {
  const { plugin, files, apply } = await setup()
  await apply({kind:'create',name:'Traversal'})
  const dest = dir+'/Traversal.md'
  const a = parsePage(files.get(graph)!).definition, b = parsePage(files.get(dest)!).definition
  files.set(graph,files.get(graph)!.replace('### My Notes','### A unique heading\nSome detail ^sample\nSee [[#Multi-Source BFS]]\n### My Notes'))
  files.set('Journal.md','[[Graph#A unique heading]] and [[Graph#^sample]]')
  vi.spyOn(plugin.app.metadataCache,'getFirstLinkpathDest').mockImplementation(()=>plugin.app.vault.getFileByPath(graph))
  vi.spyOn(plugin.app.metadataCache,'getFileCache').mockImplementation(file=>({links:
    [...files.get(file.path)!.matchAll(/\[\[((?:Graph)?#[^\]]+)\]\]/g)].map(m=>({
      link:m[1],original:m[0],position:{start:{offset:m.index},end:{offset:m.index+m[0].length}}
    }))
  } as never))
  await apply({kind:'move',parent:a.id,child:a.children[0].id,target:b.id})
  expect(files.get(dest)).toContain('[[Coding/Patterns/Graph#Multi-Source BFS]]')
  expect(files.get('Journal.md')).toBe('[[Coding/Patterns/Traversal#A unique heading]] and [[Coding/Patterns/Traversal#^sample]]')
})

it('blocks a parent merge that would send an incoming heading link to a different summary', async () => {
  const { plugin, files, apply } = await setup([200,1])
  const { defs } = await inventory(plugin)
  const a = defs.find(d=>d.name==='Graph')!, b = defs.find(d=>d.name==='Array & Hash')!
  const ref = '[[Graph#My Notes]]'
  files.set('Journal.md',ref)
  vi.spyOn(plugin.app.metadataCache,'getFirstLinkpathDest').mockImplementation(()=>plugin.app.vault.getFileByPath(graph))
  vi.spyOn(plugin.app.metadataCache,'getFileCache').mockImplementation(f=>f.path==='Journal.md' ? {links:[
    {original:ref,link:'Graph#My Notes',position:{start:{offset:0},end:{offset:ref.length}}}
  ]} as never : {})
  const original = new Map(files)
  await expect(apply({kind:'merge',parent:a.id,target:b.id})).rejects.toThrow('ambiguous reference')
  expect(files).toEqual(original)
})

it('adds a chosen problem to a new section without changing its existing groups', async () => {
  const {plugin, files, problems, apply} = await setup([200,695,981])
  const { defs } = await inventory(plugin)
  const parent = defs.find(d=>d.name==='Graph')!
  const path = problems.find(p=>p.number===981)!.path
  const before = files.get(path)!
  const op = {kind:'create' as const,name:'My practice set',parent:parent.id,problems:['leetcode:981']}
  const preview = await managePreview(plugin,op)
  expect(preview.changes.map(c=>c.path)).toEqual([graph,path])
  expect(files.get(path)).toBe(before)
  await applyManagement(plugin,preview)
  expect(files.get(path)).toContain('cp_group_overrides:')
  expect(files.get(path)!.replace(/^cp_group_overrides: .*\n/m,'')).toBe(before)
  const snapshot = await inventory(plugin)
  expect(snapshot.groups.filter(g=>g.problems.some(p=>p.id==='leetcode:981')).map(g=>g.name)).toEqual(['Binary Search','Design','Graph'])
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
  await apply({kind:'undo'})
  expect(files.get(path)).toBe(before)
  expect(files.get(graph)).not.toContain('My practice set')
})

it('rejects stale and duplicated problem choices without writing', async () => {
  const {plugin,files} = await setup([200])
  const { defs } = await inventory(plugin)
  const before = new Map(files)
  for (const problems of [['leetcode:1'],['leetcode:200','leetcode:200']]) {
    await expect(managePreview(plugin,{kind:'create',parent:defs[0].id,name:'Study',problems})).rejects.toThrow('selection changed')
  }
  expect(files).toEqual(before)
})

it('leaves flow-style problem frontmatter and its ratings intact', async () => {
  const { plugin, files, problems } = await setup([981,200])
  const { defs } = await inventory(plugin)
  const parent = defs.find(d=>d.name==='Graph')!
  const problem = problems.find(p=>p.number===981)!
  files.set(problem.path,'---\n{problem_id: "leetcode:981", title: Test, practice_log: ["2026-01-01 good"]}\n---\nPrivate notes')
  const before = new Map(files)
  await expect(managePreview(plugin,{kind:'create',parent:parent.id,name:'Custom',problems:[problem.id]})).rejects.toThrow('block mapping')
  expect(files).toEqual(before)
})
