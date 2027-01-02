import type CodingPlugin from '../main'
import { validateDefinitions } from './names'
import { canonical } from '../config'
import { parseProblem } from '../model'
import { splitNote } from '../storage'
import { parse } from 'yaml'
import { groupProblems, UNCLASSIFIED, type Grouping } from './groups'
import { checkPath, definitionFor, pagePath, parsePage, pathKey, renderPage, type Change, type Page } from './pages'

export function defaultDirectory(folder: string) {
  return [...folder.split('/').slice(0, -1), 'Patterns'].join('/')
}

export function validateDirectory(dir: string, root: string) {
  checkPath(dir)
  const a = pathKey(dir) + '/', b = pathKey(root) + '/'
  if (a.startsWith(b) || b.startsWith(a)) throw Error('Choose a folder separate from the problem library.')
}

export async function readPages(plugin: CodingPlugin, dir: string) {
  const { vault } = plugin.app
  validateDirectory(dir, plugin.folder)
  const pages = new Map<string, Page>()
  const occupied = new Set<string>()
  const files = vault.getAllLoadedFiles()
  for (const file of files) {
    const key = pathKey(file.path)
    if ((pathKey(dir) + '/').startsWith(key + '/') && !dir.startsWith(file.path)) throw Error('Folder name collision: ' + file.path)
    if (!key.startsWith(pathKey(dir) + '/')) continue
    if (occupied.has(key)) throw Error('Duplicate path: ' + file.path)
    occupied.add(key)
    if (file.parent?.path !== dir || !key.endsWith('.md')) continue
    const note = vault.getFileByPath(file.path)
    if (!note) continue
    const text = await vault.read(note)
    if (!/^cp_pattern:/m.test(splitNote(text)?.yaml ?? '')) continue
    try {
      const page = parsePage(text)
      if (page.definition.folder !== plugin.folder || pagePath(dir, page.definition.name) !== file.path)
        throw Error('Page moved or belongs to another library')
      pages.set(file.path, page)
    } catch (error) { throw Error(file.path + ' — ' + String(error)) }
  }
  validateDefinitions([...pages.values()].map(p => p.definition))
  return { pages, occupied }
}

export async function readLibrary(plugin: CodingPlugin) {
  if (!plugin.ready || plugin.identities.conflicts().size) throw Error('Resolve indexing or identity issues before continuing.')
  const folder = plugin.folder, fields = plugin.config.fields
  const problems = []
  for (const file of plugin.app.vault.getMarkdownFiles()) {
    if (!file.path.startsWith(folder + '/') || /\/(AGENTS|CLAUDE|README)\.md$/i.test(file.path)) continue
    const text = await plugin.app.vault.read(file)
    const note = splitNote(text)
    if (!note) {
      if (/^\uFEFF?---/.test(text)) throw Error('Check properties in ' + file.path)
      continue
    }
    const values = canonical(parse(note.yaml), fields)
    if (String(values.problem_id).startsWith('leetcode:')) {
      for (const value of [values.patterns,values.subpatterns]) {
        if (value != null && (!Array.isArray(value) || !value.every(item => typeof item === 'string')))
          throw Error('Check the classification properties in ' + file.path)
      }
    }
    const p = parseProblem(file.path, values)
    if (typeof p !== 'string') problems.push(p)
    else if (String(values.problem_id).startsWith('leetcode:')) throw Error(file.path + ' — ' + p)
  }
  const indexed = new Map(plugin.problems().map(p => [p.path, p.id]))
  if (!plugin.ready || plugin.folder !== folder || fields !== plugin.config.fields ||
    problems.length !== indexed.size || problems.some(p => indexed.get(p.path) !== p.id))
    throw Error('Library changed. Refresh the preview.')
  return problems
}

export type Preview = { changes: Change[]; warnings: string[]; folder: string; dir: string; mode: Grouping }

