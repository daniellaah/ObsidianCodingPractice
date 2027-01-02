import { assignmentProperty, restructure, type Structure } from './structure'
import type CodingPlugin from '../main'
import { defaultDirectory, exclusive, readLibrary, readPages, writeChange, type Preview } from './generate'
import { groupProblems, UNCLASSIFIED } from './groups'
import { checkName, definitionFor, label, pagePath, parsePage, pathKey, renderPage, replaceDefinition, sectionText,
  type Change, type Definition, type Label } from './pages'
import { validateDefinitions } from './names'
import { renameProperties, retarget } from './references'

export type Operation = { kind: 'create' | 'rename'; parent?: string; child?: string; name: string; problems?: string[] } | { kind: 'undo' } | Structure
export type Management = Preview & { op: Operation; selected?: string }

export async function inventory(plugin: CodingPlugin) {
  const folder = plugin.folder, dir = plugin.patternLocation?.dir ?? defaultDirectory(folder)
  const mode = plugin.patternLocation?.mode ?? 'interview'
  const { pages, occupied } = await readPages(plugin, dir)
  const problems = await readLibrary(plugin)
  const defs = [...pages.values()].map(p => p.definition)
  if (defs.some(d => d.mode !== mode)) throw Error('Inconsistent grouping mode')
  const groups = groupProblems(problems,mode,defs)
  for (const group of groups) {
    if (group.name === UNCLASSIFIED) continue
    const found = defs.find(d=>d.name===group.name)
    if (!found) defs.push(definitionFor(group,folder,mode))
    else for (const section of group.sections) {
      if (!found.children.some(c=>c.name===section.name)) found.children.push(label(section.name,found.id))
    }
  }
  validateDefinitions(defs)
  const paths = new Set<string>()
  for (const def of defs) {
    const path = pagePath(dir,def.name)
    const owner = pages.get(path)?.definition
    if (paths.has(pathKey(path)) || (occupied.has(pathKey(path)) && owner?.id !== def.id))
      throw Error('Name collision: ' + path)
    paths.add(pathKey(path))
  }
  return { folder, dir, mode, pages, occupied, problems, defs, groups }
}

function renamed(value: Label, name: string) {
  if (value.name === name) throw Error('Choose a different name.')
  value.aliases.push(value.name)
  value.name = name
}

export async function managePreview(plugin: CodingPlugin, op: Operation): Promise<Management> {
  if (op.kind === 'undo') return recovery(plugin)
  const data = await inventory(plugin)
  if ('target' in op || op.kind === 'delete' || op.kind === 'split') return restructure(plugin,data,op)
  const { folder, dir, mode, pages, occupied, problems, defs, groups } = data
  const { name } = op
  checkName(name)
  if (name === UNCLASSIFIED) throw Error('Choose a name other than Uncategorized.')
  const parent = defs.find(d=>d.id === op.parent)
  const child = parent?.children.find(c=>c.id === op.child)
  if ((op.parent && !parent) || (op.child && !child)) throw Error('Selection changed. Reopen the manager.')
  const def: Definition = parent ? structuredClone(parent) :
    { ...label(name), custom:true, version:1, folder, mode, children:[] }
  const oldPath = parent && pagePath(dir, parent.name)
  const original = oldPath ? pages.get(oldPath) : undefined
  if (original && (original.definition.id !== parent?.id || original.definition.name !== parent.name))
    throw Error('Incorrect pattern page: ' + oldPath)
  const edits = new Map<string, Change>()
  const paths = new Set(problems.map(p=>p.path))
  let page = original
  if (op.kind === 'rename') {
    if (!parent || !oldPath) throw Error('Select a classification.')
    if (child) renamed(def.children.find(c=>c.id===child.id)!, name)
    else renamed(def,name)
    const target = { path:oldPath, to:pagePath(dir,def.name), heading:child?.name, nextHeading:child ? name : undefined,
      title:parent.name, newTitle:def.name }
    for (const file of plugin.app.vault.getMarkdownFiles()) {
      const before = await plugin.app.vault.read(file)
      let after = original ? retarget(plugin.app,file,before,target) : before
      if (paths.has(file.path)) {
        try { after = renameProperties(after, plugin.config.fields, parent, child, name) }
        catch (e) { throw Error(file.path + ' — ' + String(e)) }
      }
      if (file.path === oldPath && original) {
        if (before !== original.text) throw Error('Page changed. Preview again.')
        const linked = parsePage(after)
        const block = child && linked.blocks.get(child.name)
        if (!child || block) {
          const at = block?.heading ?? linked.title, prefix = child ? '## ' : '# '
          after = after.slice(0,at) + prefix + name + after.slice(at + prefix.length + (child?.name ?? parent.name).length)
        }
        const known = def.children.filter(c=>[...linked.blocks.keys()].includes(c.name))
        if (block) known.push(def.children.find(c=>c.id===child.id)!)
        page = parsePage(replaceDefinition(after,{ ...def, children:known }))
      } else if (before !== after) edits.set(file.path,{path:file.path,before,after})
    }
  } else if (parent) def.children.push({ ...label(name,parent.id), custom:true })
  const next = [...defs.filter(d=>d!==parent),def]
  validateDefinitions(next)
  const path = pagePath(dir,def.name)
  if ((!original || oldPath !== path) && occupied.has(pathKey(path))) throw Error('Destination already exists: ' + path)
  if (next.some(d=>d!==def && pathKey(pagePath(dir,d.name))===pathKey(path))) throw Error('Another pattern uses this path.')
  const picked = op.problems ?? []
  if (picked.length) {
    if (op.kind !== 'create' || !parent || Object.values(plugin.config.fields).includes('cp_group_overrides'))
      throw Error('Choose a new sub-pattern and check the property mappings.')
    const destination = def.children.at(-1)!
    const selected = problems.filter(p=>picked.includes(p.id))
    if (selected.length !== picked.length) throw Error('Problem selection changed. Reopen the manager.')
    for (const p of selected) {
      const file = plugin.app.vault.getFileByPath(p.path)
      if (!file) throw Error('Missing problem ' + p.path)
      const before = await plugin.app.vault.read(file)
      p.assignments = { ...p.assignments, ['also:' + destination.id]:destination.id }
      const after = assignmentProperty(before,p.assignments)
      edits.set(p.path,{path:p.path,before,after})
    }
  }
  const group = groupProblems(problems,mode,next).find(g=>g.name===def.name)
  if (picked.length && group?.sections.find(s=>s.name===name)?.problems.length !== picked.length)
    throw Error('This name would include additional problems. Choose a different name.')
  let after = page ? replaceDefinition(page.text,def) : renderPage(def,group)
  if (page) {
    const eol = after.includes('\r\n') ? '\r\n' : '\n'
    for (const c of def.children) {
      if (!page.blocks.has(c.name)) after += eol + eol + sectionText(c,group?.sections.find(s=>s.name===c.name),eol,true)
    }
  }
  parsePage(after)
  const changes: Change[] = [{ path, before: oldPath === path && original ? original.text : null, after }, ...edits.values()]
  if (original && oldPath && oldPath !== path) changes.push({path:oldPath,before:original.text,after:null})
  const count = groups.find(g=>g.name===parent?.name)
  const size = child ? count?.sections.find(c=>c.name===child.name)?.problems.length : count?.problems.length
  return { changes, dir, folder, mode, op, selected:def.name, warnings:op.kind === 'rename' ? [(size ?? 0) + ' problems in the selected group'] : picked.length ? [picked.length + ' additional assignments. Existing groups are kept.'] : [] }
}

