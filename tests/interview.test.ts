import { describe, expect, it } from 'vitest'
import { defaultSettings, loadSettings, queueRules } from '../src/config'
import { builtInProblems } from '../src/import-library'
import { heat, inCurrentPass, studyGrouping, studyPattern } from '../src/interview'
import { dailyPlan, orderedPending, parseProblem, type Limits, type Problem, type Rating } from '../src/model'
import { interviewRow, libraryRows, noLibraryFilters } from '../src/library'
import { inList } from '../src/problem-lists'
import { readQueue, replanQueue, startQueue } from '../src/queue'

const day = '2026-12-30'
const first: Limits = { ...queueRules(defaultSettings), studyMode: 'first-pass', practiceScope: 'core', newLimit: 5, pauseMl: true }
function problem(n: number, grade?: Rating, date = '2026-12-01') {
  const note = parseProblem(n + '.md', { title: String(n), problem_id: 'leetcode:' + n,
    practice_log: grade ? [date + ' ' + grade] : [] })
  if (typeof note === 'string') throw Error(note)
  return note
}
const all = builtInProblems.map(p => problem(p.number!))
const numbers = (items: Problem[]) => items.map(p => p.number)
const plan = (items: Problem[], changes: Partial<Limits> = {}) => dailyPlan(items, [], day, { ...first, ...changes })

