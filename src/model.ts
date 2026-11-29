/** What a problem note says, and what follows from it. Nothing here touches Obsidian, so it runs in tests. */

import { inList, type PracticeScope } from './problem-lists'

export const RATINGS = ['again', 'hard', 'good', 'easy'] as const
export type Rating = (typeof RATINGS)[number]
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Unknown'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]
export type Source = 'leetcode' | 'fastprep' | 'custom'

export type Attempt = { date: string; time?: string; rating: Rating; scheduled: boolean; fsrsRecall?: number }
export type InterviewSource = { company: string; stages: string[] }

export type Problem = {
  interviewSources: InterviewSource[]
  id: string; path: string; title: string; number: number | null; source: Source; url: string | null
  difficulty: Difficulty; problemSets: string[]; patterns: string[]; subpatterns: string[]; companies: string[]
  /** Each sub-pattern with the pattern it belongs to: two patterns can each have a sub-pattern of one name. */
  goals: Goal[]
  /** Rated practices from the practice_log property, oldest first. */
  attempts: Attempt[]
  suspended: boolean
}

export type Goal = { pattern: string; name: string }
export const goalKey = (goal: Goal) => `${goal.pattern} › ${goal.name}`

export const parentPatterns = (p: Problem) => [...new Set([...p.patterns, ...p.goals.map(g => g.pattern)].filter(Boolean))]

/** The day of the latest rated practice, or '' for a problem never practiced. */
export const lastPracticed = (p: Pick<Problem, 'attempts'>) => p.attempts.at(-1)?.date ?? ''

export type Review = { lastPracticed: string | null; lastRating: Rating | null; interval: number | null; nextReview: string | null }

const MAX_INTERVAL = 180
const ID = /^(leetcode|fastprep|custom):[A-Za-z0-9][A-Za-z0-9._-]*$/
const DAY = /^\d{4}-\d{2}-\d{2}$/
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/
const RATING_LINE = /^\s*[-*]\s+(?:Coding\s+)?rating:\s*`?(again|hard|good|easy)\b`?/i
const SOURCE_LINE = /^\s*[-*]\s+Source:\s*`?([a-z_]+)`?\s*$/i
/** `[[path|Name]]` gives Name; a plain string stays as written. */
export function linkName(value: string): string {
  const link = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(value.trim())
  if (!link) return value.trim()
  return (link[2] ?? link[1].replace(/\/README(?:\.md)?$/, '').split('/').pop() ?? '').trim()
}

