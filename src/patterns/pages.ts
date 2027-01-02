import { isMap, parseDocument } from 'yaml'
import { splitNote } from '../storage'
import { displayTitle, type Problem } from '../model'
import type { Grouping, Pattern, Section } from './groups'
import skills from '../../catalog/skills.json'

export type Label = {
  id: string; name: string; aliases: string[]
  custom?: boolean
  originalName?: string
  redirects?: string[]
  origins?: { parent: string; name: string }[]
}
export type Definition = Label & { version: 1; folder: string; mode: Grouping; children: Label[] }
export type Block = { heading: number; start: number; end: number; list: string }
export type Page = { definition: Definition; text: string; blocks: Map<string, Block>; title: number }
export type Change = { path: string; before: string | null; after: string | null }

export const pathKey = (s: string) => s.normalize('NFC').toLowerCase()
const reserved = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i
export function checkPath(path: string) {
  if (path.split('/').some(s => !s || s !== s.trim() || s.startsWith('.') || s.endsWith('.') || reserved.test(s) ||
    /[\\:*?"<>|#^[\]]/.test(s) || /\p{Cc}/u.test(s) || new TextEncoder().encode(s).length > 240))
    throw Error('Invalid or reserved vault path: ' + path)
}

export function checkName(name: string) {
  if (!name.trim() || name.trim() !== name || /[\r\n#^[\]<>|]|\p{Script=Han}/u.test(name))
    throw Error('Choose an English display name for “' + name + '”.')
}

export function pagePath(dir: string, name: string) {
  checkName(name)
  const path = dir + '/' + name.replace(/\s*\/\s*/g, ' - ') + '.md'
  checkPath(path)
  return path
}

const skillIds = new Map(Object.values(skills).map(s => [s.name, s.id]))
export function label(name: string, parent?: string): Label {
  checkName(name)
  const id = parent ? parent + '/' + (skillIds.get(name) ?? encodeURIComponent(name)) : 'pattern/' + encodeURIComponent(name)
  return { id, name, aliases: [] }
}

export function definitionFor(group: Pattern, folder: string, mode: Grouping): Definition {
  const base = label(group.name)
  return { ...base, version: 1, folder, mode, children: group.sections.map(s => label(s.name, base.id)) }
}

function property(text: string) {
  const note = splitNote(text)
  if (!note) throw Error('Missing page metadata')
  const doc = parseDocument(note.yaml)
  if (doc.errors.length || !isMap(doc.contents)) throw Error('Invalid page properties')
  const node = doc.get('cp_pattern', true)
  if (!isMap(node) || !node.range) throw Error('Existing note is not a managed pattern page')
  const offset = note.header.length
  return { node, start: offset + node.range[0], end: offset + node.range[1], body: text.length - note.body.length }
}

export function replaceDefinition(text: string, definition: Definition) {
  const { start, end } = property(text)
  return text.slice(0, start) + JSON.stringify(definition) + text.slice(end)
}

// Detect accidental edits to generated lists. Normalize platform line endings.
function checksum(s: string) {
  let hash = 2166136261
  for (const ch of s.replace(/\r\n/g,'\n')) hash = Math.imul(hash ^ ch.codePointAt(0)!, 16777619)
  return (hash >>> 0).toString(16)
}

export function markdownLines(text: string, offset = 0) {
  const lines: { line: string; at: number; next: number }[] = []
  let fence = '', at = offset
  for (const raw of text.slice(offset).match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const line = raw.replace(/\r?\n$/, ''), next = at + raw.length
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (marker && marker[1].startsWith(fence) && !marker[2].trim()) fence = ''
    } else if (marker) fence = marker[1]
    else lines.push({ line, at, next })
    at = next
  }
  if (fence) throw Error('Unclosed code fence')
  return lines
}

export function parsePage(text: string): Page {
  const { node, body } = property(text)
  const definition = node.toJSON() as Definition
  if (definition.version !== 1 || !['interview','notes'].includes(definition.mode) ||
    !Array.isArray(definition.children) || typeof definition.folder !== 'string') throw Error('Invalid pattern definition')
  const byName = new Map<string, Label>()
  for (const item of [definition, ...definition.children]) {
    if (typeof item.id !== 'string' || !item.id || /\s/.test(item.id) || !Array.isArray(item.aliases) ||
      !item.aliases.every(a => typeof a === 'string')) throw Error('Invalid classification')
    if (item.redirects && (!Array.isArray(item.redirects) || item.redirects.some(id=>typeof id !== 'string')))
      throw Error('Invalid retired IDs')
    if (item.origins && (!Array.isArray(item.origins) || item.origins.some(o=>typeof o.parent !== 'string' || typeof o.name !== 'string')))
      throw Error('Invalid parent references')
    checkName(item.name)
    if (item !== definition) byName.set(item.name, item)
  }
  const blocks = new Map<string, Block>(), seen = new Set<string>()
  let title = -1, heading = -1, name = '', start = -1, content = -1, expected = ''
  for (const { line, at, next } of markdownLines(text, body)) {
    if (line.startsWith('# ')) {
      if (title !== -1 || line !== '# ' + definition.name || start !== -1) throw Error('Pattern heading has changed')
      title = at
    } else if (line.startsWith('## ')) {
      if (start !== -1 || seen.has(pathKey(line.slice(3)))) throw Error('Duplicate or misplaced heading')
      name = line.slice(3)
      seen.add(pathKey(name))
      heading = at
    } else if (line.includes('<!-- cp:')) {
      const match = /^<!-- cp:start (\S+) ([a-f0-9]+) -->$/.exec(line)
      if (match && start === -1 && title >= 0 && byName.get(name)?.id === match[1] && !blocks.has(name)) {
        start = at; content = next; expected = match[2]
      } else if (line === '<!-- cp:end -->' && start >= 0) {
        const list = text.slice(content, at)
        if (checksum(list) !== expected) throw Error('Edited problem list under ' + name)
        blocks.set(name, { heading, start, end: at + line.length, list })
        start = -1
      } else throw Error('Unexpected list marker or renamed heading')
    }
  }
  if (title < 0 || start !== -1 || blocks.size !== definition.children.length) throw Error('Missing heading or list markers')
  return { definition, blocks, text, title }
}

function row(p: Problem, section: string) {
  const title = displayTitle(p).replace(/[\r\n|[\]<>]/g,' ')
  const path = p.path.replace(/\.md$/i,'')
  const link = /[#^[\]|\r\n]/.test(path)
    ? '[' + title + '](<' + path.split('/').map(encodeURIComponent).join('/') + '.md>)'
    : '[[' + path + '|' + title + ']]'
  const tags = p.subpatterns.filter(s => s !== section && !/\p{Script=Han}|[\r\n<>[\]]/u.test(s))
  return '- ' + link + (tags.length ? ' · ' + tags.join(', ') : '')
}

export function sectionText(child: Label, section: Section | undefined, eol: string, full: boolean) {
  const list = (section?.problems ?? []).map(p => row(p, child.name) + eol).join('')
  const body = '<!-- cp:start ' + child.id + ' ' + checksum(list) + ' -->' + eol + list + '<!-- cp:end -->'
  if (!full) return body
  return ['## ' + child.name, '', '### My Notes', '', '### Related Problems', '', body, ''].join(eol)
}

export function renderPage(def: Definition, group?: Pattern, page?: Page) {
  const eol = page?.text.includes('\r\n') ? '\r\n' : '\n'
  let text = page?.text ?? ['---', 'cp_pattern: ' + JSON.stringify(def), '---', '', '# ' + def.name, ''].join(eol)
  const edits: { start: number; end: number; value: string }[] = []
  const children = [...def.children]
  for (const s of group?.sections ?? []) {
    if (!children.some(c => c.name === s.name)) children.push(label(s.name, def.id))
  }
  for (const child of children) {
    const block = page?.blocks.get(child.name)
    const value = sectionText(child, group?.sections.find(s => s.name === child.name), eol, !block)
    if (block) edits.push({ ...block, value })
    else text += (text.endsWith('\n') ? eol : eol + eol) + value
  }
  for (const edit of edits.sort((a,b) => b.start - a.start)) text = text.slice(0,edit.start) + edit.value + text.slice(edit.end)
  if (children.length !== def.children.length) text = replaceDefinition(text, { ...def, children })
  parsePage(text)
  return text
}
