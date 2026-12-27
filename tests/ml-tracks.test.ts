import { describe, expect, it } from 'vitest'
import { canonical, defaultFields, defaultSettings, loadSettings, validFields } from '../src/config'
import { identifyNote } from '../src/identity'
import { inList } from '../src/problem-lists'
import { mlProblems } from '../src/import-library'
import { dailyPlan, orderedPending, parseProblem } from '../src/model'
import { noteText, parseLink } from '../src/notes'
import { readQueue, replanQueue, startQueue } from '../src/queue'
import { parse } from 'yaml'
import { splitNote } from '../src/storage'

const day = '2026-12-01'
const rules = { ...defaultSettings, reviewLimit: 1, newLimit: 1, mlReviewLimit: 2, mlNewLimit: 1 }
function note(id: string, date = '', sets: string[] = []) {
  const p = parseProblem(id + '.md', { problem_id: id, title: id, patterns: ['Shared'],
    problem_sets: sets, practice_log: date ? [date + ' again'] : [] })
  if (typeof p === 'string') throw Error(p)
  return p
}
const library = [
  note('leetcode:1', '2026-11-10'), note('leetcode:2', '2026-11-12'), note('leetcode:3'), note('leetcode:4'),
  note('deepml:1', '2026-11-09'), note('deepml:2', '2026-11-11'), note('deepml:3', '2026-11-13'),
  note('deepml:4', '', ['MLCore30', 'MLCoding60']), note('deepml:5', '', ['LLMCoding20']),
]

describe('practice tracks', () => {
  it('uses canonical Deep-ML identities without colliding with LeetCode numbers', () => {
    expect(parseLink('https://deep-ml.com/problems/17/?from=other').url).toBe('https://www.deep-ml.com/problems/17')
    for (const path of ['0', '01', '-1', '1/notes', 'name', '9007199254740992'])
      expect(() => parseLink('https://deep-ml.com/problems/' + path)).toThrow()
    expect(identifyNote('note.md', { problem_id: 'deepml:17', source: 'https://www.deep-ml.com/problems/18' }))
      .toMatchObject({ expected: 'deepml:18', error: 'Source and problem ID disagree' })
  })

  it('keeps named lists and the LeetCode filter inside their own track', () => {
    const mixed = note('leetcode:7', '', ['MLCore30', 'Blind75'])
    expect(inList(mixed, 'blind75')).toBe(true)
    expect(inList(mixed, 'mlCore30')).toBe(false)
    const reassigned = { ...mixed, track: 'ml' as const }
    expect(inList(reassigned, 'mlCore30')).toBe(true)
    expect(inList(reassigned, 'blind75')).toBe(false)
    expect(inList(reassigned, 'leetcode')).toBe(false)
    expect(inList(reassigned, 'algorithm')).toBe(false)
  })

  it('maps the track field, preserves old aliases and defaults old notes to algorithms', () => {
    const fields = { ...defaultFields, track: 'direction' }
    const parsed = parse(splitNote(noteText(mlProblems[0], fields))!.yaml)
    expect(parsed.direction).toBe('ml')
    expect(parseProblem('x.md', canonical({ ...parsed, direction: 'algorithm' }, fields))).toMatchObject({ track: 'algorithm' })
    expect(note('custom:old').track).toBe('algorithm')
    const { track: _track, ...legacy } = defaultFields
    const old = loadSettings({ fields: { ...legacy, title: 'track' } as typeof fields })
    expect(validFields(old.fields)).toBe(true)
    expect(old.fields.title).toBe('track')
  })

  it('reserves separate budgets, orders reviews globally and never borrows unused slots', () => {
    const plan = dailyPlan(library, [], day, rules)
    expect(plan.due.map(p => p.id)).toEqual(['deepml:1', 'leetcode:1', 'deepml:2'])
    expect(plan.fresh.map(p => p.track)).toEqual(['algorithm', 'ml'])
    expect(orderedPending(dailyPlan(library, [], day, { ...rules, mlNewLimit: 0, mlReviewLimit: 0 })))
      .toHaveLength(2)
    expect(dailyPlan(library, [], day, { ...rules, practiceScope: 'blind75', mlScope: 'llmCoding20' }).fresh)
      .toEqual([library.at(-1)])
  })

  it('keeps one requested batch size even with both tracks and respects independent pattern limits', () => {
    expect(orderedPending(dailyPlan(library, [], day, rules, new Map(), 1))).toHaveLength(1)
    const mixed = library.map(p => ({ ...p, patterns: [p.id] }))
    const result = dailyPlan(mixed, [], day, { ...rules, patternLimit: 1, newLimit: 2, mlPatternLimit: 2, mlNewLimit: 2 })
    expect(result.fresh.map(p => p.track)).toEqual(['algorithm', 'ml', 'ml'])
  })

  it('keeps completed and skipped rows local to their track across a replan', () => {
    const q = startQueue(library, [], day, 'Coding', rules, [], [])
    const fresh = q.rows.find(r => r.id.startsWith('deepml:') && r.kind === 'fresh')!
    const skipped = q.rows.find(r => r.id === 'deepml:1')!
    skipped.skipped = true
    const rated = library.map(p => p.id === fresh.id ? note(p.id, day) : p)
    const result = readQueue(rated, { ...q, rows: replanQueue(rated, q, rules) })
    expect(result.plan.done.map(p => p.id)).toEqual([fresh.id])
    expect(result.skipped.map(p => p.id)).toEqual(['deepml:1'])
    expect(result.plan.fresh.map(p => p.track)).toEqual(['algorithm'])
    expect(result.plan.due.map(p => p.track)).toEqual(['algorithm', 'ml', 'ml'])
  })
})