/** `[[…/Patterns/<Pattern>/<Sub-pattern>/README.md|Name]]` names its pattern; anything else falls back to the note's first pattern. */
export function linkGoal(value: string, fallback: string): Goal {
  const path = /^\[\[([^\]|]+)/.exec(value.trim())?.[1].replace(/\/README(?:\.md)?$/, '').split('/') ?? []
  const at = path.lastIndexOf('Patterns')
  return { pattern: at >= 0 && path.length === at + 3 ? path[at + 1] : fallback, name: linkName(value) }
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && !!item.trim()).map(item => item.trim()) : []

/** Offsets refer to the original text so inserting a record preserves the rest byte for byte. */
function* markdownLines(body: string) {
  let fence = '', offset = 0, comment = false
  for (const raw of body.split('\n')) {
    const line = raw.replace(/\r$/, '')
    const start = offset
    offset += raw.length + 1
    if (comment) {
      if (line.includes('%%')) comment = false
      continue
    }
    const marker = FENCE.exec(line)
    if (marker) {
      if (!fence) fence = marker[1]
      else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = ''
      continue
    }
    if (fence) continue
    if (line.trimStart().startsWith('%%')) {
      comment = !line.trimStart().slice(2).includes('%%')
      continue
    }
    yield { line, start }
  }
}

function dateHeading(line: string) {
  const day = /^## (\d{4}-\d{2}-\d{2})\s*$/.exec(line)?.[1]
  if (!day || !Number.isFinite(utc(day)) || addDays(day, 0) !== day) return ''
  return day
}

/** One practice_log entry: `2026-11-27 10:35 hard`, optionally followed by `backfill` and `fsrs=0.873214`. */
const LOG_ENTRY = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?\s+(again|hard|good|easy)((?:\s+\S+)*)\s*$/i

export function parseLogEntry(value: string): Attempt | null {
  const match = LOG_ENTRY.exec(value.trim())
  if (!match || dateHeading('## ' + match[1]) !== match[1]) return null
  const attempt: Attempt = { date: match[1], ...(match[2] ? { time: match[2] } : {}), rating: match[3].toLowerCase() as Rating, scheduled: true }
  for (const flag of match[4].trim().split(/\s+/).filter(Boolean)) {
    if (flag.toLowerCase() === 'backfill') attempt.scheduled = false
    const recall = /^fsrs=(0\.\d{6}|1\.000000)$/.exec(flag)
    if (recall) attempt.fsrsRecall = Number(recall[1])
  }
  return attempt
}

export function formatLogEntry(attempt: Attempt): string {
  return [attempt.date, attempt.time, attempt.rating, attempt.scheduled ? '' : 'backfill',
    attempt.fsrsRecall === undefined ? '' : 'fsrs=' + attempt.fsrsRecall.toFixed(6)].filter(Boolean).join(' ')
}

/** Rated practices from a practice_log value. Entries the plugin cannot read are left alone and not counted. */
export function parseLog(value: unknown): Attempt[] {
  const entries = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  return entries.flatMap(entry => {
    const attempt = typeof entry === 'string' ? parseLogEntry(entry) : null
    return attempt ? [attempt] : []
  }).sort((a, b) => a.date.localeCompare(b.date))
}

/** Ratings written under `# Practice History` by earlier versions, read once to fill practice_log. */
export function legacyHistory(body: string): Attempt[] {
  const attempts: Attempt[] = []
  let inside = false, day = '', time = '', rating: Rating | undefined, backfill = false
  let fsrsRecall: number | undefined
  function flush() {
    if (day && rating) attempts.push({ date: day, ...(time ? { time } : {}), rating, scheduled: !backfill, ...(fsrsRecall === undefined ? {} : { fsrsRecall }) })
    fsrsRecall = undefined
    rating = undefined
    backfill = false
  }
  for (const { line } of markdownLines(body)) {
    if (line.startsWith('# ')) {
      flush()
      inside = line.trimEnd() === '# Practice History'
      day = ''
    } else if (inside && line.startsWith('## ')) {
      flush()
      day = dateHeading(line)
      time = ''
    } else if (day) {
      if (/^### |^\s*[-*]\s+Attempt ID:/i.test(line)) {
        flush()
        if (line.startsWith('### ')) time = /^### (\d{2}:\d{2})\s*$/.exec(line)?.[1] ?? ''
      }
      const rated = RATING_LINE.exec(line)
      if (rated) {
        if (rating) flush()
        rating = rated[1].toLowerCase() as Rating
      }
      const forecast = /^<!-- fsrs-6-v1 recall: (0\.\d{6}|1\.000000) -->$/.exec(line)
      if (forecast && rating) fsrsRecall = Number(forecast[1])
      const source = SOURCE_LINE.exec(line)
      if (source) backfill = source[1].toLowerCase() === 'historical_backfill'
    }
  }
  flush()
  return attempts.sort((a, b) => a.date.localeCompare(b.date))
}

/** A problem from its note, or the reason the note cannot be one. Ratings come from practice_log; the body is the
 *  user's own writing and only supplies interview sources. `legacy` reads body ratings for a note without practice_log. */
export function parseProblem(path: string, properties: Record<string, unknown> | undefined, body: string, legacy = false): Problem | string {
  if (!properties) return 'no properties'
  const id = properties.problem_id
  if (typeof id !== 'string' || !ID.test(id)) return 'no valid problem_id'
  const title = properties.title
  if (typeof title !== 'string' || !title.trim()) return 'no title'
  const [source, rest] = [id.slice(0, id.indexOf(':')) as Source, id.slice(id.indexOf(':') + 1)]
  const url = typeof properties.source === 'string' && /^https?:\/\//.test(properties.source) ? properties.source : null
  const difficulty = DIFFICULTIES.includes(properties.difficulty as Difficulty) ? properties.difficulty as Difficulty : 'Unknown'
  const patterns = strings(properties.patterns).map(linkName)
  return {
    id, path, title: title.trim(), source, url, difficulty,
    number: source === 'leetcode' && /^[1-9]\d*$/.test(rest) ? Number(rest) : null,
    problemSets: strings(properties.problem_sets), companies: strings(properties.companies),
    patterns, subpatterns: strings(properties.subpatterns).map(linkName),
    goals: strings(properties.subpatterns).map(link => linkGoal(link, patterns[0] ?? '')),
    attempts: legacy && properties.practice_log === undefined ? legacyHistory(body) : parseLog(properties.practice_log),
    interviewSources: parseInterviewSources(body), suspended: properties.suspended === true,
  }
}

export const displayTitle = (problem: Pick<Problem, 'number' | 'title'>) =>
  problem.number === null ? problem.title : `${problem.number}. ${problem.title}`

const utc = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86_400_000)
export const addDays = (day: string, days: number) => new Date(utc(day) + days * 86_400_000).toISOString().slice(0, 10)

