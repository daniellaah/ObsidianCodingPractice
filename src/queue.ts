import { dailyPlan, orderedPending, type Limits, type SkipKind, type Problem, type Today } from './model'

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
  const plan = dailyPlan(library, queue.day, rules, skips, 'replan', retainedFresh)
  const done = new Set(plan.done.map(p => p.id))
  const retained = queue.rows.filter(row => row.skipped || done.has(row.id))
  const rows = pendingRowsById(plan)
  return [...retained, ...orderedPending(plan).map(p => rows.get(p.id)!)]
}

export function startQueue(library: Problem[], day: string, folder: string, rules: Limits): DayQueue {
  const plan = dailyPlan(library, day, rules)
  const rows = pendingRowsById(plan)
  return { day, folder, rows: orderedPending(plan).map(p => rows.get(p.id)!) }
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
