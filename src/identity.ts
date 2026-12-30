import { algorithmCatalog as entries } from './interview'
import type { Problem } from './model'
import { parseLink, type Link } from './notes'

const catalogByUrl = new Map(entries.map(entry => [entry.source.replace(/\/$/, ''), entry.problem_id]))
const catalogById = new Map(entries.map(entry => [entry.problem_id, entry.source.replace(/\/$/, '')]))

/** Only supported problem links establish identity; arbitrary reference URLs can be shared. */
export function problemUrl(source: unknown) {
  if (typeof source !== 'string') return ''
  try { return parseLink(source).url.replace(/\/$/, '') } catch { return '' }
}

export function findProblemByUrl(problems: Problem[], link: Link) {
  const url = problemUrl(link.url)
  return problems.find(problem => problemUrl(problem.url) === url)
}

export type NoteIdentity = { path: string; id: string; url: string; expected: string; error: string; editableId: boolean }
export type IdentityIssue = NoteIdentity & { reason: string; repair: boolean }

export function identifyNote(path: string, properties: Record<string, unknown> | undefined, parseError = ''): NoteIdentity | undefined {
  if (!properties) return
  const id = typeof properties.problem_id === 'string' ? properties.problem_id : ''
  const url = problemUrl(properties.source)
  if (properties.problem_id === undefined && properties.practice_log === undefined && !url) return
  const deepMl = url.startsWith('https://www.deep-ml.com/problems/')
  // A custom note may already use a Deep-ML link from before the track existed.
  const expected = deepMl && id.startsWith('custom:') ? id : deepMl ? 'deepml:' + url.split('/').pop()
    : catalogByUrl.get(url) ?? (url.startsWith('https://www.fastprep.io/problems/') ? 'fastprep:' + url.split('/').pop() : '')
  const catalogUrl = id.startsWith('deepml:') ? 'https://www.deep-ml.com/problems/' + id.slice(7) : catalogById.get(id)
  const mismatch = !!url && ((!!expected && expected !== id) || (!!catalogUrl && catalogUrl !== url))
  const editableId = properties.problem_id == null || typeof properties.problem_id === 'string'
  return { path, id, url, expected, editableId, error: parseError || (mismatch ? 'Source and problem ID disagree' : '') }
}

export class IdentityIndex {
  private notes = new Map<string, NoteIdentity>()
  private issues?: Map<string, IdentityIssue>

  set(path: string, note?: NoteIdentity) {
    const old = this.notes.get(path)
    if (old?.id === note?.id && old?.url === note?.url && old?.error === note?.error && old?.editableId === note?.editableId) return false
    if (note) this.notes.set(path, note)
    else this.notes.delete(path)
    this.issues = undefined
    return true
  }

  forget(path: string) {
    for (const key of this.notes.keys()) if (key === path || key.startsWith(path + '/')) this.set(key)
  }

  conflicts() {
    if (this.issues) return this.issues
    const ids = new Map<string, number>(), urls = new Map<string, number>()
    for (const { id, expected, url } of this.notes.values()) {
      for (const key of new Set([id, expected])) if (key) ids.set(key, (ids.get(key) ?? 0) + 1)
      if (url) urls.set(url, (urls.get(url) ?? 0) + 1)
    }
    this.issues = new Map()
    for (const note of this.notes.values()) {
      const duplicate = (ids.get(note.id) ?? 0) > 1 || (urls.get(note.url) ?? 0) > 1
      if (duplicate || note.error) this.issues.set(note.path, { ...note, reason: note.error || 'Multiple notes claim this problem',
        repair: note.editableId && !!note.expected && note.expected !== note.id && ids.get(note.expected) === 1 && urls.get(note.url) === 1 })
    }
    return this.issues
  }

  blockedPaths(id: string, url = '') {
    const paths: string[] = []
    for (const item of this.conflicts().values())
      if ((id && (item.id === id || item.expected === id)) || (url && item.url === url)) paths.push(item.path)
    return paths
  }
}
