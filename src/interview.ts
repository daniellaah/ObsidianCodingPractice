import interview from '../catalog/interview.json'
import original from '../catalog/problems.json'
import type { Limits, Problem } from './model'

export const STUDY_MODES = ['maintenance', 'first-pass', 'consolidate', 'sprint'] as const
export type StudyMode = typeof STUDY_MODES[number]

const entries = new Map(interview.map(row => ['leetcode:' + row.number, row]))
export const interviewEntry = (p: Pick<Problem, 'id'>) => entries.get(p.id)
export const companyOptions = [...new Set(interview.flatMap(row => row.companies))].sort()
export const heat = (p: Problem) => interviewEntry(p)?.companies.length ?? 0
export const companiesFor = (p: Problem) =>
  [...new Set([...p.companies, ...(interviewEntry(p)?.companies ?? [])].map(name => name.toLowerCase()))]
export const studyPattern = (p: Problem) => interviewEntry(p)?.pattern ?? p.patterns[0] ?? ''
export const studySkill = (p: Problem) => interviewEntry(p)?.skill ?? p.subpatterns[0] ?? ''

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

/** One round uses one primary technique per problem. A company's pool has priority,
 * then rotate parents within a heat band. Never award heat for personal tags. */
export function interviewPicks(fresh: Problem[], count: number, rules: Limits, history: Problem[], reserved: Problem[]) {
  if (count <= 0) return []
  const last = new Map<string, string>(), lastSkill = new Map<string, string>()
  const key = (p: Problem) => JSON.stringify([studyPattern(p), studySkill(p)])
  const credit = (p: Problem, at: string) => {
    const pattern = studyPattern(p), skill = key(p)
    if (at > (last.get(pattern) ?? '')) last.set(pattern, at)
    if (at > (lastSkill.get(skill) ?? '')) lastSkill.set(skill, at)
  }
  for (const p of history) {
    const a = p.attempts.filter(a => a.scheduled).at(-1)
    if (a && a.date >= rules.rotationFrom)
      credit(p, a.date + (a.time ?? ''))
  }
  const used = new Set(reserved.map(studyPattern).filter(Boolean))
  reserved.forEach(p => credit(p, 'z'))
  const candidates = fresh.map(p => {
    const score = rules.hotFirst ? heat(p) : 0
    return { p, pattern: studyPattern(p), skill: key(p), score,
      priority: Number(targetMatch(p, rules)) * 4 + band(score),
      lists: rules.hotFirst ? interviewEntry(p)?.lists.length ?? 0 : 0 }
  })
  type Pick = typeof candidates[number]
  function compare(a: Pick, b: Pick) {
    return b.priority - a.priority ||
      (last.get(a.pattern) ?? '').localeCompare(last.get(b.pattern) ?? '') ||
      b.score - a.score ||
      (rules.rotateSkills && a.pattern === b.pattern
        ? (lastSkill.get(a.skill) ?? '').localeCompare(lastSkill.get(b.skill) ?? '') : 0) ||
      b.lists - a.lists || (a.p.number ?? Infinity) - (b.p.number ?? Infinity) || a.p.id.localeCompare(b.p.id)
  }
  const result: Problem[] = []
  while (result.length < count && candidates.length) {
    const heads = new Map<string, number>()
    for (const [i, item] of candidates.entries()) {
      if (rules.patternLimit && used.size >= rules.patternLimit && item.pattern && !used.has(item.pattern)) continue
      const head = heads.get(item.pattern)
      if (head === undefined || compare(item, candidates[head]) < 0) heads.set(item.pattern, i)
    }
    if (!heads.size) break
    const best = [...heads.values()].sort((a, b) => compare(candidates[a], candidates[b]))[0]
    const [item] = candidates.splice(best, 1)
    result.push(item.p)
    if (item.pattern) used.add(item.pattern)
    credit(item.p, 'z' + String(result.length).padStart(6, '0'))
  }
  return result
}
