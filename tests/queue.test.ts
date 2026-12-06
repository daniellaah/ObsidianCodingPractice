import { describe, expect, it } from 'vitest'
import { defaultSettings } from '../src/config'
import { orderedPending, parseLog, parseProblem, practiceStatus, review, type Problem } from '../src/model'
import { planQueue, queueOverview, readQueue, replanQueue, startQueue, unavailableProblems, type Skip } from '../src/queue'

function note(n: number, parent: string, names: string[], date = '', suspended = false) {
  const p = parseProblem(n + '.md', { problem_id: 'leetcode:' + n, title: 'Problem ' + n,
    patterns: [parent], subpatterns: names, suspended, practice_log: date ? [date + ' good'] : [] })
  if (typeof p === 'string') throw new Error(p)
  return p
}
describe('extra practice batches', () => {
  const day = '2026-11-28'
  const library = Array.from({ length: 12 }, (_, i) => ({
    ...note(i + 1, i % 2 ? 'Tree' : 'Graph', [], i < 5 ? '2026-10-10' : ''),
    problemSets: ['Blind75'],
  }))
  const rules = { ...defaultSettings, practiceScope: 'blind75' as const, reviewLimit: 2, newLimit: 1 }
  it('scales the active mix and applies the configured presentation order', () => {
    const plan = planQueue(library, [], day, { ...rules, mixPolicy: 'new-first' }, [], 6).plan
    expect(plan.due).toHaveLength(4)
    expect(plan.fresh).toHaveLength(2)
    expect(orderedPending(plan)).toEqual([...plan.fresh, ...plan.due])
    const mixed = planQueue(library, [], day, { ...rules, mixPolicy: 'interleave' }, [], 6).plan
    expect(orderedPending(mixed)).toEqual([mixed.due[0], mixed.fresh[0], mixed.due[1], mixed.fresh[1], mixed.due[2], mixed.due[3]])
  })
  it('selects the same odd-sized batch for every queue order', () => {
    for (const mixPolicy of ['reviews-first', 'new-first', 'interleave', 'random'] as const) {
      const balanced = { ...rules, reviewLimit: 1, mixPolicy }
      const plan = planQueue(library, [], day, balanced, [], 1).plan
      expect(plan.due).toEqual([library[0]])
      expect(plan.fresh).toEqual([])
    }
  })
  it('respects zero limits, scope, skips, completions, future reviews and suspended notes', () => {
    const special = [note(30, 'P', []), { ...library[6], suspended: true }, note(31, 'P', [], day), note(32, 'P', [], '2026-11-27')]
    special[2].problemSets = special[3].problemSets = ['Blind75']
    const result = planQueue([...special, library[5], library[7]], [], day, { ...rules, reviewLimit: 0 }, [
      { on: day, kind: 'fresh', id: library[5].id },
    ], 20)
    expect(orderedPending(result.plan)).toEqual([library[7]])
    expect(orderedPending(planQueue(library, [], day, { ...rules, reviewLimit: 0, newLimit: 0 }, [], 3).plan)).toEqual([])
  })
  it('fills from the other enabled category and uses the actual daily Pattern strategy', () => {
    const done = { ...note(100, 'Tree', [], day), problemSets: ['Blind75'] }
    const pool = [done, ...library.slice(5)]
    const result = planQueue(pool, [], day, rules, [], 2).plan
    expect(result.fresh).toHaveLength(2)
    expect(result.fresh.map(p => p.patterns[0])).toEqual(['Graph', 'Tree'])
  })
})

