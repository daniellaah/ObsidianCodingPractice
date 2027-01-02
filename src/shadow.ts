import { FSRS6Algorithm, FSRS6_DEFAULT_WEIGHTS, FSRS6_MODEL_BOUNDS } from 'ts-fsrs/models/fsrs-6'
import { addDays, daysBetween, review, type Attempt, type Problem } from './model'

const model = new FSRS6Algorithm([...FSRS6_DEFAULT_WEIGHTS], false, FSRS6_MODEL_BOUNDS)
const grades = { again: 1, hard: 2, good: 3, easy: 4 }
const retention = 0.9

type Sample = { probability: number; success: boolean; recorded: boolean }
type Memory = ReturnType<typeof model.next_state>

export function dailyRatings(history: Attempt[], through: string) {
  const days = new Map<string, Attempt>()
  for (const attempt of history) {
    if (attempt.scheduled && attempt.date <= through) days.set(attempt.date, attempt)
  }
  return Array.from(days.values()).sort((a, b) => a.date.localeCompare(b.date))
}

function replay(days: Attempt[], observe?: (sample: Sample) => void) {
  let memory: Memory | null = null
  let previousDay = ''
  for (const attempt of days) {
    const elapsed = memory ? daysBetween(previousDay, attempt.date) : 0
    if (memory && observe) {
      observe({ probability: attempt.fsrsRecall ?? model.forgetting_curve(elapsed, memory.stability),
        success: attempt.rating !== 'again', recorded: attempt.fsrsRecall !== undefined })
    }
    memory = model.next_state(memory, elapsed, grades[attempt.rating])
    previousDay = attempt.date
  }
  return { memory, previousDay }
}

/** An observation at the actual review date, computed exclusively from earlier calendar days. */
export function forecastBeforeRating(history: Attempt[], day: string) {
  const days = dailyRatings(history, day)
  const last = days.at(-1)
  if (last?.date === day) return last.fsrsRecall
  const { memory, previousDay } = replay(days)
  return memory ? model.forgetting_curve(daysBetween(previousDay, day), memory.stability) : undefined
}

export function shadowReport(problems: Pick<Problem, 'attempts' | 'suspended'>[], today: string) {
  const workload = Array.from({ length: 7 }, (_, i) => ({ date: addDays(today, i), live: 0, shadow: 0 }))
  const cohort = () => ({ count: 0, successes: 0, probabilitySum: 0 })
  const recorded = cohort(), historical = cohort()
  for (const problem of problems) {
    const days = dailyRatings(problem.attempts, today)
    const { memory, previousDay } = replay(days, sample => {
      const group = sample.recorded ? recorded : historical
      group.count++
      group.successes += Number(sample.success)
      group.probabilitySum += sample.probability
    })
    if (!memory || problem.suspended) continue
    const liveDue = review(days).nextReview!
    const interval = Math.min(180, Math.max(1, Math.round(model.next_interval(memory.stability, retention))))
    const shadowDue = addDays(previousDay, interval)
    for (const [key, due] of [['live', liveDue], ['shadow', shadowDue]] as const) {
      const bucket = workload[Math.max(0, daysBetween(today, due))]
      if (bucket) bucket[key]++
    }
  }
  return { recorded, historical, workload }
}
