import { expect, it } from 'vitest'
import { mastery, masterySummary } from '../src/mastery'
import { parseLog, parseProblem, review } from '../src/model'

function problem(id: number, ...log: string[]) {
  const p = parseProblem(id + '.md', { problem_id: 'leetcode:' + id, title: 'Sample', practice_log: log })
  if (typeof p === 'string') throw Error(p)
  return p
}

it.each([
  [[], 'new'],
  [['01 good backfill'], 'learning'],
  [['01 again'], 'weak'],
  [['01 hard'], 'learning'],
  [['01 easy'], 'familiar'],
  [['01 good','07 easy'], 'familiar'],
  [['01 good','02 easy','08 good'], 'mastered'],
  [['01 good','06 again','08 easy'], 'familiar'],
  [['01 good','08 easy','09 hard'], 'learning'],
  [['01 good','08 easy','09 again'], 'weak'],
  [['01 good','08 again','08 easy','09 hard backfill'], 'mastered'],
  [['01 good','01 again','08 good'], 'familiar'],
  [['01 easy','01 good'], 'familiar'],
] as const)('estimates mastery from %j without changing the schedule', (log, expected) => {
  const attempts = parseLog(log.map(line => '2026-01-' + line))
  const before = structuredClone(attempts)
  expect(mastery({ attempts })).toBe(expected)
  expect(attempts).toEqual(before)
  expect(review(attempts)).toEqual(review(before))
})

it('counts distinct practiced problems and withholds rates below three samples', () => {
  const a = problem(1, '2026-01-01 easy', '2026-01-09 good')
  const b = problem(2, '2026-01-01 again')
  const items = [a, a, b, problem(3)]
  expect(masterySummary([]).percent).toBeNull()
  expect(masterySummary(items).percent).toBeNull()
  expect(masterySummary([...items, problem(4, '2026-01-02 good')])).toEqual({
    counts: { mastered: 1, weak: 1, familiar: 1, new: 1, learning: 0 }, total: 4, practiced: 3, percent: 33,
  })
})
