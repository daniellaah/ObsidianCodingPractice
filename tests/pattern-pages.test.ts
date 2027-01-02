import { it, expect } from 'vitest'
import { applyNotes, defaultDirectory, previewNotes, validateDirectory } from '../src/patterns/generate'
import { pagePath, parsePage } from '../src/patterns/pages'
import { dir, sample } from './pattern-vault'

const graph = dir + '/Graph.md'
it('previews before writing and refreshes only the generated lists', async () => {
  const { files, plugin, problems } = sample([200,695,994])
  const old = new Map(files)
  const create = await previewNotes(plugin,dir,'interview')
  expect(files).toEqual(old)
  expect(create.changes.map(c=>c.path)).toEqual([graph])
  await applyNotes(plugin,create)
  const note = files.get(graph)!
  expect(note).toContain('[[Coding/Problems/LeetCode/200|200. Number of Islands]]')
  const custom = note.replace('### My Notes','### My Notes\n\nMy personal notes 📝\n~~~\n<!-- cp:end -->\n~~~').replaceAll('\n','\r\n')
  files.set(graph,custom)
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
  for (const [file,text] of old) expect(files.get(file)).toBe(text)
  const removed = problems.splice(problems.findIndex(p=>p.number===994),1)[0]
  files.delete(removed.path)
  await applyNotes(plugin,await previewNotes(plugin,dir,'interview'))
  expect(files.get(graph)).toContain('My personal notes 📝\r\n~~~')
  expect(parsePage(files.get(graph)!).blocks.get('Multi-Source BFS')?.list).toBe('')
})

it('blocks accidental overwrite, edited markers and concurrent edits', async () => {
  const { files, plugin } = sample([200])
  const preview = await previewNotes(plugin,dir,'interview')
  files.set(graph,'A separate note')
  await expect(applyNotes(plugin,preview)).rejects.toThrow('collision')
  const text = preview.changes[0].after!
  for (const changed of [text.replace('Islands','Land'),text.replace('cp:end','deleted'),text.replace('## Grid','## Other')]) {
    files.set(graph,changed)
    await expect(previewNotes(plugin,dir,'interview')).rejects.toThrow()
    expect(files.get(graph)).toBe(changed)
  }
  files.set(graph,text)
  const before = await previewNotes(plugin,dir,'interview')
  const problem = plugin.problems()[0].path
  files.set(problem,files.get(problem)!.replace('Number of Islands','Counting Islands'))
  await expect(applyNotes(plugin,before)).rejects.toThrow('Refresh')
  expect(files.get(graph)).toBe(text)
})

it('rejects unsafe paths and leaves an empty library untouched', async () => {
  expect(defaultDirectory('Coding/Problems')).toBe(dir)
  for (const path of ['..','../test','Coding','Coding/Problems/Patterns','/out','NUL','a\\b','a/./b'])
    expect(()=>validateDirectory(path,'Coding/Problems')).toThrow()
  expect(pagePath(dir,'Heap / Priority Queue')).toBe(dir+'/Heap - Priority Queue.md')
  const { plugin, files } = sample([])
  await applyNotes(plugin,await previewNotes(plugin,dir,'notes'))
  expect(files.size).toBe(0)
})

it('generates a repeatable full catalog with 40 Design links', async () => {
  const { plugin, files } = sample()
  const preview = await previewNotes(plugin,dir,'interview')
  await applyNotes(plugin,preview)
  expect(files.get(dir+'/Design.md')?.match(/^- \[\[/gm)).toHaveLength(40)
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
  await expect(previewNotes(plugin,dir,'notes')).rejects.toThrow('mode')
},15000)

it('protects an existing list even if only one problem loses its classification', async () => {
  const { files, plugin, problems } = sample([200,994])
  await applyNotes(plugin,await previewNotes(plugin,dir,'interview'))
  const path = problems.find(p => p.number === 200)!.path
  files.set(path,files.get(path)!.replace('patterns: ["Graph"]','patterns: []'))
  await expect(previewNotes(plugin,dir,'interview')).rejects.toThrow('missing parent for #200')
  expect(files.get(graph)).toContain('Number of Islands')
})

it('does not reuse a different pattern with the same sanitized filename', async () => {
  const { files, plugin, problems } = sample([200])
  const path = problems[0].path
  files.set(path,files.get(path)!.replace('Graph','A / B'))
  await applyNotes(plugin,await previewNotes(plugin,dir,'notes'))
  files.set(path,files.get(path)!.replace('A / B','A - B'))
  await expect(previewNotes(plugin,dir,'notes')).rejects.toThrow('collision')
})

it('retains inferred Design links on refresh for problems added without a parent', async () => {
  const { files, plugin, problems } = sample([981])
  const path = problems[0].path
  files.set(path, files.get(path)!.replace(/^patterns:.*$/m, ''))
  await applyNotes(plugin,await previewNotes(plugin,dir,'interview'))
  expect(files.get(dir+'/Design.md')).toContain('981.')
  expect((await previewNotes(plugin,dir,'interview')).changes).toEqual([])
})
