import { isMap, isScalar, isSeq, parseDocument, stringify } from 'yaml'
import { canonical, yamlKey, type Fields, type Settings } from './config'
import { formatLogEntry, legacyHistory, parseLog, parseProblem, practiceStatus, review, type Problem, type Rating } from './model'
import { forecastBeforeRating } from './shadow'

export function splitNote(text: string) {
  const match = /^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$))/m.exec(text)
  if (!match || match.index !== 0) return null
  return { header: match[1], yaml: match[2], closing: match[3], body: text.slice(match[0].length) }
}

const reviewFields = ['last_practiced', 'next_review', 'review_interval', 'practice_count', 'practice_status'] as const

export const ratingFields = ['practice_log', ...reviewFields] as const

/** A receipt owns only aliases created by plugin writes since the rating. */
export type RatingMappings = { fields: Fields; createdAliases: Map<string, unknown> }

export function trackReviewAliases(receipts: RatingMappings[], fields: Fields, before: string, after: string) {
  if (before === after) return
  const tracked = receipts.filter(receipt => receipt.createdAliases.size || reviewFields.some(key => fields[key] !== receipt.fields[key]))
  if (!tracked.length) return
  const previous = parseDocument(splitNote(before)!.yaml)
  const written = parseDocument(splitNote(after)!.yaml)
  for (const { fields: original, createdAliases } of tracked) {
    // A later undo can remove an alias also tracked by an earlier rating.
    for (const name of createdAliases.keys()) if (!written.has(name)) createdAliases.delete(name)
    for (const key of reviewFields) {
      const name = fields[key]
      if (name === original[key] || !written.has(name)) continue
      const value = written.get(name)
      if (previous.has(name) && previous.get(name) === value) continue
      if (!previous.has(name) || (createdAliases.has(name) && createdAliases.get(name) === previous.get(name)))
        createdAliases.set(name, value)
      else createdAliases.delete(name)
    }
  }
}

/** Unrated notes only need to refresh review fields they already have. */
export function mirrors(problem: Problem, settings: Settings, properties: Record<string, unknown> | undefined) {
  const result = review(problem.attempts)
  const values = {
    last_practiced: problem.attempts.at(-1)?.date ?? null, next_review: result.nextReview,
    review_interval: result.interval, practice_count: problem.attempts.length, practice_status: practiceStatus(result, settings.stableDays),
  }
  return Object.fromEntries(reviewFields.filter(key => problem.attempts.length || properties?.[key] !== undefined)
    .map(key => [key, values[key]]))
}

export type NoteChange = { kind: 'rate'; day: string; time: string; rating: Rating } |
  { kind: 'suspend'; value: boolean } | { kind: 'sync' } | { kind: 'migrate' }

/** Called inside Vault.process. Identity, history and derived fields come from the same current revision. The plugin
 *  writes only properties: a rating appends one practice_log entry, and the body is never changed. `migrate` copies the
 *  ratings an earlier version wrote under Practice History into practice_log, once, for a note without one. */
