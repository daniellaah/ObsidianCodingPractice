import { expect, it } from 'vitest'
import { learningTrends } from '../src/learning-trends'
import { mastery } from '../src/mastery'
import { lastPracticed, parseProblem } from '../src/model'

function sample(id: number, ...log: string[]) {
  const p = parseProblem(id + '.md', { problem_id: 'leetcode:' + id, title: 'Example',
    patterns: ['Graph'], subpatterns: ['DFS','BFS'], practice_log: log.map(line => '2026-01-' + line) })
  if (typeof p === 'string') throw Error(p)
  return p
}

it('compares adjacent weeks, counting cross-day reviews and last scheduled corrections only', () => {
  const { current, previous, topics, weakCount } = learningTrends([
    sample(1, '01 good', '08 hard', '08 easy', '11 good', '14 easy', '15 again'),
    sample(2, '06 again','07 hard','08 hard','14 again','14 easy backfill'),
    sample(3, '13 again','14 good backfill'),
    sample(4, '12 easy backfill'),
    { ...sample(5, '10 again'), suspended: true },
  ], '2026-01-14', 7, 'leetcode', 'notes')
  expect(previous).toMatchObject({ start: '2026-01-01', end: '2026-01-07', practiced: 2, repeated: 1, mastered: 0, reviews: 1, positive: 0, percent: null })
  expect(current).toMatchObject({ start: '2026-01-08', end: '2026-01-14', practiced: 3, repeated: 1, mastered: 1, reviews: 5, positive: 3, percent: 60 })
  expect(weakCount).toBe(2)
  expect(topics.map(t => [t.sections[0].name, t.problems.length])).toEqual([['BFS',2],['DFS',2]])
})

it('only uses explicitly marked outcomes and the final rating per day for quality and time', () => {
  const { previous, current } = learningTrends([
    sample(1, '01 good', '08 hard outcome=independent seconds=90', '09 good', '10 again outcome=unfinished'),
    sample(2, '09 easy outcome=independent seconds=40', '09 good outcome=assisted seconds=15', '11 easy outcome=independent backfill'),
    sample(3, '10 good outcome=unknown seconds=-1', '15 good outcome=independent'),
  ], '2026-01-14', 7, 'leetcode', 'notes')
  expect(previous).toMatchObject({ marked: 0, independentRate: null, seconds: 0 })
  expect(current).toMatchObject({ marked: 3, independent: 1, independentRate: 33, seconds: 105 })
})

it('keeps future ratings out of weak topic badges and practice order without editing the source', () => {
  const problem = sample(1, '01 again', '15 good')
  const { topics } = learningTrends([problem], '2026-01-14', 7, 'leetcode', 'notes')
  const target = topics[0].sections[0].problems[0]
  expect(mastery(target)).toBe('weak')
  expect(lastPracticed(target)).toBe('2026-01-01')
  expect(problem.attempts).toHaveLength(2)
})

it('counts tagged days per cause and deduplicates drill problems within the window', () => {
  const result = learningTrends([
    sample(1, '01 hard cause=edge','09 again cause=edge','10 hard cause=edge','15 good'),
    sample(2, '10 hard cause=idea','10 good','11 hard cause=edge backfill'),
    sample(3, '10 hard cause=timeout'),
    { ...sample(4, '10 again cause=idea'), suspended: true },
  ], '2026-01-14', 7, 'leetcode', 'notes')
  expect(result.causes.map(c => [c.cause, c.count, c.problems.length])).toEqual([['edge', 2, 1], ['timeout', 1, 1]])
  expect(mastery(result.causes[0].problems[0])).toBe('learning')
})

it('limits the trend to the configured list and does not count stable mastery twice', () => {
  const stable = { ...sample(1, '01 good','09 easy','16 easy'), problemSets: ['Blind75'] }
  const result = learningTrends([stable,sample(2,'16 again')], '2026-01-16', 7, 'blind75', 'notes')
  expect(result.previous.mastered).toBe(1)
  expect(result.current.mastered).toBe(0)
  expect(result.current.practiced).toBe(1)
  expect(result.topics).toEqual([])
  expect(learningTrends([], '2026-01-01', 30, 'leetcode', 'notes').current).toMatchObject({
    start: '2025-12-03', percent: null, practiced: 0,
  })
})
