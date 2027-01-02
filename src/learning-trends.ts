import { mastery } from './mastery'
import { addDays, type Cause, type Problem } from './model'
import { groupProblems, type Grouping } from './patterns/groups'
import type { Definition } from './patterns/pages'
import { inList, type List } from './problem-lists'
import { dailyRatings } from './shadow'

type CauseGroup = { cause: Cause; count: number; problems: Problem[] }

function period(problems: Problem[], start: string, end: string, causes?: Map<Cause, CauseGroup>) {
  let marked = 0, independent = 0, seconds = 0
  let practiced = 0, mastered = 0, repeated = 0, reviews = 0, positive = 0
  for (const problem of problems) {
    const days = dailyRatings(problem.attempts, end)
    const first = days.findIndex(a => a.date >= start)
    if (first < 0) continue
    practiced++
    if (mastery({ attempts: days }) === 'mastered' && mastery({ attempts: days.slice(0, first) }) !== 'mastered') mastered++
    const tagged = new Set<Cause>()
    let difficult = 0
    for (let i = first; i < days.length; i++) {
      const { outcome, cause } = days[i]
      seconds += days[i].seconds ?? 0
      if (outcome) marked++
      if (outcome === 'independent') independent++
      if (causes && cause) {
        const group = causes.get(cause) ?? { cause, count: 0, problems: [] as Problem[] }
        group.count++
        if (!tagged.has(cause)) group.problems.push({ ...problem, attempts: days })
        tagged.add(cause)
        causes.set(cause, group)
      }
      const good = days[i].rating === 'good' || days[i].rating === 'easy'
      if (!good) difficult++
      if (i === 0) continue // First scheduled attempt is not a review.
      reviews++
      if (good) positive++
    }
    if (difficult >= 2) repeated++
  }
  return { start, end, practiced, mastered, repeated, reviews, positive,
    marked, independent, seconds, independentRate: marked ? Math.round(100 * independent / marked) : null,
    percent: reviews < 3 ? null : Math.round(100 * positive / reviews) }
}

export function learningTrends(problems: Problem[], today: string, span: number, list: List, mode: Grouping, defs: Definition[] = []) {
  const pool = problems.filter(p => !p.suspended && inList(p, list))
  const start = addDays(today, 1 - span)
  const weak = pool.map(p => ({ ...p, attempts: p.attempts.filter(a => a.date <= today) }))
    .filter(p => mastery(p) === 'weak')
  const topics = groupProblems(weak, mode, defs).flatMap(group => group.sections
    .filter(s => s.problems.length)
    .map(section => ({ name: group.name, sections: [section], problems: section.problems })))
    .sort((a,b) => b.problems.length - a.problems.length || a.name.localeCompare(b.name) ||
      a.sections[0].name.localeCompare(b.sections[0].name))
  const causes = new Map<Cause, CauseGroup>()
  const current = period(pool, start, today, causes)
  return {
    current,
    causes: [...causes.values()].sort((a,b) => b.count - a.count || a.cause.localeCompare(b.cause)),
    previous: period(pool, addDays(start, -span), addDays(start, -1)),
    topics, weakCount: weak.length,
  }
}
