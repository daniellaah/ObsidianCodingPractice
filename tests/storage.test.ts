import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { canonical, defaultSettings, loadSettings, promptTemplate, validFields } from '../src/config'
import { removeRating, splitNote, updateNote } from '../src/storage'

const settings = defaultSettings
const day = '2026-11-27', rate = { kind: 'rate' as const, day, time: '10:35', rating: 'hard' as const }
const header = '---\nproblem_id: custom:x\ntitle: X\nother: "007" # preserve\npractice_log:\n  - 2026-11-20 again\n  - 2026-11-27 09:00 good\n---\n'
/** The body is the user's own writing. Ratings in it are not read, and the plugin never changes it. */
const body = '# Code\n\n~~~md\n# Practice History\n## 2026-11-27\n~~~\n\n# Practice History\n\n## 2026-11-27\n\nOriginal evidence.\n- Rating: `easy`\n\n# Notes\nKeep.\n'
const legacyBody = '# Practice History\n\n## 2026-11-27\n\n### 10:35\n\n- Rating: `hard`\n<!-- fsrs-6-v1 recall: 0.812345 -->\n\n'
  + '## 2026-11-20\n- Rating: `again`\n\n## 2026-01-04\n- Source: `historical_backfill`\n- Coding rating: `good`\n\n# Notes\nKeep.\n'
const apply = (text: string, change: Parameters<typeof updateNote>[4] = rate) => updateNote(text, 'X.md', 'custom:x', settings, change)
const props = (text: string) => parse(splitNote(text)!.yaml)