export function practiceDay(date = new Date()): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

/** again 1 day, hard 3 days, good doubles and easy triples the days actually remembered (at least 7 and 14), up to 180. */
export function nextInterval(rating: Rating, remembered: number): number {
  const days = rating === 'again' ? 1 : rating === 'hard' ? 3 : rating === 'good' ? Math.max(7, remembered * 2) : Math.max(14, remembered * 3)
  return Math.min(days, MAX_INTERVAL)
}

/** The days an item was actually remembered. An early review counts the days that passed; a late one counts its
 *  scheduled interval plus half the days beyond it, at most twice that interval. */
export function remembered(elapsed: number, scheduled: number): number {
  if (!scheduled || elapsed <= scheduled) return elapsed
  return Math.min(scheduled + Math.floor((elapsed - scheduled) / 2), 2 * scheduled)
}

/** The review date that follows from the rated practices in a note. Of several ratings on one day the last one
 *  stands, so correcting a rating replaces it instead of counting as a review after zero days. */
export function review(attempts: Attempt[]): Review {
  type Step = { date: string; interval: number; rating: Rating }
  // Assertions keep the loop's assignments from narrowing both to null.
  let last = null as Step | null, before = null as Step | null
  for (const attempt of attempts) {
    if (!attempt.scheduled || !DAY.test(attempt.date)) continue
    if (last?.date !== attempt.date) before = last
    const base: number = before ? remembered(daysBetween(before.date, attempt.date), before.interval) : 0
    last = { date: attempt.date, interval: nextInterval(attempt.rating, base), rating: attempt.rating }
  }
  if (!last) {
    const backfilled = attempts[attempts.length - 1]
    return { lastPracticed: backfilled?.date ?? null, lastRating: backfilled?.rating ?? null, interval: null, nextReview: null }
  }
  return { lastPracticed: last.date, lastRating: last.rating, interval: last.interval, nextReview: addDays(last.date, last.interval) }
}

/** The schedule a rating given on `day` would leave. */
export function reviewAfter(attempts: Attempt[], day: string, rating: Rating): Review {
  return review([...attempts, { date: day, rating, scheduled: true }].sort((a, b) => a.date.localeCompare(b.date)))
}

/** LeetCode by number, then FastPrep and the rest by title. */
export function libraryOrder(a: Problem, b: Problem): number {
  const rank = (problem: Problem) => problem.source === 'leetcode' ? 0 : problem.source === 'fastprep' ? 1 : 2
  if (rank(a) !== rank(b)) return rank(a) - rank(b)
  if (a.number !== null && b.number !== null && a.number !== b.number) return a.number - b.number
  return a.title.localeCompare(b.title)
}