export function updateNote(text: string, path: string, expectedId: string, settings: Settings, change: NoteChange): string {
  const parts = splitNote(text)
  if (!parts) throw new Error('Invalid problem properties')
  const doc = parseDocument(parts.yaml)
  if (doc.errors.length || !isMap(doc.contents)) throw new Error('Invalid problem properties')
  const props = canonical(doc.toJS(), settings.fields)
  const problem = parseProblem(path, props)
  if (typeof problem === 'string' || problem.id !== expectedId) throw new Error('Problem identity changed')
  const eol = parts.header.endsWith('\r\n') ? '\r\n' : '\n'
  const logName = settings.fields.practice_log
  if (change.kind === 'migrate' && doc.has(logName)) return text
  let yaml = parts.yaml
  const logNode = doc.get(logName, true)
  if (doc.has(logName) && !isSeq(logNode) && !(isScalar(logNode) && !logNode.tag && (logNode.value === null || typeof logNode.value === 'string')))
    throw new Error('Unsupported practice log format')
  const logged: string[] = []
  if (change.kind === 'migrate') {
    problem.attempts = legacyHistory(parts.body)
    if (!problem.attempts.length) return text
    logged.push(...problem.attempts.map(formatLogEntry))
  }
  if (change.kind === 'rate') {
    const { day, time, rating } = change
    const fsrsRecall = forecastBeforeRating(problem.attempts, day)
    const attempt = { date: day, time, rating, scheduled: true, ...(fsrsRecall === undefined ? {} : { fsrsRecall }) }
    logged.push(formatLogEntry(attempt))
    problem.attempts = [...problem.attempts, attempt]
  }
  if (logged.length) {
    const node = logNode
    const items = logged.map(entry => stringify(entry, { lineWidth: 0 }).trimEnd())
    if (!doc.has(logName) && !doc.contents.flow) {
      if (yaml && !yaml.endsWith('\n')) yaml += eol
      yaml += yamlKey(logName) + ':' + eol + items.map(item => '  - ' + item + eol).join('')
    } else if (isSeq(node) && !node.flow && node.range && !doc.contents.flow) {
      // Append below the last entry with the indentation the list already uses.
      const [start, , end] = node.range
      const indent = ' '.repeat(start - (yaml.lastIndexOf('\n', start - 1) + 1))
      const gap = end > 0 && yaml[end - 1] !== '\n' ? eol : ''
      yaml = yaml.slice(0, end) + gap + items.map(item => indent + '- ' + item + eol).join('') + yaml.slice(end)
    } else {
      // Keep existing nodes (including unknown list items and their comments).
      const list = isSeq(node) ? node : doc.createNode([] as unknown[])
      if (isScalar(node) && typeof node.value === 'string') list.add(node)
      for (const item of logged) list.add(doc.createNode(item))
      if (!isSeq(node)) doc.set(logName, list)
      yaml = doc.toString({ lineWidth: 0 }).replace(/\n/g, eol)
    }
  }
  const values = { ...mirrors(problem, settings, props), ...(change.kind === 'suspend' ? { suspended: change.value } : {}) }
  return writeProperties(parts, yaml, settings.fields, values, eol)
}

export const ratingConflict = 'This rating changed or cannot be identified. Check the practice log.'

