/** What a problem note says, and what follows from it. Nothing here touches Obsidian, so it runs in tests. */

import { heat, interviewPicks, inCurrentPass, targetMatch, type SkillStrategy, type StudyMode } from './interview'
import { classifyProblem } from './classification'
import { inList, type MlScope, type PracticeScope } from './problem-lists'

export const RATINGS = ['again', 'hard', 'good', 'easy'] as const
export type Rating = (typeof RATINGS)[number]
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Unknown'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]
export type Track = 'algorithm' | 'ml'
export type Source = 'deepml' | 'leetcode' | 'fastprep' | 'custom'

export type Attempt = { date: string; time?: string; rating: Rating; scheduled: boolean; fsrsRecall?: number }

export type Problem = {
  id: string; path: string; title: string; number: number | null; track: Track; source: Source; url: string | null
  difficulty: Difficulty; problemSets: string[]; patterns: string[]; subpatterns: string[]; companies: string[]
  /** Each sub-pattern with the pattern it belongs to: two patterns can each have a sub-pattern of one name. */
  goals: Goal[]
  /** Rated practices from the practice_log property, oldest first. */
  attempts: Attempt[]
  suspended: boolean
}

export type Goal = { pattern: string; name: string }

export const parentPatterns = (p: Problem) => [...new Set([...p.patterns, ...p.goals.map(g => g.pattern)].filter(Boolean))]

/** The day of the latest rated practice, or '' for a problem never practiced. */
export const lastPracticed = (p: Pick<Problem, 'attempts'>) => p.attempts.at(-1)?.date ?? ''

export type Review = { lastPracticed: string | null; lastRating: Rating | null; interval: number | null; nextReview: string | null }

const MAX_INTERVAL = 180
const ID = /^(?:deepml:[1-9]\d*|(?:leetcode|fastprep|custom):[A-Za-z0-9][A-Za-z0-9._-]*)$/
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
export function linkGoal(value: string, fallback: string, notePath: string) {
  const link = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(value.trim())
  const path = link?.[1].replace(/\/README(?:\.md)?$/, '').split('/') ?? []
  const at = path.lastIndexOf('Patterns')
  const scoped = at >= 0 && path.length === at + 3
  const pattern = scoped ? path[at + 1] : fallback
  const name = linkName(value)
  // Preserve the normal display name and parent. Use the original link separately for catalog matching.
  const relative = path[0] === '..' || path[0] === '.'
  const folders = relative ? notePath.split('/').slice(0, -1) : []
  let aboveRoot = false
  for (const part of path.slice(0, -1)) {
    if (part === '..') {
      if (folders.length) folders.pop()
      else aboveRoot = true
    } else if (part && part !== '.') folders.push(part)
  }
  const scope = folders.lastIndexOf('Patterns')
  const knownScope = scope < 0 || scope === folders.length - 2
  const sourceParent = !aboveRoot && knownScope ? folders.at(-1) ?? pattern : undefined
  return { pattern, name, sourceParent, target: path.at(-1)?.replace(/\.md$/, ''), aliased: link?.[2] !== undefined }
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
    // Legacy records are top-level Markdown. Four columns of indentation introduce code examples.
    if (/^(?: {4}| {0,3}\t)/.test(line)) continue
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

/** Read a problem and its ratings from the mapped note properties. */
export function parseProblem(path: string, properties: Record<string, unknown> | undefined): Problem | string {
  if (!properties) return 'no properties'
  const id = properties.problem_id
  if (typeof id !== 'string' || !ID.test(id) || (id.startsWith('deepml:') && !Number.isSafeInteger(Number(id.slice(7))))) return 'no valid problem_id'
  const title = properties.title
  if (typeof title !== 'string' || !title.trim()) return 'no title'
  const [source, rest] = [id.slice(0, id.indexOf(':')) as Source, id.slice(id.indexOf(':') + 1)]
  const url = typeof properties.source === 'string' && /^https?:\/\//.test(properties.source) ? properties.source : null
  const difficulty = DIFFICULTIES.includes(properties.difficulty as Difficulty) ? properties.difficulty as Difficulty : 'Unknown'
  const notePatterns = strings(properties.patterns).map(linkName)
  const noteGoals = strings(properties.subpatterns).map(link => linkGoal(link, notePatterns[0] ?? '', path))
  const { patterns, goals } = classifyProblem(id, notePatterns, noteGoals)
  return {
    id, path, title: title.trim(), source, url, difficulty,
    track: properties.track === 'ml' || properties.track === 'algorithm' ? properties.track : source === 'deepml' ? 'ml' : 'algorithm',
    number: (source === 'leetcode' || source === 'deepml') && /^[1-9]\d*$/.test(rest) ? Number(rest) : null,
    problemSets: strings(properties.problem_sets), companies: strings(properties.companies),
    patterns, goals, subpatterns: [...new Set(goals.map(goal => goal.name))],
    attempts: parseLog(properties.practice_log),
    suspended: properties.suspended === true,
  }
}

export const displayTitle = (problem: Pick<Problem, 'number' | 'title'> & Partial<Pick<Problem, 'id'>>) =>
  problem.number === null ? problem.title : `${problem.id?.startsWith('deepml:') ? 'ML ' : ''}${problem.number}. ${problem.title}`

const utc = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86_400_000)
export const addDays = (day: string, days: number) => new Date(utc(day) + days * 86_400_000).toISOString().slice(0, 10)

