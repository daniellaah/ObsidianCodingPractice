import { daysBetween, type Attempt, type Problem } from './model'

export const levels = ['new', 'weak', 'learning', 'familiar', 'mastered'] as const
export type Mastery = typeof levels[number]

/** Read-only estimate. As in review(), the last scheduled rating of each day wins. */
export function mastery({ attempts }: Pick<Problem, 'attempts'>): Mastery {
  if (!attempts.length) return 'new'
  let latest: Attempt | undefined
  let previousDay = ''
  for (let i = attempts.length - 1; i >= 0; i--) {
    const attempt = attempts[i]
    if (!attempt.scheduled || attempt.date === previousDay) continue
    previousDay = attempt.date
    if (attempt.rating === 'again' || attempt.rating === 'hard') {
      if (latest) break
      return attempt.rating === 'again' ? 'weak' : 'learning'
    }
    latest ??= attempt
    if (daysBetween(attempt.date, latest.date) >= 7) return 'mastered'
  }
  return latest ? 'familiar' : 'learning'
}

/** Each problem counts once even when it belongs to several sub-patterns. */
export function masterySummary(problems: readonly Problem[]) {
  const counts: Record<Mastery, number> = { new: 0, weak: 0, learning: 0, familiar: 0, mastered: 0 }
  const seen = new Set<string>()
  for (const problem of problems) {
    if (seen.has(problem.id)) continue
    seen.add(problem.id)
    counts[mastery(problem)]++
  }
  const practiced = seen.size - counts.new
  return { counts, practiced, total: seen.size,
    percent: practiced < 3 ? null : Math.round(100 * counts.mastered / practiced) }
}
