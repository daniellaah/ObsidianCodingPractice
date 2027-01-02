import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { canonical, defaultSettings, loadSettings, validFields } from '../src/config'
import { removeRating, splitNote, updateNote } from '../src/storage'

const settings = defaultSettings
const day = '2026-11-27', rate = { kind: 'rate' as const, day, time: '10:35', rating: 'hard' as const }
const header = '---\nproblem_id: leetcode:9201\ntitle: X\nother: "007" # preserve\npractice_log:\n  - 2026-11-20 again\n  - 2026-11-27 09:00 good\n---\n'
/** The body is the user's own writing. Ratings in it are not read, and the plugin never changes it. */
const body = '# Code\n\n~~~md\n# Practice History\n## 2026-11-27\n~~~\n\n# Practice History\n\n## 2026-11-27\n\nOriginal evidence.\n- Rating: `easy`\n\n# Notes\nKeep.\n'
const apply = (text: string, change: Parameters<typeof updateNote>[4] = rate) => updateNote(text, 'X.md', 'leetcode:9201', settings, change)
const props = (text: string) => parse(splitNote(text)!.yaml)

describe('writing a practice note', () => {
  it('appends one practice_log entry, updates the due date in the same revision and leaves the body alone', () => {
    const text = apply(header + body), parts = splitNote(text)!
    expect(parts.body).toBe(body)
    expect(parts.yaml).toContain('other: "007" # preserve\npractice_log:\n  - 2026-11-20 again\n  - 2026-11-27 09:00 good\n  - 2026-11-27 10:35 hard\n')
    expect(props(text)).toEqual({ problem_id: 'leetcode:9201', title: 'X', other: '007',
      practice_log: ['2026-11-20 again', '2026-11-27 09:00 good', '2026-11-27 10:35 hard'],
      next_review: '2026-11-30' })
    expect(apply(text, { kind: 'sync' })).toBe(text)
    expect(props(apply(text)).practice_log).toHaveLength(4)
  })

  it('leaves unrelated properties alone across rating, rebuild and undo', () => {
    const extra = 'last_practiced: "2026-11-20" # keep\nreview_interval: 1\npractice_count: 7\npractice_status: learning\n'
    const before = header.replace('practice_log:', extra + 'practice_log:') + body
    const rated = apply(before)
    expect(rated).toContain(extra)
    expect(props(rated).next_review).toBe('2026-11-30')
    expect(apply(rated, { kind: 'sync' })).toBe(rated)
    const edited = rated.replace('practice_count: 7', 'practice_count: 10')
    const undone = removeRating(edited, before, rated, 'X.md', 'leetcode:9201', settings)
    expect(undone).toContain(extra.replace('practice_count: 7', 'practice_count: 10'))
    expect(props(undone).practice_log).toEqual(props(before).practice_log)
  })

  it('starts practice_log in any list layout, keeps CRLF and ignores ratings in the body', () => {
    const base = '---\nproblem_id: leetcode:9201\ntitle: X\n'
    for (const source of [base + '---\n# Problem\nText', base + '---\n' + body, base + 'practice_log:\n---\n', base + 'practice_log: []\n---\n',
      base + 'practice_log:\n- 2026-11-20 again\nnext: 1\n---\n']) {
      const output = apply(source.replace(/\n/g, '\r\n'))
      expect(output).not.toMatch(/(?<!\r)\n/)
      expect(splitNote(output)!.body).toBe(splitNote(source.replace(/\n/g, '\r\n'))!.body)
      expect(props(output).practice_log.at(-1)).toMatch(/^2026-11-27 10:35 hard( fsrs=0\.\d{6})?$/)
      expect(props(output).practice_log).toHaveLength(source.includes('11-20') ? 2 : 1)
    }
    expect(apply(base + 'practice_log:\n- 2026-11-20 again\nnext: 1\n---\n')).toMatch(/practice_log:\n- 2026-11-20 again\n- 2026-11-27 10:35 hard fsrs=0\.\d{6}\nnext: 1\n/)
    expect(() => apply(header.replace('leetcode:9201', 'leetcode:9202') + body)).toThrow()
  })

  it('rebuilds stale properties from an edited log and suspends independently of ratings', () => {
    const stale = apply(header + body).replace('10:35 hard', '10:35 easy')
    const rebuilt = apply(stale, { kind: 'sync' })
    expect(props(rebuilt)).toMatchObject({ next_review: '2026-12-11' })
    expect(props(apply(rebuilt, { kind: 'suspend', value: true }))).toMatchObject({ suspended: true, next_review: '2026-12-11' })
  })

  it('uses configured property names', () => {
    const fields = { ...settings.fields, problem_id: '题 ID', next_review: 'Due date', practice_log: '练习记录' }
    expect(validFields(fields)).toBe(true)
    expect(validFields({ ...fields, title: '题 ID' })).toBe(false)
    const custom = { ...settings, fields }
    const text = updateNote(header.replace('problem_id', '题 ID').replace('practice_log', '练习记录') + body, 'X.md', 'leetcode:9201', custom, rate)
    expect(canonical(props(text), fields).next_review).toBe('2026-11-30')
    expect(props(text)['练习记录']).toHaveLength(3)
    expect(props(text)).not.toHaveProperty('next_review')
    expect(props(text)).not.toHaveProperty('practice_log')
  })

  it('keeps current settings and drops retired options', () => {
    const saved = { reviewLimit: 0, rotate: false, unusedOption: 4, mock: 'My interview template', record: '### {{time}}' }
    const extra = { ...saved, practiceScope: 'blind75' as const, selectionMode: 'pattern', reviewPolicy: 'weakest',
      newPolicy: 'difficulty', mixPolicy: 'interleave' as const, reviewsPerNew: 4 }
    expect(loadSettings(extra)).toEqual({ ...defaultSettings, reviewLimit: 0, practiceScope: 'blind75', mixPolicy: 'interleave' })
    expect(loadSettings(JSON.parse('{"practiceScope":"unknown","mixPolicy":"invalid"}'))).toEqual(defaultSettings)
    expect(loadSettings({ practiceScope: 'leetcode' })).toEqual({ ...defaultSettings, practiceScope: 'leetcode' })
    expect(loadSettings(saved)).toEqual({ ...defaultSettings, reviewLimit: 0 })
    const fields = { ...defaultSettings.fields, title: 'Name', created_at: 'Created', updated_at: 'Updated' }
    expect(loadSettings({ fields }).fields).toEqual({ ...defaultSettings.fields, title: 'Name' })
  })
})