export function practiceDay(date = new Date()): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

/** Hard halves the previous interval. Good and Easy keep it as a floor, so an early
 *  success cannot shorten the interval or get growth credit for days still ahead. */
export function nextInterval(rating: Rating, elapsed: number, scheduled: number): number {
  if (rating === 'again') return 1
  if (rating === 'hard') return Math.max(3, Math.floor(scheduled / 2))
  const base = remembered(elapsed, scheduled)
  const days = rating === 'good' ? Math.max(7, base * 2) : Math.max(14, base * 3)
  return Math.min(MAX_INTERVAL, Math.max(scheduled, days))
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
    const elapsed = before ? daysBetween(before.date, attempt.date) : 0
    const interval = nextInterval(attempt.rating, elapsed, before?.interval ?? 0)
    last = { date: attempt.date, interval, rating: attempt.rating }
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

/** LeetCode and Deep-ML by number, then FastPrep and the rest by title. */
export function libraryOrder(a: Problem, b: Problem): number {
  const rank = (problem: Problem) => problem.source === 'leetcode' ? 0 : problem.source === 'deepml' ? 1 : problem.source === 'fastprep' ? 2 : 3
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
export const MIX_POLICIES = ['reviews-first', 'new-first', 'interleave', 'random'] as const
export type Limits = {
  studyMode: StudyMode; targetCompany: string; passFrom: string; rotationFrom: string
  hotFirst: boolean; hideHints: boolean; pauseMl: boolean
  firstPassSkillStrategy: SkillStrategy; sprintSkillStrategy: SkillStrategy
  mlScope: MlScope; mlReviewLimit: number; mlNewLimit: number; mlPatternLimit: number
  practiceScope: PracticeScope
  reviewLimit: number; newLimit: number; patternLimit: number
  mixPolicy: typeof MIX_POLICIES[number]
}
export type Today = { due: Problem[]; fresh: Problem[]; manual: Problem[]; done: Problem[]; automaticOrder?: string[] }

export type SkipKind = 'manual' | 'due' | 'fresh'

type DueCandidate = { problem: Problem; date: string }
const byDueDate = (a: DueCandidate, b: DueCandidate) =>
  a.date.localeCompare(b.date) || libraryOrder(a.problem, b.problem) || a.problem.id.localeCompare(b.problem.id)

const subpatternKeys = (p: Problem, parent: string) => {
  const names = p.goals.filter(goal => goal.pattern === parent).map(goal => goal.name)
  return [...new Set(names.length ? names : [''])].map(name => JSON.stringify([parent, name]))
}

function poolsBy(problems: Problem[], keys: (p: Problem) => string[]) {
  const pools = new Map<string, Problem[]>()
  for (const problem of problems) for (const key of keys(problem)) {
    const pool = pools.get(key)
    if (pool) pool.push(problem)
    else pools.set(key, [problem])
  }
  return pools
}

type RotationGroup = { key: string; candidates: Iterator<Problem> }

/** One turn per group, including every label on a shared pick. Earlier groups win ties. */
function* rotate(groups: RotationGroup[], picked: Set<Problem>, spent: Map<string, number>) {
  while (groups.length) {
    let fewest = Infinity
    for (const { key } of groups) fewest = Math.min(fewest, spent.get(key) ?? 0)
    const remaining = []
    for (const group of groups) {
      if ((spent.get(group.key) ?? 0) === fewest) {
        let next = group.candidates.next()
        while (!next.done && picked.has(next.value)) next = group.candidates.next()
        if (next.done) continue
        yield next.value
      }
      remaining.push(group)
    }
    groups = remaining
  }
}

/** An accepted parent must have at least one problem whose other parents fit, too. */
function selectParents(parents: string[], pools: Map<string, Problem[]>, spent: Map<string, number>, limit: number) {
  const all = new Set([...parents, ...spent.keys()])
  if (all.size <= limit) return all
  const narrowed = spent.size > limit
  const selected = new Set(narrowed ? [] : spent.keys())
  if (selected.size === limit) return selected

  // Singleton candidates need no companions. Only multi-parent-only groups require a feasibility check.
  const companions = new Map<string, string[][]>()
  for (const parent of parents) {
    const combinations = new Map<string, string[]>()
    let singleton = false
    for (const p of pools.get(parent)!) {
      const keys = parentPatterns(p)
      if (keys.length > limit || (narrowed && keys.some(key => !spent.has(key)))) continue
      if (keys.length === 1) { singleton = true; break }
      const others = keys.filter(key => key !== parent).sort()
      combinations.set(JSON.stringify(others), others)
    }
    if (!singleton) companions.set(parent, [...combinations.values()])
  }

  const needsCompanions: string[] = []
  let witness = new Set(selected)
  // Resolving overlapping multi-parent-only groups is a combinatorial search on the UI thread.
  // Keep a feasible plan throughout, and cap speculative alternatives across the whole queue.
  let alternativesLeft = 256
  function cover(included: Set<string>): Set<string> | undefined {
    const missing = needsCompanions.find(parent =>
      !companions.get(parent)!.some(keys => keys.every(key => included.has(key))))
    if (missing === undefined) return included
    for (const keys of companions.get(missing)!) {
      if (!alternativesLeft) return
      alternativesLeft--
      const next = new Set([...included, ...keys])
      if (next.size > limit) continue
      const result = cover(next)
      if (result) return result
    }
  }

  for (const parent of parents) {
    if (selected.has(parent) || (narrowed && !spent.has(parent))) continue
    const choices = companions.get(parent)
    if (choices?.length === 0) continue
    selected.add(parent)
    if (choices) needsCompanions.push(parent)
    // Extend the existing plan cheaply. Reconsider earlier companions only when they block this parent.
    let next: Set<string> | undefined
    if (witness.has(parent)) next = witness
    else if (witness.size < limit) {
      for (const keys of choices ?? [[]]) {
        const missing = keys.filter(key => !witness.has(key))
        if (witness.size + 1 + missing.length > limit) continue
        witness.add(parent)
        for (const key of missing) witness.add(key)
        next = witness
        break
      }
    }
    next ??= cover(selected)
    if (next) witness = next === selected ? new Set(selected) : next
    else {
      selected.delete(parent)
      if (choices) needsCompanions.pop()
    }
    if (selected.size === limit) break
  }
  return witness
}

function selectNewProblems(fresh: Problem[], count: number, recency: Map<string, string>,
  subRecency: Map<string, string>, limit: number, reserved: Problem[]) {
  if (count <= 0) return []
  const pools = poolsBy(fresh, parentPatterns)
  const oldest = (keys: Iterable<string>, history: Map<string, string>) =>
    [...keys].sort((a, b) => (history.get(a) ?? '').localeCompare(history.get(b) ?? ''))
  const parents = oldest(pools.keys(), recency)
  const spent = new Map<string, number>()
  const subSpent = new Map<string, number>()
  const credit = (problem: Problem) => {
    for (const parent of parentPatterns(problem)) {
      spent.set(parent, (spent.get(parent) ?? 0) + 1)
      for (const key of subpatternKeys(problem, parent)) subSpent.set(key, (subSpent.get(key) ?? 0) + 1)
    }
  }
  reserved.forEach(credit)
  const allowed = limit ? selectParents(parents, pools, spent, limit) : undefined

  const picked = new Set<Problem>()
  const groups: RotationGroup[] = []
  for (const parent of parents) {
    if (allowed && !allowed.has(parent)) continue
    const candidates = pools.get(parent)!
    const eligible = allowed ? candidates.filter(p => parentPatterns(p).every(key => allowed.has(key))) : candidates
    const keys = (p: Problem) => subpatternKeys(p, parent)
    const subs = poolsBy(eligible, keys)
    const subgroups = oldest(subs.keys(), subRecency).map(key => ({ key, candidates: subs.get(key)!.values() }))
    groups.push({ key: parent, candidates: rotate(subgroups, picked, subSpent) })
  }
  for (const problem of rotate(groups, picked, spent)) {
    picked.add(problem)
    credit(problem)
    if (picked.size === count) break
  }
  if (picked.size < count) for (const p of fresh) {
    if (!parentPatterns(p).length) picked.add(p)
    if (picked.size === count) break
  }
  return [...picked]
}

/** Manual batches use the daily mix as weights, even after today's automatic slots are spent. */
function extraSlots(count: number, rules: Pick<Limits, 'reviewLimit' | 'newLimit'>, due: number, fresh: number) {
  const availableDue = rules.reviewLimit > 0 ? due : 0
  const availableNew = rules.newLimit > 0 ? fresh : 0
  const total = Math.min(count, availableDue + availableNew)
  if (!total) return { reviewSlots: 0, newSlots: 0 }
  const share = total * rules.newLimit / (rules.newLimit + rules.reviewLimit)
  // Give a tied extra slot to reviews, consistently across presentation orders.
  const targetNew = Math.ceil(share - 0.5)
  const newSlots = Math.max(total - availableDue, Math.min(availableNew, targetNew))
  return { reviewSlots: total - newSlots, newSlots }
}

// A day and problem ID determine a stable shuffle key, even when another row is removed.
// FNV-1a followed by a final mix disperses neighboring numeric problem IDs.
function shuffleKey(day: string, id: string) {
  let hash = 2166136261
  for (const char of day + '/' + id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  return (hash ^ (hash >>> 13)) >>> 0
}

export function trackRules(options: Limits, track: Track) {
  if (track === 'ml') {
    const paused = options.studyMode === 'first-pass' && options.pauseMl
    return { practiceScope: options.mlScope, newLimit: paused ? 0 : options.mlNewLimit,
      reviewLimit: paused ? 0 : options.mlReviewLimit, patternLimit: options.mlPatternLimit }
  }
  return { practiceScope: options.practiceScope, newLimit: options.studyMode === 'consolidate' ? 0 : options.newLimit,
    reviewLimit: options.studyMode === 'first-pass' ? 0 : options.reviewLimit, patternLimit: options.patternLimit }
}

function trackPool(options: Limits, track: Track) {
  return {
    track, rules: trackRules(options, track), history: [] as Problem[],
    recency: new Map<string, string>(), subRecency: new Map<string, string>(),
    due: [] as DueCandidate[], fresh: [] as Problem[], reserved: [] as Problem[],
    doneNew: 0, doneDue: 0, skippedNew: 0, skippedDue: 0,
  }
}

/** The daily budgets count distinct completed questions, including after reload.
 * Explicit replanning counts all completed reviews, including early reviews. */
export function dailyPlan(problems: Problem[], added: Added[], today: string, options: Limits,
  skips: ReadonlyMap<string, SkipKind> = new Map(), batch?: number | 'replan', retainedFresh: ReadonlySet<string> = new Set()): Today {
  const plan: Today = { due: [], fresh: [], manual: [], done: [] }
  const manual = new Set(added.filter(entry => entry.on === today).map(entry => entry.id))
  const manualById = new Map<string, Problem>()
  const pools = { algorithm: trackPool(options, 'algorithm'), ml: trackPool(options, 'ml') }
  for (const problem of problems) {
    const pool = pools[problem.track]
    const { recency, subRecency, reserved, due, fresh, rules } = pool
    const attempts = problem.attempts
    const firstPass = problem.track === 'algorithm' && options.studyMode === 'first-pass'
    const sprint = problem.track === 'algorithm' && options.studyMode === 'sprint'
    const lastDay = lastPracticed(problem)
    const inScope = inList(problem, rules.practiceScope)
    if (inScope && lastDay && !problem.suspended) pool.history.push(problem)
    if (lastDay) for (const key of parentPatterns(problem)) {
      for (const sub of subpatternKeys(problem, key)) {
        if (lastDay > (subRecency.get(sub) ?? '')) subRecency.set(sub, lastDay)
      }
      if (lastDay > (recency.get(key) ?? '')) recency.set(key, lastDay)
    }
    if (typeof batch !== 'number' && (retainedFresh.has(problem.id) || skips.get(problem.id) === 'fresh')) reserved.push(problem)
    const firstToday = attempts.findIndex(attempt => attempt.scheduled && attempt.date === today)
    if (firstToday !== -1) {
      plan.done.push(problem)
      if (manual.has(problem.id)) continue
      if (firstPass && (!inScope || problem.suspended)) continue
      if (!attempts.slice(0, firstToday).some(a => a.scheduled && (!firstPass || a.date >= options.passFrom))) pool.doneNew++
      else if (batch === 'replan' || sprint) pool.doneDue++
      else {
        const prior = review(attempts.slice(0, firstToday)).nextReview
        if (prior && prior <= today) pool.doneDue++
      }
      continue
    }
    if (skips.has(problem.id) || problem.suspended) continue
    if (manual.has(problem.id)) {
      manualById.set(problem.id, problem)
      continue
    }
    if (!inScope) continue
    if (firstPass) {
      if (!inCurrentPass(problem, options)) fresh.push(problem)
      continue
    }
    const next = review(attempts).nextReview
    if (next && (sprint || next <= today)) due.push({ problem, date: next })
    else if (!next) fresh.push(problem)
  }
  for (const id of manual) {
    const p = manualById.get(id)
    if (p) plan.manual.push(p)
  }
  // Replanning keeps skips hidden, but only completed problems spend its budget.
  if (batch === undefined && skips.size) {
    const tracks = new Map(problems.map(p => [p.id, p.track]))
    for (const [id, kind] of skips) {
      const pool = pools[tracks.get(id) ?? (id.startsWith('deepml:') ? 'ml' : 'algorithm')]
      if (kind === 'due') pool.skippedDue++
      if (kind === 'fresh') pool.skippedNew++
    }
  }
  const reviewOrder = (a: DueCandidate, b: DueCandidate) => {
    if (options.studyMode === 'maintenance' || options.studyMode === 'first-pass') return byDueDate(a, b)
    if (a.problem.track !== b.problem.track) return a.problem.track === 'algorithm' ? -1 : 1
    if (a.problem.track === 'ml') return byDueDate(a, b)
    const weak = (p: Problem) => {
      const grade = p.attempts.filter(item => item.scheduled).at(-1)?.rating
      return grade === 'again' ? 2 : grade === 'hard' ? 1 : 0
    }
    const target = Number(targetMatch(b.problem, options)) - Number(targetMatch(a.problem, options))
    const weakness = weak(b.problem) - weak(a.problem)
    const popularity = options.hotFirst ? heat(b.problem) - heat(a.problem) : 0
    if (options.studyMode === 'sprint') {
      // Spread a sprint over the pool before returning to recently rehearsed problems.
      const practiced = (p: Problem) => p.attempts.filter(t => t.scheduled && t.date >= options.rotationFrom).at(-1)?.date ?? ''
      const left = practiced(a.problem), right = practiced(b.problem)
      return Number(!!left) - Number(!!right) || target || left.localeCompare(right) || weakness || popularity || byDueDate(a, b)
    }
    return weakness || target || popularity || byDueDate(a, b)
  }
  const reviews: DueCandidate[] = []
  let priorDue = 0, priorNew = 0
  // The picker requests one track. Keep a single count even for a mixed library.
  let remaining = typeof batch === 'number' ? batch : undefined
  for (const pool of Object.values(pools)) {
    const { rules, due, fresh, recency, subRecency, reserved, doneNew, doneDue, skippedNew, skippedDue } = pool
    const maxFresh = remaining === undefined ? Math.max(0, rules.newLimit - doneNew - skippedNew)
      : rules.newLimit ? remaining : 0
    const selected = pool.track === 'algorithm' && options.studyMode !== 'maintenance'
      ? interviewPicks(fresh, maxFresh, options, pool.history, reserved)
      : selectNewProblems(fresh, maxFresh, recency, subRecency, rules.patternLimit, reserved)
    const { reviewSlots, newSlots } = remaining === undefined
      ? { reviewSlots: Math.max(0, rules.reviewLimit - doneDue - skippedDue), newSlots: maxFresh }
      : extraSlots(remaining, rules, due.length, selected.length)
    if (remaining !== undefined) remaining -= reviewSlots + newSlots
    reviews.push(...due.sort(reviewOrder).slice(0, reviewSlots))
    plan.fresh.push(...selected.slice(0, newSlots))
    if (batch === undefined) {
      priorDue += doneDue + skippedDue
      priorNew += doneNew + skippedNew
    }
  }
  plan.due = reviews.sort(reviewOrder).map(entry => entry.problem)
  if (options.mixPolicy === 'random') {
    plan.automaticOrder = [...plan.due, ...plan.fresh]
      .map(({ id }) => ({ id, key: shuffleKey(today, id) }))
      .sort((a, b) => a.key - b.key || a.id.localeCompare(b.id))
      .map(entry => entry.id)
  }
  if (options.mixPolicy === 'new-first') plan.automaticOrder = [...plan.fresh, ...plan.due].map(p => p.id)
  if (options.mixPolicy === 'interleave') {
    // A new batch or an explicit replan starts its own alternating order.
    const ids: string[] = []
    let d = 0, n = 0
    while (d < plan.due.length && n < plan.fresh.length) {
      if (priorDue + d <= priorNew + n) ids.push(plan.due[d++].id)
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
