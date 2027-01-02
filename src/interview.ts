import labels from '../catalog/skills.json'
import design from '../catalog/design.json'
import base from '../catalog/interview.json'
import original from '../catalog/problems.json'
import type { Limits, Problem } from './model'
import type { List } from './problem-lists'

export const STUDY_MODES = ['maintenance', 'first-pass', 'consolidate', 'sprint'] as const
export type StudyMode = typeof STUDY_MODES[number]
export const SKILL_STRATEGIES = ['heat', 'least-recent', 'heat-band'] as const
export type SkillStrategy = typeof SKILL_STRATEGIES[number]

const skills = new Map(Object.entries(labels))
export const skillName = (name: string) => skills.get(name)?.name ?? name
const interview: typeof base = [...base, ...design.additional].map(row => ({ ...row, skill: skillName(row.skill) }))

// Secondary Design skills extend the library without changing the primary technique in other plans.
const designSkills = new Map([...interview.filter(row => row.pattern === 'Design'), ...design.related.map(row => ({ ...row, skill: skillName(row.skill) }))]
  .map(row => ['leetcode:' + row.number, row.skill]))
export const designSkill = (p: Pick<Problem, 'id'>) => designSkills.get(p.id)

const entries = new Map(interview.map(row => ['leetcode:' + row.number, row]))
export const interviewEntry = (p: Pick<Problem, 'id'>) => entries.get(p.id)
export const companyOptions = [...new Set(interview.flatMap(row => row.companies))].sort()
export const heat = (p: Problem) => interviewEntry(p)?.companies.length ?? 0
export const companiesFor = (p: Problem) =>
  [...new Set([...p.companies, ...(interviewEntry(p)?.companies ?? [])].map(name => name.toLowerCase()))]
export const studyPattern = (p: Problem) => interviewEntry(p)?.pattern ?? p.patterns[0] ?? ''
export const studySkill = (p: Problem) => interviewEntry(p)?.skill ?? p.subpatterns[0] ?? ''

export function studyGrouping(scope: List) {
  if (scope !== 'design') return { pattern: studyPattern, skill: studySkill }
  return {
    pattern: (p: Problem) => designSkill(p) ? 'Design' : studyPattern(p),
    skill: (p: Problem) => designSkill(p) ?? studySkill(p),
  }
}

// Keep the three pinned NeetCode snapshots intact. Store only additional references in the extension.
const extension = interview.flatMap(row => row.slug && row.title && row.difficulty ? [{
  problem_id: 'leetcode:' + row.number, source: 'https://leetcode.com/problems/' + row.slug + '/',
  title: row.title, difficulty: row.difficulty, patterns: [row.pattern], subpatterns: [row.skill],
  problem_sets: row.lists,
}] : [])
export const algorithmCatalog = [...original, ...extension].map(row => {
  const info = entries.get(row.problem_id)!
  return { ...row, problem_sets: [...new Set([...row.problem_sets, ...info.lists])] }
})

export function inCurrentPass(problem: Problem, rules: Limits) {
  return problem.attempts.some(a => a.scheduled && (!rules.passFrom || a.date >= rules.passFrom))
}

export function targetMatch(p: Problem, rules: Limits) {
  return !!rules.targetCompany && companiesFor(p).includes(rules.targetCompany)
}

function band(n: number) { return n >= 10 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0 }

/** First pass rotates primary patterns before ranking questions. Sprint keeps
 * company and heat bands first. Personal company tags never increase heat. */
export function interviewPicks(fresh: Problem[], count: number, rules: Limits, history: Problem[], reserved: Problem[]) {
  if (count <= 0) return []
  const firstPass = rules.studyMode === 'first-pass'
  const strategy = firstPass ? rules.firstPassSkillStrategy : rules.sprintSkillStrategy
  const last = new Map<string, string>(), lastSkill = new Map<string, string>()
  const group = studyGrouping(rules.practiceScope)
  const key = (p: Problem) => JSON.stringify([group.pattern(p), group.skill(p)])
  const credit = (p: Problem, at: string) => {
    const pattern = group.pattern(p), skill = key(p)
    if (at > (last.get(pattern) ?? '')) last.set(pattern, at)
    if (at > (lastSkill.get(skill) ?? '')) lastSkill.set(skill, at)
  }
  for (const p of history) {
    const a = p.attempts.filter(a => a.scheduled).at(-1)
    // The pass start controls eligibility. Switching modes must not reset first-pass rotation.
    if (a && (firstPass || a.date >= rules.rotationFrom))
      credit(p, a.date + (a.time ?? ''))
  }
  const used = new Set(reserved.map(group.pattern).filter(Boolean))
  reserved.forEach(p => credit(p, 'z'))
  const candidates = fresh.map(p => {
    const score = rules.hotFirst ? heat(p) : 0
    return { p, pattern: group.pattern(p), skill: key(p), score,
      target: Number(targetMatch(p, rules)), band: band(score),
      lists: rules.hotFirst ? interviewEntry(p)?.lists.length ?? 0 : 0 }
  })
  type Pick = typeof candidates[number]
  function tieBreak(a: Pick, b: Pick) {
    return b.lists - a.lists || a.p.number - b.p.number || a.p.id.localeCompare(b.p.id)
  }
  // Only compare skill history inside one primary pattern.
  function withinPattern(a: Pick, b: Pick, policy: SkillStrategy) {
    const heatPriority = policy === 'heat' ? b.score - a.score : policy === 'heat-band' ? b.band - a.band : 0
    return b.target - a.target || heatPriority ||
      (lastSkill.get(a.skill) ?? '').localeCompare(lastSkill.get(b.skill) ?? '') ||
      b.score - a.score || tieBreak(a, b)
  }
  function betweenPatterns(a: Pick, b: Pick) {
    const priority = b.target - a.target || b.band - a.band
    // Reserved and newly picked patterns have a later timestamp than any rating.
    const recency = (last.get(a.pattern) ?? '').localeCompare(last.get(b.pattern) ?? '')
    return (firstPass ? recency || priority : priority || recency) || b.score - a.score || tieBreak(a, b)
  }
  const result: Problem[] = []
  while (result.length < count && candidates.length) {
    // Keep the original frequency-first representative for ranking each pattern.
    // A different skill choice must not change which pattern wins a recency tie.
    const heads = new Map<string, { representative: Pick; choice: number }>()
    for (const [i, item] of candidates.entries()) {
      if (rules.patternLimit && used.size >= rules.patternLimit && item.pattern && !used.has(item.pattern)) continue
      const head = heads.get(item.pattern)
      if (!head) {
        heads.set(item.pattern, { representative: item, choice: i })
        continue
      }
      if (withinPattern(item, head.representative, 'heat') < 0) head.representative = item
      if (withinPattern(item, candidates[head.choice], strategy) < 0) head.choice = i
    }
    if (!heads.size) break
    // An untagged note can fill a spare slot, but it cannot cover a new pattern.
    if (firstPass && heads.has('') && [...heads.keys()].some(pattern => pattern && !used.has(pattern)))
      heads.delete('')
    const best = [...heads.values()].sort((a, b) => betweenPatterns(a.representative, b.representative))[0]
    const [item] = candidates.splice(best.choice, 1)
    result.push(item.p)
    if (item.pattern) used.add(item.pattern)
    credit(item.p, 'z' + String(result.length).padStart(6, '0'))
  }
  return result
}