export type Activity = { perDay: Record<string, number>; streak: number; longest: number; days: number; practices: number; best: string }

/** Rated attempts per day over the past year. */
export function activity(problems: Problem[], today: string): Activity {
  const from = addDays(today, -364)
  const perDay: Record<string, number> = {}
  for (const problem of problems) for (const attempt of problem.attempts) {
    if (attempt.date >= from && attempt.date <= today) perDay[attempt.date] = (perDay[attempt.date] ?? 0) + 1
  }
  const days = Object.keys(perDay).sort()
  let longest = 0, run = 0, previous = ''
  for (const day of days) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = day
  }
  // Today not practiced yet does not break a streak that reached yesterday.
  let streak = 0
  for (let day = perDay[today] ? today : addDays(today, -1); perDay[day]; day = addDays(day, -1)) streak++
  return { perDay, streak, longest, days: days.length, practices: days.reduce((sum, day) => sum + perDay[day], 0),
    best: days.reduce((best, day) => perDay[day] > (perDay[best] ?? 0) ? day : best, '') }
}

/** The past year as week columns from Monday, the last column ending today. */
export function calendarWeeks(today: string, weeks = 52): string[][] {
  const weekday = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7
  const days = Array.from({ length: 7 * (weeks - 1) + weekday + 1 }, (_, index) => addDays(today, index - (7 * (weeks - 1) + weekday)))
  return Array.from({ length: Math.ceil(days.length / 7) }, (_, week) => days.slice(week * 7, week * 7 + 7))
}

export type Status = 'new' | 'unscheduled' | 'learning' | 'reviewing' | 'stable'

export function practiceStatus(schedule: Review, stableDays: number): Status {
  if (!schedule.lastRating) return 'new'
  if (!schedule.nextReview) return 'unscheduled'
  if (schedule.lastRating === 'again' || schedule.lastRating === 'hard') return 'learning'
  return (schedule.interval ?? 0) >= stableDays ? 'stable' : 'reviewing'
}

export type Added = { id: string; on: string; folder?: string }

export function awaitsFirstSchedule(problem: Problem) {
  return problem.attempts.length > 0 && !problem.attempts.some(a => a.scheduled)
}
export const NEW_POLICIES = ['subpattern', 'pattern', 'library', 'difficulty'] as const
export const REVIEW_POLICIES = ['overdue', 'weakest', 'oldest'] as const
export const MIX_POLICIES = ['reviews-first', 'new-first', 'interleave'] as const
export type Limits = {
  practiceScope: PracticeScope; selectionMode: 'separate' | 'pattern'
  reviewLimit: number; newLimit: number
  newPolicy: typeof NEW_POLICIES[number]; reviewPolicy: typeof REVIEW_POLICIES[number]
  mixPolicy: typeof MIX_POLICIES[number]; reviewsPerNew: number
}
export type Today = { due: Problem[]; fresh: Problem[]; manual: Problem[]; done: Problem[]; automaticOrder?: string[] }

export type SkipKind = 'manual' | 'due' | 'fresh'

type DueCandidate = { problem: Problem; date: string; rank: number }
const byDueDate = (a: DueCandidate, b: DueCandidate) =>
  a.date.localeCompare(b.date) || libraryOrder(a.problem, b.problem) || a.problem.id.localeCompare(b.problem.id)

function countPatterns(problem: Problem, parents: Map<string, number>, subs: Map<string, number>) {
  for (const key of parentPatterns(problem)) parents.set(key, (parents.get(key) ?? 0) + 1)
  for (const key of new Set(problem.goals.map(goalKey))) subs.set(key, (subs.get(key) ?? 0) + 1)
}