describe('same-day skips', () => {
  const day = '2026-11-27'
  const a = note(1, 'P', []), b = note(2, 'P', [], '2026-11-01')
  const c = note(3, 'P', [], '2026-11-02'), d = note(4, 'P', []), e = note(5, 'P', [], day)
  const options = { ...defaultSettings, reviewLimit: 2, newLimit: 2 }
  const added = [{ id: a.id, on: day }]
  const skips: Skip[] = [{ id: a.id, on: day, kind: 'manual' }, { id: b.id, on: day, kind: 'due' }, { id: d.id, on: day, kind: 'fresh' }]
  const library = [a, b, c, d, e]
  it('removes only the skipped slots, with stable results after loading saved skips', () => {
    const result = planQueue(library, added, day, options, JSON.parse(JSON.stringify(skips)))
    expect(result.plan).toEqual({ manual: [], due: [c], fresh: [], done: [e] })
    expect([...unavailableProblems(result.plan, result.skipped)]).toEqual([[c.id, 'queued'], [e.id, 'done'], [a.id, 'skipped'], [b.id, 'skipped'], [d.id, 'skipped']])
    expect(planQueue(library, added, day, options, skips.slice(1)).plan.manual).toEqual([a])
    expect(planQueue(library, added, '2026-11-28', options, skips)).toEqual(planQueue(library, [], '2026-11-28', options, []))
  })

  it('keeps a skipped slot empty if a different due note later ranks ahead', () => {
    const next = note(6, 'P', [], '2026-09-01')
    expect(planQueue([...library, next], added, day, options, [skips[1]]).plan.due).toEqual([next])
  })

  it('ignores duplicate, deleted, suspended or completed skips', () => {
    const paused: Problem = { ...a, suspended: true }
    expect(planQueue([paused, b, c, d, e], added, day, options, [...skips, skips[1], { ...skips[0], id: 'missing' }, { ...skips[0], id: e.id }]).skipped).toEqual([b, d])
  })
})


it('gives backfill-only problems their first new slot and spends it on their first scheduled rating', () => {
  const day = '2026-11-28', p = note(1, 'Array', [], day)
  p.attempts[0].scheduled = false
  const pool = [p, note(2, 'Tree', [])], rules = { ...defaultSettings, newLimit: 1 }
  expect(practiceStatus(review(p.attempts), 30)).toBe('unscheduled')
  expect(planQueue([p], [], day, rules, []).plan.fresh).toEqual([p])
  expect(planQueue(pool, [], day, rules, []).plan.fresh).toEqual([pool[1]])
  p.attempts.push({ date: day, scheduled: true, rating: 'good' })
  const plan = planQueue(pool, [], day, rules, []).plan
  expect(plan.done).toEqual([p])
  expect(plan.fresh).toEqual([])
  expect(review(p.attempts).nextReview).toBe('2026-12-05')
})

it('counts the active scope’s outstanding reviews including manual slots and individually restorable skips', () => {
  const day = '2026-11-28'
  const library = Array.from({length: 8}, (_, i) => note(i+1, 'P', [], '2026-10-01'))
  const rules = { ...defaultSettings, reviewLimit: 2, newLimit: 0 }
  const added = [{id: library[5].id, on: day}]
  const skips: Skip[] = [{id: library[0].id, on: day, kind:'due'}]
  const {plan, skipped} = planQueue(library, added, day, rules, skips)
  const overview = queueOverview(library, unavailableProblems(plan, skipped), day, rules)
  expect(overview.dueCount).toBe(8)
  expect(overview.remainingDue).toHaveLength(6)
  expect(overview.remainingDue).toContain(library[0])
  expect(overview.remainingDue).not.toContain(library[5])
})

