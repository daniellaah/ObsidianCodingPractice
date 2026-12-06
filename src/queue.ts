import { inList } from './problem-lists'
import { review, dailyPlan, orderedPending, type Added, type Limits, type SkipKind, type Problem, type Today } from './model'

export type Skip = { id: string; on: string; kind: SkipKind }

/** Reserve a skipped automatic slot even if later ratings change which problems rank first. */
export function planQueue(library: Problem[], added: Added[], day: string, options: Limits, skips: Skip[], extraCount?: number) {
  const byId = new Map(library.map(problem => [problem.id, problem]))
  const skipped: Problem[] = []
  const kinds = new Map<string, SkipKind>()
  for (const entry of skips) {
    const problem = byId.get(entry.id)
    if (entry.on !== day || !problem || problem.suspended || kinds.has(entry.id)
      || problem.attempts.some(attempt => attempt.scheduled && attempt.date === day)) continue
    skipped.push(problem)
    kinds.set(entry.id, entry.kind)
  }
  // Legacy fresh skips remain automatic rows even when a later rating or suspension hides them.
  const retainedFresh = new Set(skips.filter(entry => entry.on === day && entry.kind === 'fresh').map(entry => entry.id))
  return { plan: dailyPlan(library, added, day, options, kinds, extraCount, retainedFresh), skipped }
}

export type QueueRow = { id: string; kind: SkipKind; skipped?: boolean }
export type DayQueue = { day: string; folder: string; rows: QueueRow[] }

function pendingRowsById(plan: Today) {
  const rows = new Map<string, QueueRow>()
  for (const kind of ['due', 'fresh', 'manual'] as const) {
    for (const { id } of plan[kind]) rows.set(id, { id, kind })
  }
  return rows
}

/** Replace pending rows only. Keep completed rows for rating undo and skipped rows for restoration. */
export function replanQueue(library: Problem[], queue: DayQueue, rules: Limits): QueueRow[] {
  const skips = new Map(queue.rows.filter(row => row.skipped).map(row => [row.id, row.kind]))
  const freshIds = new Set(queue.rows.filter(row => row.kind === 'fresh').map(row => row.id))
  const retainedFresh = new Set(library.filter(p => freshIds.has(p.id) &&
    p.attempts.some(attempt => attempt.scheduled && attempt.date === queue.day)).map(p => p.id))
  const plan = dailyPlan(library, [], queue.day, rules, skips, 'replan', retainedFresh)
  const done = new Set(plan.done.map(p => p.id))
  const retained = queue.rows.filter(row => row.skipped || done.has(row.id))
  const rows = pendingRowsById(plan)
  return [...retained, ...orderedPending(plan).map(p => rows.get(p.id)!)]
}

/** Seed once, including any manual order, additions and restorable skips from an older install. */
export function startQueue(library: Problem[], added: Added[], day: string, folder: string, rules: Limits,
  skips: Skip[], order: string[]): DayQueue {
  const { plan } = planQueue(library, added, day, rules, skips)
  const rows = pendingRowsById(plan)
  for (const entry of added) if (entry.on === day) rows.set(entry.id, { id: entry.id, kind: 'manual' })
  for (const skip of skips) if (skip.on === day) rows.set(skip.id, { id: skip.id, kind: skip.kind, skipped: true })
  const ids = new Set([...order, ...orderedPending(plan).map(p => p.id), ...rows.keys()])
  return { day, folder, rows: [...ids].flatMap(id => rows.get(id) ?? []) }
}

function latestCompletionTime(problem: Problem, day: string) {
  let latest = ''
  for (const attempt of problem.attempts) {
    if (attempt.scheduled && attempt.date === day && attempt.time && attempt.time > latest) latest = attempt.time
  }
  return latest
}

/** Resolve saved IDs against live notes. Ratings and availability affect only their own rows. */
export function readQueue(library: Problem[], queue: DayQueue) {
  const byId = new Map(library.map(p => [p.id, p]))
  const ratedToday = library.filter(p => p.attempts.some(a => a.scheduled && a.date === queue.day))
  const assigned = new Set(queue.rows.map(row => row.id))
  const done = ratedToday.filter(p => assigned.has(p.id))
    .map(problem => ({ problem, time: latestCompletionTime(problem, queue.day) }))
    .sort((a, b) => b.time.localeCompare(a.time) || a.problem.id.localeCompare(b.problem.id, 'en'))
    .map(entry => entry.problem)
  const completed = new Set(done.map(p => p.id))
  const automaticOrder: string[] = []
  const plan: Today = { due: [], fresh: [], manual: [], done, automaticOrder }
  const skipped: Problem[] = []
  for (const row of queue.rows) {
    const p = byId.get(row.id)
    if (!p || p.suspended || completed.has(p.id)) continue
    if (row.skipped) skipped.push(p)
    else {
      plan[row.kind].push(p)
      automaticOrder.push(p.id)
    }
  }
  return { plan, skipped, unavailable: unavailableProblems(plan, skipped, ratedToday) }
}

export function unavailableProblems(plan: Today, skipped: Problem[], ratedToday = plan.done) {
  const statuses = new Map<string, 'queued' | 'done' | 'skipped'>()
  for (const p of [...plan.manual, ...plan.due, ...plan.fresh]) statuses.set(p.id, 'queued')
  for (const p of ratedToday) statuses.set(p.id, 'done')
  for (const p of skipped) statuses.set(p.id, 'skipped')
  return statuses
}

export function queueOverview(library: Problem[], status: ReturnType<typeof unavailableProblems>, day: string, rules: Limits) {
  const remainingDue: Problem[] = []
  let dueCount = 0
  for (const problem of library) {
    if (problem.suspended) continue
    const state = status.get(problem.id)
    if (state === 'done' || !inList(problem, rules.practiceScope)) continue
    const next = review(problem.attempts).nextReview
    if (next && next <= day) {
      dueCount++
      if (state !== 'queued') remainingDue.push(problem)
    }
  }
  return { dueCount, remainingDue }
}