/** Candidates arrive in due-date or library order. Each bucket keeps that order and advances past
 * multi-tagged questions already chosen through another bucket. Both passes share today's coverage. */
function pickByPattern(candidates: Problem[], limit: number, recency: Map<string, string>,
  parents: Map<string, number>, subs: Map<string, number>): Problem[] {
  if (limit <= 0) return []
  type Bucket = { parent: string; sub: string; indices: number[]; next: number }
  const groups = new Map<string, Map<string, Bucket>>()
  for (const [index, problem] of candidates.entries()) {
    const patterns = parentPatterns(problem)
    for (const parent of patterns.length ? patterns : ['']) {
      const grouped = groups.get(parent) ?? new Map<string, Bucket>()
      groups.set(parent, grouped)
      const keys = problem.goals.filter(goal => goal.pattern === parent).map(goalKey)
      for (const sub of new Set(keys.length ? keys : [''])) {
        const bucket = grouped.get(sub) ?? { parent, sub, indices: [], next: 0 }
        bucket.indices.push(index)
        grouped.set(sub, bucket)
      }
    }
  }
  const picked = new Set<Problem>()
  const remaining = [...groups.values()].map(group => [...group.values()])
  while (picked.size < limit) {
    let best: Bucket | undefined
    for (const group of remaining) {
      let within: Bucket | undefined
      let fewestSub = Infinity
      for (const bucket of group) {
        while (bucket.next < bucket.indices.length && picked.has(candidates[bucket.indices[bucket.next]])) bucket.next++
        if (bucket.next === bucket.indices.length) continue
        const subCount = parents.has(bucket.parent) && bucket.sub ? subs.get(bucket.sub) ?? 0 : 0
        if (!within || subCount < fewestSub ||
          (subCount === fewestSub && bucket.indices[bucket.next] < within.indices[within.next])) {
          within = bucket
          fewestSub = subCount
        }
      }
      if (!within) continue
      if (!best) { best = within; continue }
      const order = Number(!within.parent) - Number(!best.parent)
        || (parents.get(within.parent) ?? 0) - (parents.get(best.parent) ?? 0)
        || (recency.get(within.parent) ?? '').localeCompare(recency.get(best.parent) ?? '')
        || within.indices[within.next] - best.indices[best.next]
      if (order < 0) best = within
    }
    if (!best) break
    const problem = candidates[best.indices[best.next++]]
    picked.add(problem)
    countPatterns(problem, parents, subs)
  }
  return [...picked]
}

function selectNewProblems(fresh: Problem[], count: number, policy: Limits['newPolicy'],
  groupKeys: (problem: Problem) => string[], recency: Map<string, string>) {
  if (policy === 'library') return fresh.slice(0, count)
  if (policy === 'difficulty') {
    fresh.sort((a, b) => DIFFICULTIES.indexOf(a.difficulty) - DIFFICULTIES.indexOf(b.difficulty))
    return fresh.slice(0, count)
  }
  const pools = new Map<string, Problem[]>()
  const ungrouped: Problem[] = []
  for (const problem of fresh) {
    const keys = new Set(groupKeys(problem))
    if (!keys.size) ungrouped.push(problem)
    for (const key of keys) {
      if (!pools.has(key)) pools.set(key, [])
      pools.get(key)!.push(problem)
    }
  }
  const ordered = [...pools.keys()].sort((a, b) => (recency.get(a) ?? '').localeCompare(recency.get(b) ?? ''))
  const picked = new Set<Problem>()
  const iterators = ordered.map(key => pools.get(key)!.values())
  while (iterators.length && picked.size < count) {
    for (let i = 0; i < iterators.length && picked.size < count;) {
      let candidate = iterators[i].next()
      while (!candidate.done && picked.has(candidate.value)) candidate = iterators[i].next()
      if (candidate.done) iterators.splice(i, 1)
      else { picked.add(candidate.value); i++ }
    }
  }
  return [...picked, ...ungrouped.slice(0, count - picked.size)]
}

