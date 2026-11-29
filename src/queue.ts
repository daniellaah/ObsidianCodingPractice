import { inList } from './problem-lists'
import { review, dailyPlan, type Added, type Limits, type SkipKind, type Problem, type Today } from './model'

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
  return { plan: dailyPlan(library, added, day, options, kinds, extraCount), skipped }
}

export function unavailableProblems(plan: Today, skipped: Problem[]) {
  const statuses = new Map<string, 'queued' | 'done' | 'skipped'>()
  for (const p of [...plan.manual, ...plan.due, ...plan.fresh]) statuses.set(p.id, 'queued')
  for (const p of plan.done) statuses.set(p.id, 'done')
  for (const p of skipped) statuses.set(p.id, 'skipped')
  return statuses
}

export function queueOverview(library: Problem[], plan: Today, skipped: Problem[], day: string, rules: Limits) {
  const status = unavailableProblems(plan, skipped)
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