describe('writing a practice note', () => {
  it('appends one practice_log entry, mirrors every rating in the same revision and leaves the body alone', () => {
    const text = apply(header + body), parts = splitNote(text)!
    expect(parts.body).toBe(body)
    expect(parts.yaml).toContain('other: "007" # preserve\npractice_log:\n  - 2026-11-20 again\n  - 2026-11-27 09:00 good\n  - 2026-11-27 10:35 hard\n')
    expect(props(text)).toEqual({ problem_id: 'custom:x', title: 'X', other: '007', practice_status: 'learning',
      practice_log: ['2026-11-20 again', '2026-11-27 09:00 good', '2026-11-27 10:35 hard'],
      last_practiced: day, review_interval: 3, next_review: '2026-11-30', practice_count: 3 })
    expect(apply(text, { kind: 'sync' })).toBe(text)
    expect(props(apply(text)).practice_count).toBe(4)
  })

  it('starts practice_log in any list layout, keeps CRLF and ignores ratings in the body', () => {
    const base = '---\nproblem_id: custom:x\ntitle: X\n'
    for (const source of [base + '---\n# Problem\nText', base + '---\n' + body, base + 'practice_log:\n---\n', base + 'practice_log: []\n---\n',
      base + 'practice_log:\n- 2026-11-20 again\nnext: 1\n---\n']) {
      const output = apply(source.replace(/\n/g, '\r\n'))
      expect(output).not.toMatch(/(?<!\r)\n/)
      expect(splitNote(output)!.body).toBe(splitNote(source.replace(/\n/g, '\r\n'))!.body)
      expect(props(output).practice_log.at(-1)).toMatch(/^2026-11-27 10:35 hard( fsrs=0\.\d{6})?$/)
      expect(props(output).practice_count).toBe(source.includes('11-20') ? 2 : 1)
    }
    expect(apply(base + 'practice_log:\n- 2026-11-20 again\nnext: 1\n---\n')).toMatch(/practice_log:\n- 2026-11-20 again\n- 2026-11-27 10:35 hard fsrs=0\.\d{6}\nnext: 1\n/)
    expect(() => apply(header.replace('custom:x', 'custom:y') + body)).toThrow()
  })

  it('moves the ratings of earlier versions into practice_log once, without touching the body', () => {
    const legacy = '---\nproblem_id: custom:x\ntitle: X\n---\n' + legacyBody
    const migrated = apply(legacy, { kind: 'migrate' })
    expect(splitNote(migrated)!.body).toBe(legacyBody)
    expect(props(migrated)).toMatchObject({ practice_count: 3, last_practiced: day, next_review: '2026-11-30',
      practice_log: ['2026-01-04 good backfill', '2026-11-20 again', '2026-11-27 10:35 hard fsrs=0.812345'] })
    expect(apply(migrated, { kind: 'migrate' })).toBe(migrated)
    // A note that already has practice_log keeps it as it is.
    expect(props(apply(header + legacyBody, { kind: 'migrate' })).practice_log).toEqual(['2026-11-20 again', '2026-11-27 09:00 good'])
    // Without a migration, ratings in the body are not counted.
    expect(apply(legacy, { kind: 'sync' })).toBe(legacy)
  })

  it('imports the real legacy rating and skips space- and tab-indented code examples', () => {
    const history = '# Practice History\n## 2026-11-29\n- Rating: hard\n\nExample for next time:\n\n'
      + '    - Rating: easy\n\t- Source: historical_backfill\n \t- Rating: again\n'
    const before = '---\nproblem_id: custom:x\ntitle: X\n---\n' + history
    const after = apply(before, { kind: 'migrate' })
    expect(props(after)).toMatchObject({ practice_log: ['2026-11-29 hard'], practice_count: 1, next_review: '2026-12-02' })
    expect(splitNote(after)!.body).toBe(history)
  })

  it('rebuilds stale properties from an edited log and suspends independently of ratings', () => {
    const stale = apply(header + body).replace('10:35 hard', '10:35 easy')
    const rebuilt = apply(stale, { kind: 'sync' })
    expect(props(rebuilt)).toMatchObject({ practice_count: 3, practice_status: 'reviewing', next_review: '2026-12-11' })
    expect(props(apply(rebuilt, { kind: 'suspend', value: true }))).toMatchObject({ suspended: true, practice_count: 3 })
    const stable = updateNote(rebuilt, 'X.md', 'custom:x', { ...settings, stableDays: 14 }, { kind: 'sync' })
    expect(props(stable).practice_status).toBe('stable')
  })

  it('uses configured property names', () => {
    const fields = { ...settings.fields, problem_id: '题 ID', practice_count: 'Times practiced', practice_log: '练习记录' }
    expect(validFields(fields)).toBe(true)
    expect(validFields({ ...fields, title: '题 ID' })).toBe(false)
    const custom = { ...settings, fields }
    const text = updateNote(header.replace('problem_id', '题 ID').replace('practice_log', '练习记录') + body, 'X.md', 'custom:x', custom, rate)
    expect(canonical(props(text), fields).practice_count).toBe(3)
    expect(props(text)['练习记录']).toHaveLength(3)
    expect(props(text)).not.toHaveProperty('practice_count')
    expect(props(text)).not.toHaveProperty('practice_log')
  })

  it('keeps current settings, drops retired options and upgrades the earlier default prompts', () => {
    const saved = { reviewLimit: 0, rotate: false, unusedOption: 4, mock: 'My interview template', record: '### {{time}}' }
    expect(loadSettings({ ...saved, newPolicy: 'difficulty', mixPolicy: 'interleave', reviewsPerNew: 4 }))
      .toMatchObject({ newPolicy: 'difficulty', mixPolicy: 'interleave', reviewsPerNew: 4 })
    expect(loadSettings({ practiceScope: 'blind75', selectionMode: 'pattern' })).toMatchObject({ practiceScope: 'blind75', selectionMode: 'pattern' })
    expect(loadSettings(JSON.parse('{"practiceScope":"leetcode","selectionMode":"invalid"}')))
      .toMatchObject({ practiceScope: 'all', selectionMode: 'separate' })
    expect(loadSettings({ reviewsPerNew: 0 }).reviewsPerNew).toBe(defaultSettings.reviewsPerNew)
    expect(loadSettings(saved)).toEqual({ ...defaultSettings, reviewLimit: 0, newPolicy: 'library' })
    const oldHead = 'Practice {{title}} with me. Ask for my approach first. Give one small hint at a time when I get stuck. Review the code and explanation I actually provide.'
      + '\n\nProblem ID: {{id}}\nNote: {{path}}\nLink: {{url}}\nPractice date: {{date}}\n\nRead the Problem section. Keep the saved solution and sub-pattern hidden until I choose an approach. '
    const earlier = oldHead
      + 'When I say 整理, add observations and my original code under the practice date in Practice History. If I have rated this session, extend that entry. Otherwise include one `- Rating:` line.'
    expect(loadSettings({ practice: earlier }).practiceOverride).toBe(defaultSettings.practiceOverride)
    const previous = oldHead + 'When I say 整理, write what I learned, my mistakes and my original code into this note, in any format. Leave the note properties alone: I rate the practice in the Coding Practice plugin, which keeps the practice_log and review dates.'
    expect(loadSettings({ practice: previous }).practiceOverride).toBe(defaultSettings.practiceOverride)
    const en = (english: string) => english
    expect(loadSettings({ practiceOverride: previous }).practiceOverride).toBe(promptTemplate(defaultSettings, en))
    expect(loadSettings({ practiceOverride: previous + ' ' }).practiceOverride).toBe(previous + ' ')
    const fields = { ...defaultSettings.fields, title: 'Name', created_at: 'Created', updated_at: 'Updated' }
    expect(loadSettings({ fields }).fields).toEqual({ ...defaultSettings.fields, title: 'Name' })
    const edited = previous + '\nMy own instructions.'
    expect(loadSettings({ practice: edited }).practiceOverride).toBe(edited)
  })
})

