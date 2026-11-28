import { isMap, isScalar, isSeq, parseDocument, stringify } from 'yaml'
import { canonical, yamlKey, type Fields, type Settings } from './config'
import { formatLogEntry, parseProblem, practiceStatus, review, type Problem, type Rating } from './model'
import { forecastBeforeRating } from './shadow'

export function splitNote(text: string) {
  const match = /^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$))/m.exec(text)
  if (!match || match.index !== 0) return null
  return { header: match[1], yaml: match[2], closing: match[3], body: text.slice(match[0].length) }
}

export function mirrors(problem: Problem, settings: Settings) {
  const result = review(problem.attempts)
  return {
    last_practiced: problem.attempts.at(-1)?.date ?? null, next_review: result.nextReview,
    review_interval: result.interval, practice_count: problem.attempts.length, practice_status: practiceStatus(result, settings.stableDays),
  }
}

export type NoteChange = { kind: 'rate'; day: string; time: string; rating: Rating } |
  { kind: 'suspend'; value: boolean } | { kind: 'sync' } | { kind: 'migrate' }

/** Called inside Vault.process. Identity, history and derived fields come from the same current revision. The plugin
 *  writes only properties: a rating appends one practice_log entry, and the body is never changed. `migrate` copies the
 *  ratings an earlier version wrote under Practice History into practice_log, once, for a note without one. */
export function updateNote(text: string, path: string, expectedId: string, settings: Settings, change: NoteChange, migrateLegacy = change.kind === 'migrate'): string {
  const parts = splitNote(text)
  if (!parts) throw new Error('Invalid problem properties')
  const doc = parseDocument(parts.yaml)
  if (doc.errors.length || !isMap(doc.contents)) throw new Error('Invalid problem properties')
  const props = canonical(doc.toJS(), settings.fields)
  const problem = parseProblem(path, props, parts.body, migrateLegacy)
  if (typeof problem === 'string' || problem.id !== expectedId) throw new Error('Problem identity changed')
  const eol = parts.header.endsWith('\r\n') ? '\r\n' : '\n'
  const logName = settings.fields.practice_log
  let yaml = parts.yaml
  const logNode = doc.get(logName, true)
  if (doc.has(logName) && !isSeq(logNode) && !(isScalar(logNode) && !logNode.tag && (logNode.value === null || typeof logNode.value === 'string')))
    throw new Error('Unsupported practice log format')
  const logged = migrateLegacy && props.practice_log === undefined ? problem.attempts.map(formatLogEntry) : []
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
  const values = { ...mirrors(problem, settings), ...(change.kind === 'suspend' ? { suspended: change.value } : {}) }
  return writeProperties(parts, yaml, settings.fields, values, eol)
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