/** Manual batches use the daily mix as weights, even after today's automatic slots are spent. */
function extraSlots(count: number, rules: Limits, due: number, fresh: number) {
  const availableDue = rules.reviewLimit > 0 ? due : 0
  const availableNew = rules.newLimit > 0 ? fresh : 0
  const total = Math.min(count, availableDue + availableNew)
  if (!total) return { reviewSlots: 0, newSlots: 0 }
  const share = total * rules.newLimit / (rules.newLimit + rules.reviewLimit)
  // Break a half-slot tie in favor of the first type in the selected presentation order.
  const targetNew = rules.mixPolicy === 'new-first' ? Math.floor(share + 0.5) : Math.ceil(share - 0.5)
  const newSlots = Math.max(total - availableDue, Math.min(availableNew, targetNew))
  return { reviewSlots: total - newSlots, newSlots }
}

/** The daily budgets count distinct completed questions, including after reload.
 * An early or explicitly added extra review never consumes an automatic due slot. */
export function dailyPlan(problems: Problem[], added: Added[], today: string, options: Limits,
  skips: ReadonlyMap<string, SkipKind> = new Map(), extraCount?: number): Today {
  const plan: Today = { due: [], fresh: [], manual: [], done: [] }
  const manual = new Set(added.filter(entry => entry.on === today).map(entry => entry.id))
  const manualById = new Map<string, Problem>()
  const recency = new Map<string, string>()
  const groupKeys = (p: Problem) => options.selectionMode === 'pattern' || options.newPolicy === 'pattern' ? parentPatterns(p) : p.goals.map(goalKey)
  let spentDue: DueCandidate | undefined
  const rememberDue = (candidate: DueCandidate) => {
    if (!spentDue || byDueDate(candidate, spentDue) < 0) spentDue = candidate
  }
  const due: DueCandidate[] = [], fresh: Problem[] = []
  let doneNew = 0, doneDue = 0
  for (const problem of problems) {
    const attempts = problem.attempts
    const last = attempts.at(-1), lastDay = last?.date ?? ''
    const inScope = inList(problem, options.practiceScope)
    for (const key of inScope ? groupKeys(problem) : []) {
      if (lastDay > (recency.get(key) ?? '')) recency.set(key, lastDay)
    }
    const firstToday = attempts.findIndex(attempt => attempt.scheduled && attempt.date === today)
    if (firstToday !== -1) {
      plan.done.push(problem)
      if (manual.has(problem.id)) continue
      if (!attempts.slice(0, firstToday).some(a => a.scheduled)) doneNew++
      else {
        const prior = review(attempts.slice(0, firstToday)).nextReview
        if (prior && prior <= today) {
          doneDue++
          if (inScope) rememberDue({ problem, date: prior, rank: 0 })
        }
      }
      continue
    }
    if (problem.suspended) continue
    const skipped = skips.get(problem.id)
    if (skipped) {
      if (skipped === 'due' && inScope) {
        const next = review(attempts).nextReview
        if (next && next <= today) rememberDue({ problem, date: next, rank: 0 })
      }
      continue
    }
    if (manual.has(problem.id)) {
      manualById.set(problem.id, problem)
      continue
    }
    if (!inScope) continue
    const next = review(attempts).nextReview
    if (next && next <= today) {
      let rank = 0
      if (options.selectionMode === 'separate' && options.reviewPolicy === 'weakest' && last) rank = RATINGS.indexOf(last.rating)
      if (options.selectionMode === 'separate' && options.reviewPolicy === 'oldest') rank = daysBetween(today, lastDay)
      due.push({ problem, date: next, rank })
    }
    else if (!next) fresh.push(problem)
  }
  for (const id of manual) {
    const p = manualById.get(id)
    if (p) plan.manual.push(p)
  }
  let skippedDue = 0, skippedNew = 0
  for (const kind of skips.values()) {
    if (kind === 'due') skippedDue++
    if (kind === 'fresh') skippedNew++
  }
  const { reviewSlots, newSlots } = extraCount === undefined
    ? { reviewSlots: Math.max(0, options.reviewLimit - doneDue - skippedDue), newSlots: Math.max(0, options.newLimit - doneNew - skippedNew) }
    : extraSlots(extraCount, options, due.length, fresh.length)
  due.sort((a, b) => a.rank - b.rank || byDueDate(a, b))
  if (options.selectionMode === 'pattern') {
    const parents = new Map<string, number>(), subs = new Map<string, number>()
    for (const problem of [...plan.done, ...plan.manual]) countPatterns(problem, parents, subs)
    // Reconstruct the first review from today's history so rating out of order, skipping or
    // reopening the practice view cannot award the oldest-due slot a second time.
    if (reviewSlots && due.length && (!spentDue || byDueDate(due[0], spentDue) < 0)) {
      const first = due.shift()!.problem
      plan.due.push(first)
      countPatterns(first, parents, subs)
    }
    plan.due.push(...pickByPattern(due.map(entry => entry.problem), reviewSlots - plan.due.length, recency, parents, subs))
    plan.fresh = pickByPattern(fresh, newSlots, recency, parents, subs)
  } else {
    plan.due = due.slice(0, reviewSlots).map(entry => entry.problem)
    plan.fresh = selectNewProblems(fresh, newSlots, options.newPolicy, groupKeys, recency)
  }
  if (options.mixPolicy === 'new-first') plan.automaticOrder = [...plan.fresh, ...plan.due].map(p => p.id)
  if (options.mixPolicy === 'interleave') {
    // An extra batch starts its own interleave cycle. Today's automatic queue resumes its cycle.
    const priorDue = extraCount === undefined ? doneDue : 0, priorNew = extraCount === undefined ? doneNew : 0
    const ids: string[] = []
    let d = 0, n = 0
    while (d < plan.due.length && n < plan.fresh.length) {
      if (priorDue + d < (priorNew + n + 1) * options.reviewsPerNew) ids.push(plan.due[d++].id)
      else ids.push(plan.fresh[n++].id)
    }
    plan.automaticOrder = ids.concat(plan.due.slice(d).map(p => p.id), plan.fresh.slice(n).map(p => p.id))
  }
  return plan
}

