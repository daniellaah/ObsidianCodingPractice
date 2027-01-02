import { isMap, parseDocument } from 'yaml'
import type CodingPlugin from '../main'
import { splitNote } from '../storage'
import { groupProblems, UNCLASSIFIED } from './groups'
import { previewNotes } from './generate'
import type { inventory, Management } from './manage'
import { identifies, validateDefinitions } from './names'
import { label, markdownLines, pagePath, parsePage, renderPage, replaceDefinition, sectionText,
  type Change, type Definition, type Label, type Page } from './pages'
import { retarget } from './references'

export type Structure =
  | { kind: 'move'; parent: string; child: string; target: string }
  | { kind: 'merge'; parent: string; child?: string; target: string }
  | { kind: 'delete'; parent: string; child?: string }
  | { kind: 'split'; parent: string; child: string; name: string; problems: string[] }

type Inventory = Awaited<ReturnType<typeof inventory>>

function anchors(page: Page, start = 0, end = page.text.length) {
  const inside = new Set<string>(), outside = new Set<string>()
  for (const { line, at } of markdownLines(page.text,page.title)) {
    const anchor = /^#{1,6}\s+(.+)$/.exec(line)?.[1] ?? /(?:^|\s)(\^[\w-]+)$/.exec(line)?.[1]
    if (anchor) (at >= start && at < end ? inside : outside).add(anchor.trim())
  }
  return { inside, outside }
}

function transfer(from: Label, to: Label) {
  to.originalName ??= to.aliases[0] ?? to.name
  to.aliases.push(from.name,...from.aliases)
  to.redirects = [...to.redirects ?? [],from.id,...from.redirects ?? []]
  to.origins = [...to.origins ?? [],...from.origins ?? []]
  to.custom = !!from.custom && !!to.custom
}