export async function previewNotes(plugin: CodingPlugin, dir: string, mode: Grouping): Promise<Preview> {
  const folder = plugin.folder
  const { pages, occupied } = await readPages(plugin, dir)
  const problems = await readLibrary(plugin)
  const groups = groupProblems(problems, mode, [...pages.values()].map(page => page.definition))
  const warnings: string[] = [], changes: Change[] = []
  for (const p of problems) {
    if (!p.patterns.length) warnings.push(p.path + ' — missing parent')
    if (p.patterns.length > 1 && p.goals.length && !p.explicitClassification)
      warnings.push(p.path + ' — using first parent ' + p.patterns[0])
  }
  const unresolved = new Set(problems.filter(p => !p.patterns.length || p.patterns.includes(UNCLASSIFIED)).map(p => p.number))
  if (unresolved.size) {
    for (const [path, page] of pages) {
      const group = groups.find(g => g.name === page.definition.name)
      for (const [name, { list }] of page.blocks) {
        const retained = new Set(group?.sections.find(s => s.name === name)?.problems.map(p => p.number))
        for (const match of list.matchAll(/^- (?:\[\[.*?\||\[)(\d+)\. /gm)) {
          if (unresolved.has(Number(match[1])) && !retained.has(Number(match[1]))) throw Error('Resolve missing parent for #' + match[1] + ' before refreshing ' + path)
        }
      }
    }
  }
  const used = new Set<string>()
  for (const group of groups) {
    if (group.name === UNCLASSIFIED) continue
    const path = pagePath(dir, group.name)
    if (pages.has(path) && pages.get(path)!.definition.name !== group.name) throw Error('Name collision: ' + path)
    if (used.has(pathKey(path)) || (!pages.has(path) && occupied.has(pathKey(path)))) throw Error('Name collision: ' + path)
    used.add(pathKey(path))
  }
  if (problems.length) {
    for (const path of new Set([...pages.keys(), ...groups.filter(g => g.name !== UNCLASSIFIED).map(g => pagePath(dir,g.name))])) {
      const page = pages.get(path)
      const group = groups.find(g => g.name !== UNCLASSIFIED && pagePath(dir,g.name) === path)
      const def = page?.definition ?? definitionFor(group!, folder, mode)
      if (def.mode !== mode) throw Error('Choose the existing grouping mode for ' + path)
      const before = page?.text ?? null
      const after = renderPage(def, group, page)
      if (before !== after) changes.push({ path, before, after })
    }
  }
  if (!plugin.ready || plugin.folder !== folder) throw Error('Library changed. Refresh the preview.')
  return { folder, dir, mode, changes, warnings }
}

const writing = new WeakSet<CodingPlugin>()
export async function exclusive<T>(plugin: CodingPlugin, fn: () => Promise<T>) {
  if (writing.has(plugin)) throw Error('Another pattern operation is still running.')
  writing.add(plugin)
  try { return await fn() } finally { writing.delete(plugin) }
}

export async function writeChange(plugin: CodingPlugin, change: Change, folder: string) {
  const { vault } = plugin.app
  const { path, before, after } = change
  const check = () => {
    if (folder !== plugin.folder || !plugin.ready) throw Error('Practice folder changed.')
  }
  check()
  if (after === null) throw Error('Unexpected deletion')
  if (before === null) {
    if (vault.getAbstractFileByPath(path)) throw Error('File already exists: ' + path)
    await vault.create(path, after)
  } else {
    const file = vault.getFileByPath(path)
    if (!file) throw Error('Missing file: ' + path)
    await vault.process(file, text => {
      check()
      if (file.path !== path || text !== before) throw Error('Changed since preview: ' + path)
      return after
    })
  }
}

export function applyNotes(plugin: CodingPlugin, preview: Preview) {
  return exclusive(plugin, async () => {
    const { dir, mode, folder, changes } = preview
    const current = await previewNotes(plugin, dir, mode)
    if (JSON.stringify(current) !== JSON.stringify(preview)) throw Error('Files changed. Refresh the preview.')
    if (!changes.length) return
    if (!plugin.app.vault.getFolderByPath(dir)) await plugin.app.vault.createFolder(dir)
    await plugin.rememberPatterns(folder, dir, mode)
    const done: string[] = []
    for (const change of changes) {
      try { await writeChange(plugin, change, folder); done.push(change.path) }
      catch (error) { throw Error(String(error) + ' · Completed: ' + (done.join(', ') || 'none') + '. Refresh and retry.') }
    }
    await plugin.reloadPatternNames?.()
  })
}