describe('preserving Markdown and property formatting', () => {
  it('leaves untouched YAML byte-identical during a first sync', () => {
    const other = "title: 'X'   # title\ncustom_list: [a, b]\ncustom_text: |\n  original\n"
    const source = '---\nproblem_id: custom:x\n' + other + '---\n' + body
    const synced = apply(source, { kind: 'sync' })
    expect(synced.startsWith('---\nproblem_id: custom:x\n' + other)).toBe(true)
    expect(splitNote(synced)!.body).toBe(body)
    expect(apply(source).startsWith('---\nproblem_id: custom:x\n' + other)).toBe(true)
  })

  it('updates null, blank, commented, and flow-style properties and accepts a final delimiter without a newline', () => {
    for (const source of [
      '---\nproblem_id: custom:x\ntitle: X\npractice_count:\nnext_review: null # date\n---',
      '---\n{problem_id: "custom:x", title: X, practice_count: 0}\n---',
    ]) {
      const fresh = apply(source)
      expect(props(fresh)).toMatchObject({ practice_count: 1, next_review: '2026-11-30', practice_log: ['2026-11-27 10:35 hard'] })
      expect(apply(fresh, { kind: 'sync' })).toBe(fresh)
    }
  })
})

describe('nonstandard practice logs', () => {
  const withLog = (yaml: string) => '---\nproblem_id: custom:x\ntitle: X\npractice_log: ' + yaml + '\n---\n' + body

  it('preserves unknown entries inside a flow list, its nested data and the note body', () => {
    const result = apply(withLog('[unparsed, {source: manual}, "2026-11-20 good"]'))
    expect(props(result).practice_log.slice(0, 3)).toEqual(['unparsed', { source: 'manual' }, '2026-11-20 good'])
    expect(props(result).practice_count).toBe(2)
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
    const before = '---\nproblem_id: custom:x\ntitle: X\npractice_count: 0\npractice_log: []\n---\n# History\n'
    const after = apply(before)
    const current = after.replace('title: X', 'title: Revised') + 'My notes\n'
    const result = removeRating(current, before, after, 'X.md', 'custom:x', settings)
    expect(props(result)).toEqual({ ...props(before), title: 'Revised' })
    expect(splitNote(result)!.body).toBe('# History\nMy notes\n')
    expect(apply(result, { kind: 'sync' })).toBe(result)
  })

  it.each(['block', 'flow', 'scalar'])('keeps a user-added anchor and its aliases when undo empties a %s log', layout => {
    const before = '---\nproblem_id: custom:x\ntitle: X\npractice_count: 0\n---\nSolution'
    const after = apply(before)
    const entry = props(after).practice_log[0]
    const value = layout === 'block' ? '\n  - ' + entry : ' ' + JSON.stringify(layout === 'flow' ? [entry] : entry)
    const current = after.replace('practice_log:\n  - ' + entry, 'practice_log: &ratings' + value + '\nmy_log: *ratings')
    const result = removeRating(current, before, after, 'X.md', 'custom:x', settings)
    const properties = props(result)
    expect(properties).toEqual({ ...props(before), practice_log: [], my_log: [] })
    expect(properties.my_log).toBe(properties.practice_log)
    expect(splitNote(result)!.body).toBe('Solution')
  })

  it.each(['block', 'flow', 'scalar'])('removes the only surviving rating from a %s log', layout => {
    const before = '---\r\nproblem_id: custom:x\r\ntitle: X\r\npractice_log: []\r\n---\r\nSolution'
    const after = apply(before)
    const entry = props(after).practice_log[0]
    const encoded = layout === 'scalar' ? JSON.stringify(entry) : layout === 'flow' ? JSON.stringify([entry]) : '\r\n- ' + entry
    const current = before.replace('practice_log: []', 'practice_log: ' + encoded).replace('title: X', 'title: Revised') + '\r\nNew paragraph'
    const result = removeRating(current, before, after, 'X.md', 'custom:x', settings)
    expect(props(result)).toEqual({ problem_id: 'custom:x', practice_log: [], title: 'Revised' })
    expect(result).not.toMatch(/(?<!\r)\n/)
    expect(splitNote(result)!.body).toBe('Solution\r\nNew paragraph')
  })
})