function extract(page: Page, name: string) {
  const block = page.blocks.get(name)
  if (!block) throw Error('Missing section: ' + name)
  const end = markdownLines(page.text,block.heading).find(row=>row.at > block.heading && /^#{1,2} /.test(row.line))?.at ?? page.text.length
  const start = block.heading
  const body = page.text.indexOf('\n',start)+1
  return {
    start, end, section:page.text.slice(start,end),
    notes:page.text.slice(body,block.start) + page.text.slice(block.end,end),
    rest:page.text.slice(0,start) + page.text.slice(end),
  }
}

/** Explicit group choices follow the problem note when it moves. */
export function assignmentProperty(text: string, assignments: Record<string,string>) {
  const edited = writeAssignments(text, assignments)
  const updated = splitNote(edited)
  if (!updated) throw Error('Invalid updated problem properties')
  const doc = parseDocument(updated.yaml)
  if (doc.errors.length || Object.entries(assignments).some(([key,value])=>doc.getIn(['cp_group_overrides',key]) !== value))
    throw Error('Cannot safely save assignments in this YAML format')
  return edited
}

function writeAssignments(text: string, assignments: Record<string,string>) {
  const note = splitNote(text)
  if (!note) throw Error('Missing problem properties')
  const doc = parseDocument(note.yaml)
  const prop = 'cp_group_overrides'
  const existing = doc.get(prop,true)
  const json = JSON.stringify(assignments)
  if (doc.errors.length || !isMap(doc.contents)) throw Error('Invalid problem properties')
  if (doc.contents.flow) throw Error('Use a block mapping for problem properties before adding assignments.')
  if (doc.has(prop)) {
    if (!isMap(existing) || !existing.flow || !existing.range ||
      existing.items.some(item => typeof item.value !== 'object' || !item.value || !('value' in item.value) || typeof item.value.value !== 'string'))
      throw Error('Check ' + prop)
    const [a,b] = existing.range
    return note.header + note.yaml.slice(0,a) + json + note.yaml.slice(b) + note.closing + note.body
  }
  return note.header + note.yaml + prop + ': ' + json + (note.header.endsWith('\r\n') ? '\r\n' : '\n') + note.closing + note.body
}

function requireEmpty(item: Label, size: number, customContent: boolean) {
  if (!item.custom || item.redirects?.length || item.origins?.length || size || customContent)
    throw Error('Only unused custom classifications without children, links or personal content can be deleted.')
}

function locate(defs: Definition[], id: string) {
  const index = defs.findIndex(d=>d.id === id)
  if (index < 0) throw Error('Select an existing pattern.')
  return defs[index]
}

export async function restructure(plugin: CodingPlugin, data: Inventory, op: Structure): Promise<Management> {
  const { folder, dir, mode, groups, problems, pages } = data
  const defs = structuredClone(data.defs)
  const parent = locate(defs,op.parent)
  const child = parent.children.find(c=>c.id === op.child)
  if (op.child !== undefined && !child) throw Error('Select an existing sub-pattern.')
  if (child?.name === UNCLASSIFIED) throw Error('Assign specific sub-patterns to these problems first.')
  const target = op.kind === 'move' || (op.kind === 'merge' && !child) ? locate(defs,op.target) : parent
  const sibling = op.kind === 'merge' && child ? parent.children.find(c=>c.id===op.target) : undefined
  if ((op.kind === 'move' && parent === target) || (op.kind === 'merge' &&
      (child ? !sibling || sibling === child || sibling.name === UNCLASSIFIED : target === parent)))
    throw Error('Choose a different destination.')
  const from = pagePath(dir,parent.name), to = pagePath(dir,target.name)
  const source = pages.get(from), dest = pages.get(to)
  if (!source || !dest || (await previewNotes(plugin,dir,mode)).changes.length)
    throw Error('Generate or refresh pattern notes before reorganizing them.')

  const edits = new Map<string, Change>()
  function edit(path: string, before: string, after: string | null) {
    if (before !== after) edits.set(path, { path,before,after })
  }
  const group = groups.find(g=>g.name===parent.name)!
  const members = child ? group.sections.find(s=>s.name===child.name)!.problems : group.problems
  const warnings = [members.length + ' current problems. Group changes can affect future practice picks.']
  if (op.kind !== 'split') {
    const range = child ? extract(source,child.name) : undefined
    const section = range ? {start:range.start,end:range.end,...anchors(source,range.start,range.end),
      destination:target === parent ? new Set<string>() : anchors(dest).inside} : undefined
    const mergingInto = op.kind === 'merge' && !child ? anchors(dest).inside : undefined
    const link = {section,mergingInto,title:parent.name,newTitle:target.name,path:from, heading:child?.name, to:op.kind==='delete' ? from + '.removed' : to,
      nextHeading:sibling?.name}
    for (const file of plugin.app.vault.getMarkdownFiles()) {
      const before = await plugin.app.vault.read(file)
      const after = retarget(plugin.app,file,before,link)
      if (before !== after && op.kind === 'delete') throw Error('Referenced by ' + file.path)
      edit(file.path,before,after)
    }
  }
  function linked(path: string, page: Page) {
    const change = edits.get(path)
    if (change && change.before !== page.text) throw Error('Files changed. Refresh the preview.')
    return change?.after ? parsePage(change.after) : page
  }
  const a = linked(from,source), b = linked(to,dest)
  const eol = b.text.includes('\r\n') ? '\r\n' : '\n'
  const body = new Map<Definition,string>([[parent,a.text],[target,b.text]])
  if (op.kind === 'split') {
    if (!child || !op.problems.length || op.problems.length >= members.length || new Set(op.problems).size !== op.problems.length ||
        op.problems.some(id=>!members.some(p=>p.id===id))) throw Error('Select a nonempty subset and keep at least one problem in the original section.')
    if (op.name === UNCLASSIFIED || Object.values(plugin.config.fields).includes('cp_group_overrides')) throw Error('Reserved name or property mapping')
    const newChild = { ...label(op.name,parent.id), custom:true }
    parent.children.push(newChild)
    for (const p of problems.filter(p=>op.problems.includes(p.id))) {
      const file = plugin.app.vault.getFileByPath(p.path)
      if (!file) throw Error('Missing problem ' + p.path)
      const before = await plugin.app.vault.read(file)
      p.assignments = { ...p.assignments, [child.id]:newChild.id }
      const after = assignmentProperty(before,p.assignments)
      edit(p.path,before,after)
    }
    warnings.push(op.problems.length + ' selected, ' + (members.length-op.problems.length) + ' remaining. The summary stays with the original section.')
    body.set(parent,a.text+eol+eol+sectionText(newChild,undefined,eol,true))
  } else if (child) {
    const extracted = extract(a,child.name)
    parent.children = parent.children.filter(c=>c.id!==child.id)
    body.set(parent,extracted.rest)
    if (op.kind === 'delete') {
      const references = problems.some(p=>Object.entries(p.assignments ?? {}).some(([key,value])=>[key,value].includes(child.id)))
      requireEmpty(child,members.length,references || extracted.section.trim() !== sectionText(child,undefined,eol,true).trim())
    } else if (op.kind === 'move') {
      child.origins = [...child.origins ?? [],...[child.name,...child.aliases].map(name=>({parent:parent.id,name}))]
      target.children.push(child)
      body.set(target,b.text+eol+eol+extracted.section)
    } else if (sibling) {
      transfer(child,sibling)
      const survivor = parsePage(replaceDefinition(extracted.rest,parent))
      const at = survivor.blocks.get(sibling.name)!.start
      body.set(parent,survivor.text.slice(0,at) + '### Notes from ' + child.name + eol + extracted.notes + eol + survivor.text.slice(at))
    }
  } else {
    const front = parseDocument(splitNote(a.text)!.yaml)
    if (!isMap(front.contents) || front.contents.items.length !== 1) throw Error('Preserve custom page properties before removing this page.')
    if (op.kind === 'delete') {
      const referenced = defs.some(d=>d.children.some(c=>c.origins?.some(o=>identifies(parent,o.parent))))
      requireEmpty(parent,members.length,referenced || !!parent.children.length || a.text.trim() !== renderPage(parent).trim())
    } else {
      transfer(parent,target)
      target.children.push(...parent.children)
      const firstSection = (page: Page) => markdownLines(page.text,page.title).find(l=>l.line.startsWith('## '))?.at ?? page.text.length
      const start = firstSection(a), insert = firstSection(b)
      const intro = a.text.slice(a.text.length - splitNote(a.text)!.body.length,a.title) +
        a.text.slice(a.title + ('# ' + parent.name).length,start)
      body.set(target,b.text.slice(0,insert)+eol+eol+'### Notes from '+parent.name+eol+intro+
        eol+b.text.slice(insert)+eol+eol+a.text.slice(start))
    }
    defs.splice(defs.indexOf(parent),1)
    body.delete(parent)
    edit(from,source.text,null)
  }
  validateDefinitions(defs)
  const projected = groupProblems(problems,mode,defs)
  const ids = (sets:typeof groups) => new Set(sets.flatMap(g=>g.problems.map(p=>p.id)))
  const all = ids(projected)
  if ([...ids(groups)].some(id=>!all.has(id))) throw Error('Operation would drop a problem.')
  for (const [d,text] of body) {
    const path = pagePath(dir,d.name)
    const page = parsePage(replaceDefinition(text,d))
    const next = projected.find(g=>g.name===d.name)!
    if (next.sections.some(s=>!d.children.some(c=>c.name===s.name))) throw Error('Resolve remaining assignments before applying.')
    edit(path,pages.get(path)!.text,renderPage(d,next,page))
  }
  if (op.kind==='move' || op.kind==='merge') {
    const result = projected.find(g=>g.name===target.name)!
    const selected = child ? result.sections.find(s=>s.name===(sibling ?? child).name)?.problems : result.problems
    if (!selected || members.some(p=>!selected.some(item=>item.id===p.id))) throw Error('Some assignments could not be transferred safely.')
  }
  if (op.kind==='split') {
    const moved = projected.find(g=>g.name===parent.name)?.sections.find(s=>s.name===op.name)?.problems
    if (!moved || moved.length !== op.problems.length || moved.some(p=>!op.problems.includes(p.id))) throw Error('Ambiguous split assignments.')
  }
  const changes = [...edits.values()].sort((x,y)=>Number(x.after===null)-Number(y.after===null))
  return {folder,dir,mode,op,changes,selected:defs.some(d=>identifies(d,target.id)) ? target.name : undefined,warnings}
}