/** Undo the appended rating against the current file revision, keeping independent edits. */
export function removeRating(current: string, before: string, after: string, path: string, id: string, settings: Settings,
  createdAliases?: ReadonlyMap<string, unknown>) {
  const live = splitNote(current), saved = splitNote(after), previous = splitNote(before)
  if (!live || !saved || !previous) throw new Error(ratingConflict)
  const field = settings.fields.practice_log
  const rated = parseDocument(saved.yaml)
  const recorded = rated.get(field, true)
  if (!isSeq(recorded) || !recorded.items.length) throw new Error(ratingConflict)
  let yaml: string
  if (live.yaml === saved.yaml) {
    yaml = previous.yaml
  } else {
    const doc = parseDocument(live.yaml)
    const log = doc.get(field, true)
    if (doc.errors.length) throw new Error(ratingConflict)
    const entries: unknown[] = recorded.toJSON()
    const target = entries.at(-1)
    if (typeof target !== 'string') throw new Error(ratingConflict)
    // Obsidian's property editor may normalize a one-item list to a text property.
    const values: unknown[] = isSeq(log) ? log.toJSON() : isScalar(log) ? [log.value] : []
    // Unchanged sequences disambiguate even identical ratings recorded in the same minute.
    const unchanged = JSON.stringify(values) === JSON.stringify(entries)
    const index = unchanged ? values.length - 1 : values.indexOf(target)
    if (index < 0 || (!unchanged &&
      (values.lastIndexOf(target) !== index || entries.indexOf(target) !== entries.length - 1))) throw new Error(ratingConflict)
    // If undo removes the last rating, discard only review fields introduced by the rating.
    const prior = parseDocument(previous.yaml)
    const remaining = values.filter((_, i) => i !== index)
    const unrated = !parseLog(remaining).length
    const addedFields = !unrated ? [] : reviewFields.map(key => settings.fields[key])
      .filter(name => !prior.has(name) && rated.has(name) && doc.has(name))
    if (createdAliases?.size) {
      const mapped = new Set(Object.values(settings.fields))
      for (const [name, written] of createdAliases) {
        if (!mapped.has(name) && !prior.has(name) && doc.has(name) && doc.get(name) === written) addedFields.push(name)
      }
    }
    const item = isSeq(log) ? log.items[index] : log
    const line = isScalar(item) && item.range && isSeq(log) && !log.flow ? item.range : undefined
    const start = line ? live.yaml.lastIndexOf('\n', line[0] - 1) + 1 : 0
    // An anchor added since the rating belongs to the note and may have aliases elsewhere.
    const anchor = isSeq(log) || isScalar(log) ? log.anchor : undefined
    const removeLog = !remaining.length && !prior.has(field) && !anchor
    if (!removeLog && !addedFields.length && line && /^ *- +$/.test(live.yaml.slice(start, line[0]))) {
      const replacement = values.length === 1 ? '  []' + (live.header.endsWith('\r\n') ? '\r\n' : '\n') : ''
      yaml = live.yaml.slice(0, start) + replacement + live.yaml.slice(line[2])
    } else {
      for (const name of addedFields) doc.delete(name)
      if (removeLog) doc.delete(field)
      else if (isSeq(log)) log.delete(index)
      else {
        const emptyLog = doc.createNode([])
        emptyLog.anchor = anchor
        doc.set(field, emptyLog)
      }
      yaml = doc.toString({ lineWidth: 0 }).replace(/\n/g, live.header.endsWith('\r\n') ? '\r\n' : '\n')
    }
  }
  return updateNote(live.header + yaml + live.closing + live.body, path, id, settings, { kind: 'sync' })
}

export function writeProperties(parts: NonNullable<ReturnType<typeof splitNote>>, source: string, fields: Fields,
  values: Partial<Record<keyof Fields, string | number | boolean | null>>, eol: string) {
  const doc = parseDocument(source)
  if (doc.errors.length || !isMap(doc.contents)) throw new Error('Invalid problem properties')
  // Keep the original spelling, spacing and comments of unrelated properties. Unusual YAML
  // structures (such as a flow-map header) use the document writer rather than offset edits.
  const additions: string[] = []
  const edits: { start: number; end: number; value: string }[] = []
  let rewrite = !!doc.contents.flow || /^\.\.\.\s*$/m.test(source)
  let changed = false
  for (const [key, value] of Object.entries(values)) {
    const name = fields[key as keyof Fields]
    if (doc.has(name) && doc.get(name) === value) continue
    changed = true
    const literal = JSON.stringify(value)
    if (!doc.has(name)) {
      additions.push(yamlKey(name) + ': ' + literal + eol)
    } else {
      const node = doc.get(name, true)
      if (isScalar(node) && node.range && !node.tag && !node.anchor && !node.type?.startsWith('BLOCK')) {
        const [start, end] = node.range
        const space = source[start - 1] === ':' ? ' ' : ''
        edits.push({ start, end, value: space + literal })
      } else rewrite = true
    }
    doc.set(name, value)
  }
  let yaml = source
  if (changed && rewrite) yaml = doc.toString({ lineWidth: 0 }).replace(/\n/g, eol)
  else {
    for (const edit of edits.sort((a, b) => b.start - a.start))
      yaml = yaml.slice(0, edit.start) + edit.value + yaml.slice(edit.end)
    yaml += additions.join('')
  }
  const body = parts.body
  const closing = body && !parts.closing.endsWith('\n') ? parts.closing + eol : parts.closing
  return parts.header + yaml + closing + body
}
