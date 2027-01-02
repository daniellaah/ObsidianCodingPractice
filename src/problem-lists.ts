import { designSkill, interviewEntry } from './interview'
import type { Problem } from './model'
import type { Translate } from './strings'

export const LISTS = {
  leetcode: 'LeetCode All', core: 'LeetCode Core', hot: 'LeetCode Hot', design: 'LeetCode Design',
  lc75: 'LeetCode 75', hot100: 'LeetCode 100', top150: 'LeetCode 150',
  blind75: 'Blind 75', neetcode150: 'NeetCode 150', neetcode250: 'NeetCode 250',
} as const
export type List = keyof typeof LISTS
export const LIST_KEYS = Object.keys(LISTS) as List[]

const SETS = {
  hot100: 'Hot100', top150: 'TopInterview150', lc75: 'LeetCode75',
  blind75: 'Blind75', neetcode150: 'NeetCode150', neetcode250: 'NeetCode250',
}
const setLabels = new Map(Object.entries(SETS).map(([key, name]) => [name, LISTS[key as keyof typeof SETS]]))
const reservedLabels = new Set<string>(Object.values(LISTS))
export const isBuiltInSet = (name: string) => setLabels.has(name)
export function setLabel(name: string, t: Translate) {
  return setLabels.get(name) ?? (reservedLabels.has(name) ? name + t(' (custom)', '（自定义）') : name)
}

export function inList<P extends Pick<Problem, 'id' | 'problemSets'>>(problem: P, list: List) {
  if (list === 'leetcode') return true
  if (list === 'design') return !!designSkill(problem)
  const entry = interviewEntry(problem)
  if (list === 'hot') return !!entry && entry.companies.length >= 5
  if (list === 'core') return !!entry && (entry.companies.length >= 5 || entry.lists.length > 0)
  if (list === 'hot100' || list === 'lc75' || list === 'top150') return !!entry?.lists.includes(SETS[list])
  return problem.problemSets.includes(SETS[list])
}
