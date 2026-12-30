import historicalDefaults from './fixtures/practice-defaults.json'
import { describe, expect, it } from 'vitest'
import {
  activity, addDays, calendarWeeks, dailyPlan, daysBetween, linkName, nextInterval,
  formatLogEntry, legacyHistory, orderedPending, parseLog, parseLogEntry, parseProblem, practiceDay, remembered, review, reviewAfter, type Problem,
} from '../src/model'
import { noteText, notePath, parseLink, practicePrompt } from '../src/notes'
import { inList, libraryRows, noLibraryFilters } from '../src/library'
import { planQueue } from '../src/queue'
import { defaultSettings, loadSettings, promptTemplate } from '../src/config'
import { relativeDay } from '../src/strings'

const NOTE = `# Problem

Find it.

## 2020-01-01

# Code

\`\`\`python
# Practice History
## 2029-01-01
- Rating: \`easy\`
\`\`\`

# Practice History

## 2026-11-20

### First Practice

- Attempt ID: \`a\`
- Source: \`current_practice\`
- Rating: \`again\`

### Submitted Code

\`\`\`python
- Rating: \`easy\`
\`\`\`

## 2026-11-10

- Attempt ID: \`b\`
- Source: \`current_practice\`
- Coding rating: \`good\` (self-rated)
- Attempt ID: \`c\`
- Source: \`historical_backfill\`
- Coding rating: \`hard\`

## 2025-06-01

Early notes, no rating.

# Notes

## 2031-01-01
- Rating: \`easy\`
`

/** practice_log entries, one per line. */
const log = (history: string) => history.split('\n').map(line => line.trim()).filter(Boolean)
const attemptsOf = (history: string) => parseLog(log(history))
const problem = (id: string, history = '', extra: Partial<Problem> = {}): Problem => {
  const parsed = parseProblem(`P/${id}.md`, { problem_id: id, title: id, practice_log: log(history) })
  if (typeof parsed === 'string') throw new Error(parsed)
  return { ...parsed, ...extra }
}
const rated = (day: string, rating: string) => `\n${day} ${rating}\n`

describe('reading a note', () => {
  it('reads ratings from practice_log and ignores ratings written in the body', () => {
    expect(parseLogEntry('2026-11-27 10:35 hard')).toEqual({ date: '2026-11-27', time: '10:35', rating: 'hard', scheduled: true })
    expect(parseLogEntry(' 2026-03-01 Good backfill fsrs=0.873214 ')).toEqual({ date: '2026-03-01', rating: 'good', scheduled: false, fsrsRecall: 0.873214 })
    for (const bad of ['2026-02-30 good', '2026-11-27 great', 'good 2026-11-27', '- Rating: good']) expect(parseLogEntry(bad), bad).toBeNull()
    const entry = { date: '2026-11-27', time: '10:35', rating: 'again' as const, scheduled: true, fsrsRecall: 0.5 }
    expect(formatLogEntry(entry)).toBe('2026-11-27 10:35 again fsrs=0.500000')
    expect(parseLogEntry(formatLogEntry(entry))).toEqual(entry)
    expect(parseLog(['2026-11-20 good', 'note to self', 7, '2026-11-10 again']).map(a => a.date)).toEqual(['2026-11-10', '2026-11-20'])
    expect(parseLog('2026-11-20 good')).toHaveLength(1)
  })

  it('reads the ratings of earlier versions only from Practice History, never from code blocks', () => {
    expect(legacyHistory('# Practice History\n## 2026-11-27\n### 10:35\n- Rating: `hard`\n<!-- fsrs-6-v1 recall: 0.812345 -->\n'))
      .toEqual([{ date: '2026-11-27', time: '10:35', rating: 'hard', scheduled: true, fsrsRecall: 0.812345 }])
    expect(legacyHistory(NOTE)).toEqual([
      { date: '2026-11-10', rating: 'good', scheduled: true },
      { date: '2026-11-10', rating: 'hard', scheduled: false },
      { date: '2026-11-20', rating: 'again', scheduled: true },
    ])
  })

  it('reads properties and names the reason a note is not a problem', () => {
    const read = parseProblem('Job-Search/Coding/Problems/LeetCode/LeetCode_0015_3Sum.md', {
      problem_id: 'leetcode:15', title: ' 3Sum ', source: 'https://leetcode.com/problems/3sum/', difficulty: 'Medium',
      problem_sets: ['Blind75'], companies: ['Meta', 7], subpatterns: 'none',
      patterns: ['[[Job-Search/Coding/Patterns/Two Pointers/README.md|Two Pointers]]'],
    })
    expect(read).toMatchObject({ id: 'leetcode:15', number: 15, source: 'leetcode', title: '3Sum', difficulty: 'Medium',
      patterns: ['Two Pointers'], subpatterns: [], companies: ['Meta'], problemSets: ['Blind75'] })
    expect(parseProblem('x.md', undefined)).toBe('no properties')
    expect(parseProblem('x.md', { problem_id: 'two sum', title: 'T' })).toBe('no valid problem_id')
    expect(parseProblem('x.md', { problem_id: 'fastprep:a.b-c', title: '' })).toBe('no title')
    expect(parseProblem('x.md', { problem_id: 'fastprep:a.b-c', title: 'T', source: 'ftp://x', difficulty: 'Extreme' }))
      .toMatchObject({ number: null, url: null, difficulty: 'Unknown' })
    expect(linkName('[[A/B/README.md]]')).toBe('B')
    expect(linkName('Plain')).toBe('Plain')
  })
})