/** Manual ordering affects presentation only. The scheduler still owns membership and budgets. */
export function orderedPending(plan: Today, ids: readonly string[] = []): Problem[] {
  const available = new Map([...plan.due, ...plan.fresh, ...plan.manual].map(p => [p.id, p]))
  const ordered: Problem[] = []
  for (const id of [...ids, ...(plan.automaticOrder ?? [])]) {
    const p = available.get(id)
    if (p) { ordered.push(p); available.delete(id) }
  }
  return [...ordered, ...available.values()]
}

/** The entries under `## Interview sources`: `- [title](<url>) · Company · …`, each with an optional
 *  `  - Stage: Phone Screen · Onsite · …` line. */
export function parseInterviewSources(body: string): InterviewSource[] {
  const sources: InterviewSource[] = []
  let inside = false, fence = ''
  for (const line of body.split(/\r?\n/)) {
    const marker = FENCE.exec(line)
    if (marker) { if (!fence) fence = marker[1]; else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = ''; continue }
    if (fence) continue
    if (/^#{1,2} /.test(line)) { inside = /^## Interview sources\s*$/.test(line); continue }
    if (!inside) continue
    const entry = /^- \[[^\]]*\]\([^)]*\)\s*·\s*([^·]+)/.exec(line)
    if (entry) { sources.push({ company: entry[1].trim(), stages: [] }); continue }
    const stage = /^\s+- Stage:\s*(.+)$/.exec(line)
    if (stage && sources.length) {
      sources[sources.length - 1].stages = stage[1].split('·').map(part => part.trim()).filter(part => ['OA', 'Non-OA', 'Phone Screen', 'Onsite'].includes(part))
    }
  }
  return sources
}