describe('completed queue order', () => {
  const day = '2026-11-28'
  function rated(number: number, entries: string[]) {
    return { ...note(number, 'Array', []), attempts: parseLog(entries) }
  }
  function queueFor(problems: Problem[]) {
    return { day, folder: 'Problems', rows: problems.map(p => ({ id: p.id, kind: 'fresh' as const })) }
  }

  it('uses the latest scheduled time today and recalculates after ratings and undo', () => {
    const a = rated(1, [day + ' 09:10 good'])
    const b = rated(2, [day + ' 10:20 easy', day + ' 23:00 easy backfill', '2026-11-27 23:55 hard'])
    const outside = rated(3, [day + ' 12:00 good'])
    const library = [a, b, outside]
    const queue = queueFor([a, b])
    const done = () => readQueue(library, queue).plan.done.map(p => p.id)

    expect(done()).toEqual([b.id, a.id])
    a.attempts.unshift(...parseLog([day + ' 11:45 easy']))
    expect(done()).toEqual([a.id, b.id])
    a.attempts.shift()
    expect(done()).toEqual([b.id, a.id])
    a.attempts.pop()
    expect(done()).toEqual([b.id])
    expect(readQueue(library, queue).plan.fresh).toEqual([a])
  })

  it('breaks tied minutes by ID even when some LeetCode IDs have no number', () => {
    const library = [['leetcode:1', 'Zulu'], ['leetcode:2', 'Alpha'], ['leetcode:slug-question', 'Mike']].map(([id, title]) => {
      const problem = parseProblem(title + '.md', { problem_id: id, title, practice_log: [day + ' 10:20 good'] })
      if (typeof problem === 'string') throw new Error(problem)
      return problem
    })
    const [zulu, alpha, mike] = library
    const queue = queueFor(library)
    for (const input of [library, [mike, zulu, alpha], [alpha, mike, zulu]]) {
      expect(readQueue(input, queue).plan.done.map(p => p.id)).toEqual([zulu.id, alpha.id, mike.id])
    }
  })

  it('orders tied minutes and untimed completions consistently without modifying the inputs', () => {
    const a = rated(1, [day + ' good'])
    const b = rated(2, [day + ' 10:20 easy', day + ' good'])
    const c = rated(3, [day + ' 10:20 hard'])
    const d = rated(4, [day + ' easy'])
    const e = rated(5, [day + ' 00:00 again'])
    const library = [d, c, e, b, a]
    const queue = queueFor(library)
    const before = JSON.stringify({ library, queue })
    const expected = [b.id, c.id, e.id, a.id, d.id]

    expect(readQueue(library, queue).plan.done.map(p => p.id)).toEqual(expected)
    expect(JSON.stringify({ library, queue })).toBe(before)
    const reopened = structuredClone(library).reverse()
    expect(readQueue(reopened, structuredClone(queue)).plan.done.map(p => p.id)).toEqual(expected)
  })
})

it('reserves only automatic fresh rows on replan, including a restorable suspended skip', () => {
  const day = '2026-11-28'
  const rated = note(1, 'Tree', [], day), fresh = note(2, 'Graph', [])
  const rules = { ...defaultSettings, newLimit: 3, patternLimit: 1 }
  const queue = { day, folder: 'Problems', rows: [{ id: fresh.id, kind: 'fresh' as const }] }
  const plan = (kind?: 'fresh' | 'manual') => replanQueue([rated, fresh], {
    ...queue, rows: kind ? [...queue.rows, { id: rated.id, kind }] : queue.rows,
  }, rules)
  expect(startQueue([rated, fresh], [], day, queue.folder, rules, [], []).rows).toEqual(queue.rows)
  expect(plan()).toEqual(queue.rows)
  expect(plan('manual')).toContainEqual(queue.rows[0])
  expect(plan('fresh')).not.toContainEqual(queue.rows[0])

  const oldSkip = { on: day, id: rated.id, kind: 'fresh' as const }
  const migrated = startQueue([rated, fresh], [], day, queue.folder, rules, [oldSkip], [])
  expect(migrated.rows).toEqual([{ id: rated.id, kind: 'fresh', skipped: true }])
  expect(replanQueue([rated, fresh], migrated, rules)).toEqual(migrated.rows)
  const skipped = { id: rated.id, kind: 'fresh' as const, skipped: true }
  expect(replanQueue([{ ...rated, attempts: [], suspended: true }, fresh], { ...queue, rows: [skipped] }, rules))
    .toEqual([skipped])
})