describe('review dates', () => {
  const mature = attemptsOf(['2026-01-01', '2026-01-08', '2026-01-22', '2026-02-19']
    .map(day => rated(day, 'good')).join(''))

  it('protects a 56-day interval during early practice without multiplying unelapsed days', () => {
    expect(review(mature).interval).toBe(56)
    for (const rating of ['good', 'easy'] as const) {
      expect(reviewAfter(mature, '2026-02-20', rating)).toMatchObject({ interval: 56, nextReview: '2026-04-17' })
    }
    // After 21 days, only Easy has earned a longer interval.
    expect(reviewAfter(mature, '2026-03-12', 'good').interval).toBe(56)
    expect(reviewAfter(mature, '2026-03-12', 'easy').interval).toBe(63)
    expect(reviewAfter(mature, '2026-02-20', 'again').interval).toBe(1)
  })

  it('halves the prior interval for Hard, with a three-day floor and one step per day', () => {
    const hard = [...mature, ...attemptsOf('2026-04-16 hard')]
    expect(review(hard)).toMatchObject({ interval: 28, nextReview: '2026-05-14' })
    expect(reviewAfter(hard, '2026-04-16', 'hard').interval).toBe(28)
    expect(reviewAfter(hard, '2026-04-16', 'good').interval).toBe(112)
    expect(reviewAfter(hard, '2026-05-14', 'hard').interval).toBe(14)
    expect(reviewAfter([], '2026-04-16', 'hard').interval).toBe(3)
    expect(reviewAfter(attemptsOf('2026-04-01 good'), '2026-04-08', 'hard').interval).toBe(3)
  })

  it('grows the days actually remembered and caps the interval', () => {
    expect(nextInterval('again', 50, 50)).toBe(1)
    expect(nextInterval('hard', 50, 51)).toBe(25)
    expect(nextInterval('good', 0, 0)).toBe(7)
    expect(nextInterval('good', 10, 10)).toBe(20)
    expect(nextInterval('easy', 2, 3)).toBe(14)
    expect(nextInterval('easy', 10, 10)).toBe(30)
    expect(nextInterval('easy', 100, 100)).toBe(180)
    // Early: the days that passed. Late: the interval plus half the days beyond it, at most twice the interval.
    expect([remembered(3, 7), remembered(7, 7), remembered(11, 7), remembered(60, 1), remembered(5, 0)]).toEqual([3, 7, 9, 2, 5])
    expect([daysBetween('2026-02-27', '2026-03-02'), addDays('2026-12-30', 3)]).toEqual([3, '2027-01-02'])
  })

  it('follows the rated practices in order and ignores backfilled ones', () => {
    expect(review([])).toEqual({ lastPracticed: null, lastRating: null, interval: null, nextReview: null })
    expect(review(legacyHistory(NOTE))).toEqual({ lastPracticed: '2026-11-20', lastRating: 'again', interval: 1, nextReview: '2026-11-21' })
    // good after 7 days → 7; good again 20 days later (late: 7 + 13 // 2 = 13 remembered) → 26 days.
    const twice = attemptsOf(rated('2026-10-01', 'good') + rated('2026-10-21', 'good'))
    expect(review(twice)).toMatchObject({ interval: 26, nextReview: '2026-11-16' })
    expect(review([{ date: '2026-01-01', rating: 'good', scheduled: false }]))
      .toEqual({ lastPracticed: '2026-01-01', lastRating: 'good', interval: null, nextReview: null })
  })

  it('lets the last rating of a day stand, so a correction is not a review after zero days', () => {
    const day = '2026-11-27'
    const before = attemptsOf(rated('2026-09-01', 'good') + rated('2026-09-08', 'good')
      + rated('2026-09-22', 'good') + rated('2026-10-20', 'good'))
    const once = reviewAfter(before, day, 'good')
    expect(once).toMatchObject({ interval: 76, nextReview: '2027-02-11' })
    const first = [...before, { date: day, rating: 'again' as const, scheduled: true }]
    expect(review(first).interval).toBe(1)
    // The buttons preview the same schedule the rating then produces, also when today is already rated.
    expect(reviewAfter(first, day, 'good')).toEqual(once)
    expect(reviewAfter([...first, { date: day, rating: 'good' as const, scheduled: true }], day, 'good')).toEqual(once)
    // A later day still builds on the corrected interval.
    expect(reviewAfter([...first, { date: day, rating: 'good' as const, scheduled: true }], '2027-02-11', 'good').interval).toBe(152)
  })

  it('words a date as its distance from today', () => {
    const zh = (_en: string, text: string) => text
    expect(['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-30', '2026-11-23'].map(date => relativeDay(date, '2026-11-27', zh)))
      .toEqual(['昨天', '今天', '明天', '3 天后', '4 天前'])
  })

  it('uses the local calendar date at midnight, early morning and year boundaries', () => {
    expect(practiceDay(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31')
    expect(practiceDay(new Date(2027, 0, 1, 0))).toBe('2027-01-01')
    expect(practiceDay(new Date(2027, 0, 1, 2, 15))).toBe('2027-01-01')
  })
})

describe('a new note', () => {
  it('accepts only public LeetCode and FastPrep problem links', () => {
    expect(parseLink(' https://leetcode.cn/problems/two-sum/description/?x=1 ')).toEqual({ source: 'leetcode', slug: 'two-sum', url: 'https://leetcode.com/problems/two-sum/' })
    expect(parseLink('https://www.fastprep.io/problems/1.tiktok-a-b')).toEqual({ source: 'fastprep', slug: '1.tiktok-a-b', url: 'https://www.fastprep.io/problems/1.tiktok-a-b' })
    for (const bad of ['two-sum', 'https://leetcode.com/contest/1', 'https://user@leetcode.com/problems/two-sum/', 'https://example.com/problems/two-sum/', 'ftp://leetcode.com/problems/two-sum/'])
      expect(() => parseLink(bad), bad).toThrow()
  })

  it('is named by source, number and title and starts with the agreed properties and sections', () => {
    const fresh = { id: 'leetcode:1', source: 'leetcode' as const, number: 1, title: 'Two Sum', url: 'https://leetcode.com/problems/two-sum/', difficulty: 'Easy' as const, companies: ['Amazon'] }
    expect(notePath('F', fresh)).toBe('F/LeetCode/LeetCode_0001_Two_Sum.md')
    expect(notePath('F', { id: 'fastprep:a-b', source: 'fastprep', number: null, title: 'Example: split & merge 二分' })).toBe('F/FastPrep/FastPrep_Example_split_merge_二分.md')
    expect(notePath('F', { id: 'fastprep:a-b', source: 'fastprep', number: null, title: '***' })).toBe('F/FastPrep/FastPrep_a-b.md')
    const text = noteText(fresh)
    expect(text).toBe('---\nproblem_id: "leetcode:1"\ntitle: "Two Sum"\nsource: "https://leetcode.com/problems/two-sum/"\ndifficulty: "Easy"\ntrack: "algorithm"\n'
      + 'companies: ["Amazon"]\npractice_log: []\n---\n\n# Code\n\n# History\n')
    expect(legacyHistory(text)).toEqual([])
  })
})

describe('practice prompt templates', () => {
  const locales = {
    en: {
      t: (en: string, _zh: string) => en,
      template: 'Practice {{title}} with me.\nNote: {{path}}',
      filled: 'Practice 15. 3Sum with me.\nNote: Coding/3Sum.md',
    },
    zh: {
      t: (_en: string, zh: string) => zh,
      template: '请和我一起练习 {{title}}.\n笔记: {{path}}',
      filled: '请和我一起练习 15. 3Sum.\n笔记: Coding/3Sum.md',
    },
  }
  const sample = problem('leetcode:15', '', { title: '3Sum', path: 'Coding/3Sum.md' })
  it.each(['en', 'zh'] as const)('copies exactly the filled %s default', language => {
    const { t, template, filled } = locales[language]
    expect(promptTemplate(defaultSettings, t)).toBe(template)
    expect(practicePrompt(sample, '2026-11-27', template)).toBe(filled)
  })

  it.each(['en', 'zh'] as const)('loads saved %s templates with the opposite interface language', savedLanguage => {
    const language = savedLanguage === 'en' ? 'zh' : 'en'
    const ui = locales[language], saved = locales[savedLanguage]
    const copy = (settings: typeof defaultSettings) =>
      practicePrompt(sample, '2026-11-27', promptTemplate(settings, ui.t))

    for (const text of [...historicalDefaults[savedLanguage], saved.template]) {
      const override = loadSettings({ language, practiceOverride: text, practice: 'Ignored legacy template' })
      expect(override.practiceOverride).toBe(saved.template)
      expect(copy(override)).toBe(saved.filled)

      const legacy = loadSettings({ language, practice: text })
      expect(legacy.practiceOverride).toBe('')
      expect(copy(legacy)).toBe(ui.filled)

      const edited = text + ' '
      expect(loadSettings({ practiceOverride: edited, practice: text }).practiceOverride).toBe(edited)
      expect(loadSettings({ practice: edited }).practiceOverride).toBe(edited)
    }
    const restored = loadSettings({ language, practiceOverride: '', practice: 'Ignored legacy template' })
    expect(restored.practiceOverride).toBe('')
    expect(copy(restored)).toBe(ui.filled)
  })
})

describe('activity', () => {
  it('counts rated attempts per day, and a streak that reached yesterday still stands', () => {
    const today = '2026-11-27'
    const problems = [
      problem('leetcode:1', rated('2026-11-26', 'good') + rated('2026-11-25', 'good') + rated('2025-01-01', 'good')),
      problem('leetcode:2', rated('2026-11-26', 'again') + rated('2026-11-20', 'good') + rated('2026-11-19', 'good') + rated('2026-11-18', 'good')),
    ]
    // The attempt of January 2025 is older than a year.
    expect(activity(problems, today)).toEqual({ perDay: { '2026-11-18': 1, '2026-11-19': 1, '2026-11-20': 1, '2026-11-25': 1, '2026-11-26': 2 },
      streak: 2, longest: 3, days: 5, practices: 6, best: '2026-11-26' })
    expect(activity([], today)).toMatchObject({ streak: 0, longest: 0, days: 0, practices: 0, best: '' })
    const weeks = calendarWeeks(today)  // a Friday
    expect([weeks.length, weeks[0][0], weeks[51]]).toEqual([52, '2025-12-01', ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']])
  })
})

describe('daily practice', () => {
  const day = '2026-11-27', options = { ...defaultSettings, reviewLimit: 1, newLimit: 2 }
  const make = (id: string, group: string[], history = '', suspended = false) => problem('custom:' + id, history, {
    patterns: group, suspended,
  })
  const due = make('due', ['A'], rated('2026-11-01', 'again'))
  const old = make('old', ['B'], rated('2026-10-01', 'good'))
  const a = make('a', ['A']), b = make('b', ['B']), c = make('c', ['C', 'B']), d = make('d', [])
  const all = [due, old, a, b, c, d, make('paused', ['C'], '', true)]
  it('rotates through the least recently practiced groups, deduplicates and fills from ungrouped notes', () => {
    expect(dailyPlan(all, [], day, options)).toMatchObject({ due: [old], fresh: [c, a], manual: [], done: [] })
    expect(dailyPlan(all, [], day, { ...options, newLimit: 5 }).fresh).toEqual([c, a, b, d])
  })
  it('selects by due date before applying the limit, regardless of pattern or rating', () => {
    const oldest = make('first', [], rated('2026-11-01', 'easy'))
    const overdue = make('second', [], rated('2026-11-03', 'hard'))
    const weakest = make('third', [], rated('2026-11-19', 'again'))
    const tomorrow = make('later', [], rated('2026-11-26', 'hard'))
    const pool = [tomorrow, weakest, overdue, oldest]
    expect(dailyPlan(pool, [], day, options).due).toEqual([overdue])
    expect(dailyPlan(pool, [], day, { ...options, reviewLimit: 5 }).due).toEqual([overdue, oldest, weakest])
  })
  it('alternates within independent budgets and resumes from completed ratings on reload', () => {
    const x = make('x', [], rated('2026-09-01', 'good')), rules = { ...options, reviewLimit: 3 }
    const pool = [x, old, due, a, b]
    expect(orderedPending(dailyPlan(pool, [], day, rules))).toEqual([x, old, due, b, a])
    expect(orderedPending(dailyPlan(pool, [], day, { ...rules, mixPolicy: 'new-first' }))).toEqual([b, a, x, old, due])
    const mixed = { ...rules, mixPolicy: 'interleave' as const }
    expect(orderedPending(dailyPlan(pool, [], day, mixed))).toEqual([x, b, old, a, due])
    const finish = (p: Problem) => ({ ...p, attempts: [...p.attempts, { date: day, scheduled: true, rating: 'hard' as const }] })
    const graded = [finish(x), finish(old), due, a, b, finish(c)]
    expect(orderedPending(dailyPlan(graded, [{ id: c.id, on: day }], day, mixed))).toEqual([a, b, due])
    expect(orderedPending(dailyPlan(pool, [], day, { ...mixed, newLimit: 0 }))).toEqual([x, old, due])
    expect(orderedPending(dailyPlan(pool, [], day, { ...mixed, reviewLimit: 0 }))).toEqual([b, a])
  })
  it('changes only presentation across all four orders and keeps random ranks stable on reload', () => {
    const pool = [...all, make('third', ['A'], rated('2026-10-08', 'good'))]
    const rules = { ...options, reviewLimit: 3, newLimit: 4 }
    const base = dailyPlan(pool, [], day, rules)
    for (const mixPolicy of ['reviews-first', 'new-first', 'interleave', 'random'] as const) {
      const plan = dailyPlan(pool, [], day, { ...rules, mixPolicy })
      expect(plan.due).toEqual(base.due)
      expect(plan.fresh).toEqual(base.fresh)
      expect(new Set(orderedPending(plan))).toEqual(new Set(orderedPending(base)))
    }
    const random = { ...rules, mixPolicy: 'random' as const }
    const shuffled = orderedPending(dailyPlan(pool, [], day, random))
    expect(shuffled).not.toEqual(orderedPending(base))
    expect(orderedPending(dailyPlan(structuredClone(pool), [], day, random))).toEqual(shuffled)
    expect(orderedPending(dailyPlan(pool, [], addDays(day, 1), random))).not.toEqual(shuffled)
    expect(orderedPending(dailyPlan(pool, [], day, random, new Map([[old.id, 'due']]))))
      .toEqual(shuffled.filter(p => p !== old))
  })
  it('keeps extra reviews out of the queue once the daily review budget is used', () => {
    const late = make('late', [], rated('2026-11-20', 'again'))
    const rested = make('rested', [], rated('2026-11-26', 'easy'))
    const reviewed = make('reviewed', [], rated('2026-11-03', 'again') + rated(day, 'good'))
    const paused = make('paused-due', [], rated('2026-11-01', 'again'), true)
    const library = [...all, late, rested, reviewed, paused]
    const plan = dailyPlan(library, [], day, options)
    expect(plan).toMatchObject({ due: [], done: [reviewed] })
  })

  it('adds manual extras once, honors zero budgets, expires yesterday and skips suspended problems', () => {
    const added = [{ id: a.id, on: day }, { id: old.id, on: day }, { id: b.id, on: '2026-11-26' }, { id: 'custom:paused', on: day }]
    expect(dailyPlan(all, added, day, { ...options, reviewLimit: 0, newLimit: 0 })).toEqual({ manual: [a, old], fresh: [], due: [], done: [] })
  })
  it('keeps distinct daily budgets across restarts and includes only rated completions', () => {
    const finishedDue = make('finished', [], rated('2026-11-02', 'again') + rated(day, 'good') + rated(day, 'easy'))
    const started = make('started', [], rated(day, 'hard'))
    const heading = make('heading', ['D'], '## ' + day)
    expect(dailyPlan([...all, finishedDue, started, heading], [], day, options)).toMatchObject({
      due: [], fresh: [c], done: [finishedDue, started],
    })
    expect(dailyPlan([...all, finishedDue], [{ id: finishedDue.id, on: day }], day, options).due).toEqual([old])
  })
})

describe('scoped daily practice', () => {
  const day = '2026-11-27'
  const rules = { ...defaultSettings, practiceScope: 'blind75' as const, reviewLimit: 3, newLimit: 1 }
  const note = (id: string, pattern: string, date = '', sets = ['Blind75'], sub = '') =>
    problem('custom:' + id, date && rated(date, 'again'), { patterns: pattern ? [pattern] : [], problemSets: sets,
      goals: sub ? [{ pattern, name: sub }] : [] })
  const oldest = note('oldest', 'Pointers', '2026-09-01')
  const repeat = note('repeat', 'Pointers', '2026-09-02')
  const binary = note('binary', 'Binary', '2026-10-01')
  const tree = note('tree', 'Trees', '2026-10-02')
  const newTree = note('new-tree', 'Trees'), graph = note('graph', 'Graphs')
  const outside = note('outside', 'Graphs', '2026-08-01', ['NeetCode250'])
  const shared = note('shared', 'Lists', '', ['Blind75', 'NeetCode150'])
  const pool = [outside, oldest, repeat, binary, tree, newTree, graph]
  const finish = (p: Problem) => ({ ...p, attempts: [...p.attempts, ...attemptsOf(rated(day, 'good'))] })

  it('applies the chosen list to both automatic pools', () => {
    const library = [...pool, shared]
    const plan = (practiceScope: typeof defaultSettings.practiceScope) =>
      dailyPlan(library, [], day, { ...rules, practiceScope })
    expect(plan('blind75').due).not.toContain(outside)
    expect(plan('all').due[0]).toBe(outside)
    expect(plan('neetcode150')).toMatchObject({ due: [], fresh: [shared] })
    expect(plan('neetcode250')).toMatchObject({ due: [outside], fresh: [] })
    expect(dailyPlan(pool, [], day, { ...rules, practiceScope: 'neetcode150' })).toMatchObject({ due: [], fresh: [] })
  })

  it('allows consecutive reviews of one pattern and applies new-first after selection', () => {
    const plan = dailyPlan(pool, [], day, { ...rules, mixPolicy: 'new-first' })
    expect(orderedPending(plan)).toEqual([graph, oldest, repeat, binary])
    for (const completed of [oldest, binary, graph]) {
      const graded = pool.map(p => p === completed ? finish(p) : p)
      expect(orderedPending(dailyPlan(graded, [], day, { ...rules, mixPolicy: 'new-first' })))
        .toEqual(orderedPending(plan).filter(p => p !== completed))
    }
    expect(dailyPlan(pool, [], day, { ...rules, reviewLimit: 0, newLimit: 0 })).toMatchObject({ due: [], fresh: [] })
  })

  it('keeps daily limits across scopes and expires the manual queue', () => {
    const added = [{ id: outside.id, on: day }]
    const result = dailyPlan([...pool, shared], added, day, rules)
    expect(result).toMatchObject({ manual: [outside], fresh: [shared] })
    expect(dailyPlan([...pool.map(p => p === outside ? finish(p) : p), shared], added, day, rules))
      .toMatchObject({ done: [finish(outside)], manual: [], due: [oldest, repeat, binary], fresh: [shared] })
    const across = dailyPlan([...pool, finish(shared)], [], day, { ...rules, practiceScope: 'neetcode250' })
    expect(across.done).toEqual([finish(shared)])
    expect(dailyPlan([...pool, finish(note('outside-new', 'Lists', '', []))], [], day, rules).fresh).toEqual([])
    expect(dailyPlan(pool, added, '2026-11-28', rules).manual).toEqual([])
  })

  it('counts a review towards pattern recency only after it is rated', () => {
    const freshPointer = note('new-pointer', 'Pointers')
    const library = [oldest, tree, freshPointer, newTree]
    expect(dailyPlan(library, [], day, rules)).toMatchObject({ due: [oldest, tree], fresh: [freshPointer] })
    expect(dailyPlan(library, [{ id: oldest.id, on: day }], day, rules).fresh).toEqual([freshPointer])
    expect(dailyPlan([finish(oldest), tree, freshPointer, newTree], [], day, rules).fresh).toEqual([newTree])
  })

  it('excludes a skipped pattern from coverage, keeps its slot empty and restores it on undo', () => {
    const added = [{ id: graph.id, on: day }]
    const plan = planQueue([...pool, shared], added, day, rules, [
      { id: graph.id, on: day, kind: 'manual' }, { id: tree.id, on: day, kind: 'due' },
    ])
    expect(plan.plan).toMatchObject({ due: [oldest, repeat], fresh: [shared], manual: [] })
    expect(planQueue([...pool, shared], added, day, rules, []).plan)
      .toMatchObject({ due: [oldest, repeat, binary], fresh: [shared], manual: [graph] })
    const skippedOldest = planQueue(pool, [], day, rules, [{ id: oldest.id, on: day, kind: 'due' }])
    expect(skippedOldest.plan.due).toHaveLength(2)
    expect(skippedOldest.plan.due).not.toContain(oldest)
  })

  it('ignores sub-patterns for reviews, deduplicates new problems and fills from ungrouped notes', () => {
    const first = note('first', 'A', '2026-09-01', ['Blind75'], 'one')
    const same = note('same', 'A', '2026-09-02', ['Blind75'], 'one')
    const other = note('other', 'A', '2026-10-01', ['Blind75'], 'two')
    const multi = { ...graph, patterns: ['G', 'H'] }
    const plain = note('plain', '')
    const plan = dailyPlan([same, other, first, plain, multi], [], day, { ...rules, newLimit: 4 })
    expect(plan).toMatchObject({ due: [first, same, other], fresh: [multi, plain] })
  })

  it('shares 20 slots across the three oldest available parents, redistributing within those parents', () => {
    const group = (parent: string, count: number) => Array.from({ length: count }, (_, i) => note(parent + i, parent))
    const fresh = [...group('Recent', 10), ...group('A', 10), ...group('B', 10), ...group('C', 10)]
    const history = note('history', 'Recent', '2026-11-25', [])
    const picks = (pool: Problem[]) => dailyPlan([...pool, history], [], day, { ...rules, patternLimit: 3, newLimit: 20 }).fresh
    expect(picks(fresh).map(p => p.patterns[0])).toEqual([...Array<string>(6).fill('A B C'), 'A B'].join(' ').split(' '))
    const short = picks(fresh.filter(p => p.patterns[0] !== 'A' || p.id === 'custom:A0'))
    expect(short).toHaveLength(20)
    expect(short.filter(p => p.patterns[0] === 'Recent')).toHaveLength(0)
  })

  it('rotates sub-patterns within their own parent using history across lists and deduplicates shared labels', () => {
    const tree = (id: string, sub: string) => note(id, 'Tree', '', ['Blind75'], sub)
    const bfs = tree('bfs', 'BFS'), dfs = tree('dfs', 'DFS'), second = tree('dfs2', 'DFS')
    const multi = { ...tree('multi', 'DFS'), goals: [...dfs.goals, ...bfs.goals] }
    const outside = [note('graph-dfs', 'Graph', '2026-11-25', [], 'DFS'), note('tree-bfs', 'Tree', '2026-10-01', [], 'BFS')]
    const picks = (pool: Problem[]) => dailyPlan([...pool, ...outside], [], day, { ...rules, patternLimit: 1, newLimit: 5 }).fresh
    expect(picks([bfs, dfs, second])).toEqual([dfs, bfs, second])
    expect(picks([multi, bfs, second])).toEqual([multi, second, bfs])
    expect(picks([tree('no-sub', '')])).toHaveLength(1)
  })

  it('honors a hard cap across multi-parent picks, completed fresh problems and restorable skips', () => {
    const shared = { ...graph, patterns: ['Graph', 'Tree'] }
    const tree = note('one-tree', 'Tree'), other = note('other-tree', 'Tree')
    const pool = [shared, tree, other, note('heap', 'Heap')]
    const limited = { ...rules, patternLimit: 1, newLimit: 5 }
    expect(dailyPlan(pool, [], day, limited).fresh).toEqual([tree, other])
    expect(dailyPlan([finish(tree), ...pool.filter(p => p !== tree)], [], day, limited, new Map(), 'replan', new Set([tree.id])).fresh).toEqual([other])
    expect(dailyPlan(pool, [], day, limited, new Map([[tree.id, 'fresh']]), 'replan').fresh).toEqual([other])
    expect(dailyPlan([shared], [], day, { ...limited, patternLimit: 2 }).fresh).toEqual([shared])
  })

  it('selects the oldest feasible companion and credits all scoped labels of a shared problem', () => {
    const a = note('a', 'A'), b = note('b', 'B'), c = note('c', 'C')
    const ab = { ...note('ab', 'A'), patterns: ['A', 'B'] }, ac = { ...note('ac', 'A'), patterns: ['A', 'C'] }
    const limits = { ...rules, newLimit: 2, patternLimit: 2 }
    expect(dailyPlan([ab, ac, c, note('old-b', 'B', '2026-10-01')], [], day, limits).fresh).toEqual([ac, c])
    const bx = { ...b, goals: [{ pattern: 'B', name: 'X' }] }
    const by = note('by', 'B', '', ['Blind75'], 'Y')
    const shared = { ...ab, goals: [{ pattern: 'A', name: 'X' }, ...bx.goals] }
    expect(dailyPlan([shared, bx, by], [], day, limits).fresh).toEqual([shared, by])
    expect(dailyPlan([finish(a), finish(b), ab], [], day, { ...limits, newLimit: 3, patternLimit: 1 }, new Map(), 'replan', new Set([a.id, b.id])).fresh).toEqual([])
  })

  it('keeps room for the oldest feasible groups when a parent has multiple possible companions', () => {
    const shared = (id: string, patterns: string[]) => ({ ...note(id, patterns[0]), patterns })
    const ac = shared('ac', ['A', 'C']), ad = shared('ad', ['A', 'D'])
    const bd = [1, 2, 3].map(i => shared('bd' + i, ['B', 'D']))
    const history = ['A', 'B', 'C', 'D'].map((key, i) => note('h' + key, key, '2026-11-0' + (i + 1)))
    const picks = dailyPlan([ac, ad, ...bd, ...history], [], day, { ...rules, newLimit: 4, patternLimit: 3 }).fresh
    expect(picks).toEqual([ad, ...bd])
  })

  it('keeps a feasible capped plan with many independent companion choices', () => {
    const pool: Problem[] = []
    for (let i = 0; i < 30; i++) {
      for (const side of ['left', 'right']) {
        const companion = side + i
        pool.push({ ...note('p' + companion, 'A' + i), patterns: ['A' + i, companion] })
        pool.push(note('h' + companion, companion, '2026-11-01'))
      }
    }
    const picks = dailyPlan(pool, [], day, { ...rules, newLimit: 30, patternLimit: 59 }).fresh
    expect(picks.length).toBeGreaterThanOrEqual(29)
    expect(new Set(picks.flatMap(p => p.patterns)).size).toBeLessThanOrEqual(59)
  })

  it('ignores an infeasible note when prioritizing companion parents', () => {
    const pool: Problem[] = []
    for (let i = 0; i < 8; i++) for (const side of ['L', 'R']) {
      const companion = side + i
      pool.push({ ...note('p' + companion, 'A' + i), patterns: ['A' + i, companion] })
      pool.push(note('h' + companion, companion, side === 'R' ? '2026-11-01' : '2026-11-02'))
    }
    const picks = (notes: Problem[]) => dailyPlan(notes, [], day, { ...rules, newLimit: 20, patternLimit: 16 }).fresh
    const impossible = { ...note('impossible', ''), patterns: Array.from({ length: 17 }, (_, i) => 'X' + i) }
    expect(picks([...pool, impossible])).toEqual(picks(pool))
  })

  it('balances the full day on replan even when the pattern limit is unlimited', () => {
    const completed = [1, 2, 3].map(i => finish(note('done' + i, 'A')))
    const more = ['A', 'B'].flatMap(key => [1, 2, 3].map(i => note(key + i, key)))
    const picks = dailyPlan([...completed, ...more], [], day, { ...rules, newLimit: 6 }, new Map(), 'replan', new Set(completed.map(p => p.id))).fresh
    expect(picks.map(p => p.patterns[0])).toEqual(['B', 'B', 'B'])
  })

  it('uses the latest rated practice across the library, including outside the selected list', () => {
    const next = '2026-11-28'
    const recent = { ...note('recent-graph', 'Graphs', '2026-11-26'), suspended: true }
    const oldHistory = note('old-tree', 'Trees', '2026-07-01')
    const outsideTree = note('outside-tree', 'Trees', day, ['NeetCode250'])
    const never = note('never', 'Stacks'), nextGraph = note('next-graph', 'Graphs')
    const result = dailyPlan([nextGraph, newTree, never, oldHistory, recent, outsideTree], [], next, { ...rules, reviewLimit: 0, newLimit: 3 })
    expect(result.fresh).toEqual([never, nextGraph, newTree])
  })
})

it('keeps the chosen queue order across review, new and manual rows while the daily plan changes', () => {
  const due = problem('custom:due'), fresh = problem('custom:new'), done = problem('custom:done'), manual = problem('custom:manual')
  const plan = { due: [due], fresh: [fresh], manual: [manual], done: [done] }
  expect(orderedPending(plan)).toEqual([due, fresh, manual])
  expect(orderedPending(plan, [done.id, fresh.id, fresh.id, 'missing', due.id])).toEqual([fresh, due, manual])
  expect(plan.due).toEqual([due])
})

describe('the library', () => {
  const sets = (id: string, title: string, extra: Partial<Problem> = {}, history = '') => problem(id, history, { title, ...extra })
  const a = sets('leetcode:15', '3Sum', { number: 15, difficulty: 'Medium', patterns: ['Two Pointers'], companies: ['Meta'],
    goals: [{ pattern: 'Two Pointers', name: 'Opposing scans' }], problemSets: ['Blind75', 'NeetCode150'] }, rated('2026-11-01', 'again'))
  const b = sets('fastprep:x', 'Alpha', { source: 'fastprep', companies: ['Meta'] })
  const c = sets('leetcode:2', 'Add Two Numbers', { number: 2, problemSets: ['NeetCode250'] }, rated('2026-10-01', 'good'))
  const d = sets('fastprep:y', 'Beta', { source: 'fastprep', companies: ['Uber'] })
  const all = [a, b, c, d]
  const ids = (list: Parameters<typeof libraryRows>[1], filters: object = {}) => libraryRows(all, list, { ...noLibraryFilters(), ...filters }).map(item => item.id)

  it.each([
    ['Two Sum', true],
    ['sum two', true],
    ['two sum xyz', false],
    ['  mEt\t\nSuM  ', true],
    ['#1', true],
    ['wo', true],
    [' \t ', true],
  ] as const)('searches for every word in %j across the same problem', (search, matches) => {
    const twoSum = sets('leetcode:1', 'Two Sum', { number: 1, companies: ['Meta'] })
    expect(libraryRows([twoSum], 'all', { ...noLibraryFilters(), search })).toEqual(matches ? [twoSum] : [])
  })

  it('lists the problems never practiced first, then the ones practiced longest ago', () => {
    expect(ids('all')).toEqual(['fastprep:x', 'fastprep:y', 'leetcode:2', 'leetcode:15'])
    expect(ids('leetcode')).toEqual(['leetcode:2', 'leetcode:15'])
    expect([ids('blind75'), ids('neetcode150'), ids('neetcode250')]).toEqual([['leetcode:15'], ['leetcode:15'], ['leetcode:2']])
    expect(inList(b, 'leetcode')).toBe(false)
  })

  it('searches number, title, source and company and filters by every field', () => {
    expect(ids('all', { search: '15' })).toEqual(['leetcode:15'])
    expect(ids('all', { search: 'fastprep' })).toEqual(['fastprep:x', 'fastprep:y'])
    expect(ids('all', { search: 'meta' })).toEqual(['fastprep:x', 'leetcode:2', 'leetcode:15'])
    expect(ids('all', { difficulty: 'Medium' })).toEqual(['leetcode:15'])
    expect(ids('all', { pattern: 'Two Pointers', subpattern: 'Opposing scans' })).toEqual(['leetcode:15'])
    expect(ids('all', { pattern: 'Two Pointers', subpattern: 'Other' })).toEqual([])
    expect(ids('all', { company: 'Meta' })).toEqual(['fastprep:x', 'leetcode:2', 'leetcode:15'])
  })
})
