import { isScalar, isSeq, parseDocument } from 'yaml'
import type { App, TFile } from 'obsidian'
import { linkName } from '../model'
import type { Fields } from '../config'
import { splitNote } from '../storage'
import { skillName } from '../interview'
import { named } from './names'
import type { Definition, Label } from './pages'

type Replacement = { from: number; to: number; text: string }
function replace(text: string, edits: Replacement[]) {
  if (!edits.length) return text
  const hasProperties = !!splitNote(text)
  let limit = text.length
  for (const e of edits.sort((a,b)=>b.from-a.from)) {
    if (e.to > limit || e.from < 0) throw Error('Overlapping metadata edits')
    text = text.slice(0,e.from) + e.text + text.slice(e.to)
    limit = e.from
  }
  if (hasProperties) {
    const updated = splitNote(text)
    if (!updated || parseDocument(updated.yaml).errors.length) throw Error('Property edit would produce invalid YAML')
  }
  return text
}

/** Only replace confirmed scalar ranges, leaving comments, ordering and logs untouched. */
export function renameProperties(text: string, fields: Fields, parent: Definition, child: Label | undefined, name: string) {
  const note = splitNote(text)
  if (!note) return text
  const doc = parseDocument(note.yaml)
  if (doc.errors.length) throw Error('Invalid problem properties')
  const parents = doc.get(fields.patterns, true)
  if (!isSeq(parents)) return text
  const applies = parents.items.some(v => isScalar(v) && typeof v.value === 'string' && named(parent, linkName(v.value)))
  if (!applies) return text
  const values = child ? doc.get(fields.subpatterns,true) : parents
  if (!isSeq(values)) return text
  const edits: Replacement[] = []
  for (const item of values.items) {
    if (!isScalar(item) || typeof item.value !== 'string' || !item.range) throw Error('Unrecognized classification property')
    const old = item.value.trim()
    if (old.startsWith('[[')) continue
    if (!named(child ?? parent, child ? skillName(old) : old)) continue
    if (child && parents.items.length > 1) throw Error('Resolve multiple parents for ' + old + ' before renaming it.')
    if (item.type?.startsWith('BLOCK')) throw Error('Use a single-line classification or link before renaming')
    edits.push({ from:note.header.length + item.range[0], to:note.header.length + item.range[1], text:JSON.stringify(name) })
  }
  return replace(text,edits)
}

export type Target = {
  path: string; heading?: string; to: string; nextHeading?: string
  title?: string; newTitle?: string; mergingInto?: Set<string>
  section?: { start: number; end: number; outside: Set<string>; inside: Set<string>; destination: Set<string> }
}

/** Use Obsidian's parsed references so examples, code fences and plain words stay untouched. */
export function retarget(app: App, file: TFile, text: string, target: Target) {
  const cache = app.metadataCache.getFileCache(file)
  if (!cache) throw Error('Wait for Obsidian to finish indexing ' + file.path)
  const edits: Replacement[] = []
  function destination(raw: string, offset?: number) {
    const hash = raw.indexOf('#')
    const link = hash < 0 ? raw : raw.slice(0,hash)
    const heading = hash < 0 ? '' : raw.slice(hash+1)
    const source = link ? app.metadataCache.getFirstLinkpathDest(link,file.path)?.path : file.path
    if (source !== target.path) return
    if (heading && heading !== target.title && target.mergingInto?.has(heading))
      throw Error('Resolve the ambiguous reference in ' + file.path + ': ' + raw)
    const { section } = target
    const moving = section && file.path === target.path && offset !== undefined && offset >= section.start && offset < section.end
    const matches = heading === target.heading
    if (target.heading && !matches) {
      if (!section) return
      const nested = section.inside.has(heading)
      if (heading && ((nested && (section.outside.has(heading) || section.destination.has(heading))) ||
        (!nested && !section.outside.has(heading))))
        throw Error('Resolve the ambiguous reference in ' + file.path + ': ' + raw)
      if (!nested) {
        if (!link && moving) return target.path.replace(/\.md$/i,'') + '#' + heading
        return
      }
    }
    const newLink = target.to !== target.path ? target.to.replace(/\.md$/i,'') : link
    const newHeading = matches && target.nextHeading ? target.nextHeading :
      heading === target.title && target.newTitle ? target.newTitle : heading
    return newLink + (newHeading ? '#' + newHeading : '')
  }
  for (const ref of [...cache.links ?? [], ...cache.embeds ?? []]) {
    const next = destination(ref.link,ref.position.start.offset)
    if (next === undefined || next === ref.link) continue
    const from = ref.position.start.offset, to = ref.position.end.offset
    if (text.slice(from,to) !== ref.original) throw Error('Stale link in ' + file.path)
    const wiki = /^!?\[\[/.test(ref.original)
    let value: string
    if (wiki) {
      const start = ref.original.indexOf('[[')+2
      if (!ref.original.startsWith(ref.link, start)) throw Error('Check link in ' + file.path)
      value = ref.original.slice(0,start) + next + ref.original.slice(start+ref.link.length)
    } else {
      const match = /^(.*\]\()(?:<[^>]+>|[^\s]+?)(\s+(?:"[^"]*"|'[^']*'))?\)$/.exec(ref.original)
      if (!match) throw Error('Check Markdown link in ' + file.path)
      const [path,fragment] = next.split('#')
      const url = path.split('/').map(encodeURIComponent).join('/') + (path && !path.endsWith('.md') ? '.md' : '')
      value = match[1] + '<' + url + (fragment ? '#' + encodeURIComponent(fragment) : '') + '>' + (match[2] ?? '') + ')'
    }
    edits.push({ from,to,text:value })
  }
  const note = splitNote(text)
  if (note && cache.frontmatterLinks?.length) {
    const doc = parseDocument(note.yaml)
    for (const ref of cache.frontmatterLinks) {
      const next = destination(ref.link)
      if (next === undefined || next === ref.link) continue
      const item = doc.getIn(ref.key.split('.'),true)
      if (!isScalar(item) || !item.range || typeof item.value !== 'string' || !item.value.includes('[['+ref.link))
        throw Error('Check property link in ' + file.path)
      const changed = item.value.replace('[[' + ref.link,'[[' + next)
      if (item.type?.startsWith('BLOCK')) throw Error('Use a single-line classification or link before renaming')
      edits.push({ from:note.header.length+item.range[0], to:note.header.length+item.range[1], text:JSON.stringify(changed) })
    }
  }
  return replace(text,edits)
}