describe('preserving Markdown and property formatting', () => {
  it('leaves untouched YAML byte-identical during a first sync', () => {
    const other = "title: 'X'   # title\ncustom_list: [a, b]\ncustom_text: |\n  original\n"
    const source = '---\nproblem_id: leetcode:9201\n' + other + '---\n' + body
    const synced = apply(source, { kind: 'sync' })
    expect(synced.startsWith('---\nproblem_id: leetcode:9201\n' + other)).toBe(true)
    expect(splitNote(synced)!.body).toBe(body)
    expect(apply(source).startsWith('---\nproblem_id: leetcode:9201\n' + other)).toBe(true)
  })

  it('updates null, blank, commented, and flow-style properties and accepts a final delimiter without a newline', () => {
    for (const source of [
      '---\nproblem_id: leetcode:9201\ntitle: X\npractice_count:\nnext_review: null # date\n---',
      '---\n{problem_id: "leetcode:9201", title: X, practice_count: 0, next_review: null}\n---',
    ]) {
      const fresh = apply(source)
      expect(props(fresh)).toMatchObject({ practice_count: props(source).practice_count, next_review: '2026-11-30', practice_log: ['2026-11-27 10:35 hard'] })
      expect(apply(fresh, { kind: 'sync' })).toBe(fresh)
    }
  })
})

describe('nonstandard practice logs', () => {
  const withLog = (yaml: string) => '---\nproblem_id: leetcode:9201\ntitle: X\npractice_log: ' + yaml + '\n---\n' + body

  it('preserves unknown entries inside a flow list, its nested data and the note body', () => {
    const result = apply(withLog('[unparsed, {source: manual}, "2026-11-20 good"]'))
    expect(props(result).practice_log.slice(0, 3)).toEqual(['unparsed', { source: 'manual' }, '2026-11-20 good'])
    expect(props(result).practice_log).toHaveLength(4)
    expect(splitNote(result)!.body).toBe(body)
  })

  it('refuses to replace an unsupported log during a rating or background update', () => {
    for (const log of ['{source: manual}', '23', 'true']) {
      expect(() => apply(withLog(log))).toThrow('Unsupported practice log format')
      expect(() => apply(withLog(log), { kind: 'sync' })).toThrow('Unsupported practice log format')
    }
  })
})

describe('merging an undo with independent note edits', () => {
  it('restores the existing subset of review fields after independent property and history edits', () => {
    const before = '---\nproblem_id: leetcode:9201\ntitle: X\npractice_count: 0\npractice_log: []\n---\n# History\n'
    const after = apply(before)
    const current = after.replace('title: X', 'title: Revised') + 'My notes\n'
    const result = removeRating(current, before, after, 'X.md', 'leetcode:9201', settings)
    expect(props(result)).toEqual({ ...props(before), title: 'Revised' })
    expect(splitNote(result)!.body).toBe('# History\nMy notes\n')
    expect(apply(result, { kind: 'sync' })).toBe(result)
  })

  it.each(['block', 'flow', 'scalar'])('keeps a user-added anchor and its aliases when undo empties a %s log', layout => {
    const before = '---\nproblem_id: leetcode:9201\ntitle: X\npractice_count: 0\n---\nSolution'
    const after = apply(before)
    const entry = props(after).practice_log[0]
    const value = layout === 'block' ? '\n  - ' + entry : ' ' + JSON.stringify(layout === 'flow' ? [entry] : entry)
    const current = after.replace('practice_log:\n  - ' + entry, 'practice_log: &ratings' + value + '\nmy_log: *ratings')
    const result = removeRating(current, before, after, 'X.md', 'leetcode:9201', settings)
    const properties = props(result)
    expect(properties).toEqual({ ...props(before), practice_log: [], my_log: [] })
    expect(properties.my_log).toBe(properties.practice_log)
    expect(splitNote(result)!.body).toBe('Solution')
  })

  it.each(['block', 'flow', 'scalar'])('removes the only surviving rating from a %s log', layout => {
    const before = '---\r\nproblem_id: leetcode:9201\r\ntitle: X\r\npractice_log: []\r\n---\r\nSolution'
    const after = apply(before)
    const entry = props(after).practice_log[0]
    const encoded = layout === 'scalar' ? JSON.stringify(entry) : layout === 'flow' ? JSON.stringify([entry]) : '\r\n- ' + entry
    const current = before.replace('practice_log: []', 'practice_log: ' + encoded).replace('title: X', 'title: Revised') + '\r\nNew paragraph'
    const result = removeRating(current, before, after, 'X.md', 'leetcode:9201', settings)
    expect(props(result)).toEqual({ problem_id: 'leetcode:9201', practice_log: [], title: 'Revised' })
    expect(result).not.toMatch(/(?<!\r)\n/)
    expect(splitNote(result)!.body).toBe('Solution\r\nNew paragraph')
  })
})