describe('interview preparation', () => {
  it('matches the audited scopes without modifying the note properties', () => {
    for (const [list,n] of [['leetcode',607],['design',40],['catalog',600],['core',412],['hot',240],['hot100',100],['top150',150],['lc75',75]] as const)
      expect(all.filter(p => inList(p,list))).toHaveLength(n)
    expect(inList(problem(99999), 'catalog')).toBe(false)
    expect(problem(1).problemSets).toEqual([])
  })

  it('finds the same 40 designs by list or pattern, including IDs with no note tags', () => {
    const designs = all.filter(p => inList(p, 'design'))
    const filter = { ...noLibraryFilters(), pattern: 'Design' }
    for (const scope of ['all', 'algorithm', 'leetcode', 'core', 'hot', 'design', 'lc75', 'hot100', 'top150'] as const) {
      const rows = libraryRows(all, scope, filter)
      expect(new Set(numbers(rows))).toEqual(new Set(numbers(designs.filter(p => inList(p, scope)))))
      expect(rows.every(p => p.goals.some(g => g.pattern === 'Design'))).toBe(true)
    }
    const focused = libraryRows(all, 'design', noLibraryFilters())
    expect(focused.every(p => p.patterns.join() === 'Design')).toBe(true)
    expect(new Set(focused.flatMap(p => p.subpatterns)).size).toBe(16)
    expect(numbers(designs.filter(p => !inList(p, 'catalog')))).toEqual([346,432,588,642,1244,1396,1472])
    expect(new Set(numbers(libraryRows(all, 'leetcode', { ...filter, subpattern: '版本化查询' })))).toEqual(new Set([981,1146]))
    expect(inList({ ...problem(146), track: 'ml' }, 'design')).toBe(false)
    expect(inList({ ...problem(99999), patterns: ['Design'] }, 'design')).toBe(false)
  })

  it('keeps a cross-listed problem searchable by its other tags without duplicating Design goals', () => {
    const saved = { ...problem(981), patterns: ['Personal'], subpatterns: ['My skill'],
      goals: [{ pattern: 'Personal', name: 'My skill' }] }
    const rows = libraryRows([saved], 'leetcode', { ...noLibraryFilters(), pattern: 'Personal', subpattern: 'My skill' })
    expect(rows[0].patterns).toEqual(['Personal', 'Design'])
    expect(libraryRows(rows, 'all', noLibraryFilters())[0].goals).toEqual([
      ...saved.goals, { pattern: 'Design', name: '版本化查询' },
    ])
    expect(saved.patterns).toEqual(['Personal'])
    expect(libraryRows([saved], 'core', { ...noLibraryFilters(), pattern: 'Binary Search' })).toHaveLength(1)
    expect(studyPattern(saved)).toBe('Binary Search')
  })

  it('groups the entire Design first pass under one pattern and respects practice history', () => {
    const options = { practiceScope: 'design', newLimit: 50, patternLimit: 1 } as const
    const fresh = plan(all, options).fresh
    expect(fresh).toHaveLength(40)
    expect(fresh.every(p => inList(p, 'design'))).toBe(true)
    expect(new Set(fresh.slice(0,16).map(studyGrouping('design').skill)).size).toBe(16)
    const hottest = plan(all, { ...options, firstPassSkillStrategy: 'heat' }).fresh.map(heat)
    expect(hottest).toEqual([...hottest].sort((a,b) => b - a))
    expect(numbers(plan([problem(1),problem(146,'good'),problem(981)], options).fresh)).toEqual([981])
  })

  it('keeps catalog-only plans distinct from LeetCode All and all DSA', () => {
    const extra = problem(99999)
    const other = { ...extra, id: 'custom:mine', source: 'custom' as const }
    const items = [problem(1), extra, other]
    for (const practiceScope of ['catalog', 'leetcode', 'all'] as const) {
      const config = loadSettings({ ...first, practiceScope })
      expect(config.practiceScope).toBe(practiceScope)
      const picked = plan(items, config).fresh
      expect(picked).toContain(items[0])
      expect(picked.includes(extra)).toBe(practiceScope !== 'catalog')
      expect(picked.includes(other)).toBe(practiceScope === 'all')
    }
  })

  it('fills five distinct first-pass patterns even when hotter problems share a pattern', () => {
    const items = [155, 362, 127, 875, 34, 443, 72].map(n => problem(n))
    const picked = plan(items).fresh
    expect(new Set(picked.map(studyPattern)).size).toBe(5)
    expect(numbers(picked)).toContain(72)
    expect(numbers(picked)).toContain(875)
    expect(plan(items, { newLimit: 7 }).fresh).toHaveLength(7)
    const sprint = plan(items, { studyMode: 'sprint' }).fresh
    expect(sprint.every(p => heat(p) >= 10)).toBe(true)
  })

  it('keeps all five patterns when untagged notes are also eligible', () => {
    const library = [99999, 155, 127, 875, 443, 72].map(n => problem(n))
    library.push(problem(146,'good'))
    const options = { practiceScope: 'leetcode' } as const
    const picked = plan(library, options).fresh
    expect(new Set(picked.map(studyPattern))).toEqual(new Set(['Design','Graph','Binary Search','Two Pointers','Dynamic Programming']))
    expect(plan(library, { ...options, newLimit: 6 }).fresh.at(-1)?.number).toBe(99999)
  })

  it('uses prior ratings across mode switches before company preference and heat', () => {
    const items = [
      problem(981,'good','2026-12-29'), problem(146,'good','2026-12-28'),
      problem(34), problem(362), problem(72),
    ]
    const options = { rotationFrom: day, targetCompany: 'openai' }
    expect(numbers(plan(items, options).fresh)).toEqual([72,362,34])
    expect(numbers(plan(items, { ...options, hotFirst: false }).fresh)).toEqual([72,362,34])
    // A restart makes old questions eligible again, without erasing their pattern history.
    expect(numbers(plan(items, { ...options, passFrom: day, newLimit: 3 }).fresh)).toEqual([72,362,981])
  })

  it('reserves completed and skipped patterns on replan and reuses them only when necessary', () => {
    const items = [problem(155,'good',day), problem(981), problem(362), problem(875), problem(72), problem(136)]
    const queue = { day, folder: 'A', rows: [
      { id: 'leetcode:155', kind: 'fresh' as const },
      { id: 'leetcode:981', kind: 'fresh' as const, skipped: true },
    ] }
    const rows = replanQueue(items,queue,{...first,newLimit:3})
    expect(rows.slice(0,2)).toEqual(queue.rows)
    expect(rows.slice(2).map(row => row.id)).toEqual(['leetcode:72','leetcode:136'])
    expect(replanQueue(items,queue,{...first,newLimit:5})).toHaveLength(6)
  })

  it('rotates primary patterns before repeating and takes the hottest available problem within each in A', () => {
    const picked = plan(all, { newLimit: 600, practiceScope: 'catalog', firstPassSkillStrategy: 'heat' }).fresh
    expect(picked).toHaveLength(600)
    expect(new Set(numbers(picked)).size).toBe(600)
    expect(numbers(picked.slice(0,5))).toEqual([146,3,56,1,200])
    expect(new Set(picked.slice(0,17).map(studyPattern)).size).toBe(17)
    const last = new Map<string,number>()
    for (const p of picked) {
      expect(heat(p)).toBeLessThanOrEqual(last.get(studyPattern(p)) ?? Infinity)
      last.set(studyPattern(p), heat(p))
    }
    expect(last.size).toBe(17)
    expect(new Set(plan(all,{patternLimit: 2}).fresh.map(studyPattern)).size).toBe(2)
    expect(numbers(plan([problem(34),problem(875),problem(981)]).fresh)).toEqual([981,875,34])
    expect(numbers(plan([problem(1),problem(362)],{targetCompany:'openai'}).fresh)).toEqual([362,1])
  })

  it('chooses by frequency, skill recency or frequency band within the same pattern', () => {
    // Binary search: boundaries (15 companies), answer search (13), partitioning (9).
    const items = [problem(34,'good','2026-12-29'),problem(69,'hard','2026-12-15'),
      problem(981),problem(875),problem(4)]
    const pick = (changes: Partial<Limits>) => numbers(plan(items, { rotationFrom: day, ...changes }).fresh)
    expect(pick({})).toEqual([4,875,981])
    expect(pick({ firstPassSkillStrategy: 'heat' })).toEqual([981,875,4])
    expect(pick({ firstPassSkillStrategy: 'heat-band' })).toEqual([875,981,4])
    expect(pick({ firstPassSkillStrategy: 'heat-band', hotFirst: false })).toEqual([4,875,981])
    expect(pick({ studyMode: 'sprint', rotationFrom: '' })).toEqual([981,875,4])
    expect(pick({ studyMode: 'sprint', rotationFrom: '', sprintSkillStrategy: 'least-recent' })).toEqual([4,875,981])
  })

  it('rotates equal-age skills by heat and credits each automatic slot before picking the next', () => {
    const items = [981,34,875,4,74].map(n => problem(n))
    expect(numbers(plan(items).fresh)).toEqual([981,875,4,74,34])
    expect(numbers(plan(items,{ firstPassSkillStrategy: 'heat-band' }).fresh)).toEqual([981,875,34,4,74])
  })

  it('breaks ties between primary patterns independently of the sub-pattern choice', () => {
    const items = [problem(34,'good'),problem(72,'good'),problem(981),problem(4),problem(5)]
    for (const strategy of ['heat','least-recent','heat-band'] as const) {
      const options = { firstPassSkillStrategy: strategy, sprintSkillStrategy: strategy, newLimit: 1 }
      // Binary Search leads DP on heat (15 vs 12), even when B picks its unseen 9-company skill.
      const expected = strategy === 'least-recent' ? 4 : 981
      expect(numbers(plan(items, options).fresh)).toEqual([expected])
      expect(numbers(plan(items, { ...options, studyMode: 'sprint' }).fresh)).toEqual([expected])
    }
  })

  it('keeps company preference and parent rotation ahead of each sub-pattern strategy', () => {
    for (const firstPassSkillStrategy of ['heat','least-recent','heat-band'] as const) {
      const items = [problem(155,'good'),problem(146),problem(362),problem(72)]
      expect(numbers(plan(items,{ targetCompany: 'openai', firstPassSkillStrategy }).fresh)).toEqual([72,362,146])
    }
  })

  it('excludes due, paused and out-of-scope rows, but accepts backfill and honors an explicit pass start', () => {
    const old = problem(1,'again'), paused = { ...problem(2), suspended:true }
    const backfill = problem(3,'hard')
    backfill.attempts[0].scheduled = false
    const items = [old,paused,backfill,problem(99999),problem(4,'easy','2026-12-29')]
    expect(numbers(orderedPending(plan(items)))).toEqual([3])
    const options = { ...first, passFrom: '2026-12-29' }
    expect(numbers(plan(items, options).fresh)).toEqual([3,1])
    expect(inCurrentPass(old,options)).toBe(false)
    const rated = { ...old, attempts: [...old.attempts,...problem(1,'good',day).attempts] }
    expect(inCurrentPass(rated, options)).toBe(true)
    const q = startQueue(items,[],day,'A',options,[],[])
    expect(readQueue([rated,...items.slice(1)],q).plan.done).toEqual([rated])
    expect(replanQueue([rated,...items.slice(1)],q,{...options,newLimit:1})).toEqual([{id:old.id,kind:'fresh'}])
    expect(dailyPlan(items,[],day,first,new Map(),10).due).toHaveLength(0)
  })

  it('isolates ML budgets and prioritizes weak reviews, while sprint can rehearse early', () => {
    const ml = { ...problem(99), id:'deepml:1',track:'ml' as const,source:'deepml' as const }
    const items = [problem(1,'good'),problem(12,'hard'),problem(525,'again'),problem(2,'easy','2026-12-29'),problem(146)]
    expect(plan([ml,...items]).fresh).toEqual([items[4]])
    expect(plan([ml],{pauseMl:false}).fresh).toEqual([ml])
    const weak = plan(items,{studyMode:'consolidate'})
    expect(numbers(weak.due)).toEqual([525,12,1])
    expect(weak.fresh).toEqual([])
    expect(plan(items,{studyMode:'maintenance'}).due).not.toContain(items[3])
    expect(plan(items,{studyMode:'sprint'}).due).toContain(items[3])
  })

  it('filters primary skills and sorts by company count without changing custom tags', () => {
    const items = [problem(34), problem(875), problem(981)]
    const tagged = items.map(interviewRow)
    const filters = { ...noLibraryFilters(), pattern: 'Binary Search' }
    expect(numbers(libraryRows(tagged, 'catalog', filters, {column:'heat', direction:'descending'}))).toEqual([981,875,34])
    expect(items[0].patterns).toEqual([])
    expect(interviewRow(items[0]).goals).toEqual([{pattern:'Binary Search', name:'左右边界'}])
  })

  it('avoids repeating yesterday’s target company reviews ahead of untouched sprint problems', () => {
    const items = [problem(362,'again','2026-12-29'),problem(1,'good')]
    const sprint = {studyMode:'sprint',rotationFrom:'2026-12-28',targetCompany:'openai',reviewLimit:1} as const
    expect(numbers(plan(items,sprint).due)).toEqual([1])
  })

  it('normalizes saved rules and retains round boundaries', () => {
    const config = loadSettings({...first, targetCompany:' Meta ', passFrom: day, rotationFrom: day})
    expect(queueRules(config)).toMatchObject({studyMode:'first-pass',targetCompany:'meta',passFrom:day,rotationFrom:day})
    expect(loadSettings({passFrom:'bad',newLimit:-1})).toMatchObject({passFrom:'',newLimit:2})
  })
})