const recoveryPath = (dir: string) => dir + '/Coding Practice recovery.json'

async function readBackup(plugin: CodingPlugin, dir: string) {
  const file = plugin.app.vault.getFileByPath(recoveryPath(dir))
  if (!file) return
  const text = await plugin.app.vault.read(file)
  const data = JSON.parse(text) as { type?:string; changes: Change[]; folder: string }
  if (data.type !== 'coding-practice:1' || data.folder !== plugin.folder || !Array.isArray(data.changes))
    throw Error('Conflicting recovery file')
  return { data, text }
}

async function recovery(plugin: CodingPlugin): Promise<Management> {
  const folder = plugin.folder, dir = plugin.patternLocation?.dir ?? defaultDirectory(folder)
  const mode = plugin.patternLocation?.mode ?? 'interview'
  const backup = await readBackup(plugin, dir)
  if (!backup) throw Error('No classification backup available.')
  const changes: Change[] = []
  for (const { path, before, after } of [...backup.data.changes].reverse()) {
    if (!path.endsWith('.md') || path.includes('\\') || path.split('/').some(s => !s || s.startsWith('.')) ||
      (before !== null && typeof before !== 'string') || (after !== null && typeof after !== 'string'))
      throw Error('Invalid backup path or content.')
    const file = plugin.app.vault.getFileByPath(path)
    const current = file ? await plugin.app.vault.read(file) : null
    if (current === before) continue
    if (current !== after) throw Error('Preserving newer edits in ' + path)
    changes.push({ path, before:after, after:before })
  }
  if (!changes.length) throw Error('No changes to restore.')
  return { folder,dir,mode,changes,op:{kind:'undo'},warnings:['Restore these files from the last classification backup.'] }
}

export function applyManagement(plugin: CodingPlugin, preview: Management) {
  return exclusive(plugin,async () => {
    const { vault } = plugin.app
    const { changes, folder, dir, mode, op } = preview
    const fresh = await managePreview(plugin,op)
    if (!plugin.ready || JSON.stringify(fresh) !== JSON.stringify(preview)) throw Error('Vault changed. Preview again.')
    if (!vault.getFolderByPath(dir)) await vault.createFolder(dir)
    await plugin.rememberPatterns(folder,dir,mode)
    if (op.kind !== 'undo') {
      const previous = await readBackup(plugin,dir)
      const after = JSON.stringify({ type:'coding-practice:1', folder, changes })
      await writeChange(plugin,{path:recoveryPath(dir),before:previous?.text ?? null,after},folder)
    }
    const done: string[] = []
    try {
      for (const change of changes) {
        const { path, before, after } = change
        if (after === null) {
          const file = vault.getFileByPath(path)
          if (!file || !before || pagePath(dir,parsePage(before).definition.name) !== path ||
            await vault.read(file) !== before || file.path !== path || plugin.folder !== folder || !plugin.ready)
            throw Error('Cannot safely remove ' + path)
          await plugin.app.fileManager.trashFile(file)
        } else await writeChange(plugin,change,folder)
        done.push(path)
      }
      for (const { path, after } of changes) {
        const file = vault.getFileByPath(path)
        if ((file ? await vault.read(file) : null) !== after) throw Error('Could not verify ' + path)
      }
    } catch (e) {
      throw Error(String(e) + ' · Completed: ' + (done.join(', ') || 'none') + '. Use Undo last classification change to recover.')
    } finally { await plugin.refreshPatterns() }
  })
}
