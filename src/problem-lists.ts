import { designSkill, inOriginalCatalog, interviewEntry } from './interview'
import type { Problem, Track } from './model'
import type { Translate } from './strings'

export const DSA_LISTS = {
  leetcode: 'LeetCode All', core: 'LeetCode Core', hot: 'LeetCode Hot', design: 'LeetCode Design',
  lc75: 'LeetCode 75', hot100: 'LeetCode 100', top150: 'LeetCode 150',
  blind75: 'Blind 75', neetcode150: 'NeetCode 150', neetcode250: 'NeetCode 250',
} as const
export const DSA_LIST_KEYS = Object.keys(DSA_LISTS) as (keyof typeof DSA_LISTS)[]
export const LISTS = {
  all: 'All', algorithm: 'DSA', ml: 'ML Coding', catalog: DSA_LISTS.leetcode + ' (original 600)',
  ...DSA_LISTS,
  mlCore30: 'ML Core 30', mlCoding60: 'ML Coding 60', llmCoding20: 'LLM Coding 20',
} as const
export type List = keyof typeof LISTS
// Keep saved catalog-only plans limited to the bundled 600 even if users add other LeetCode notes.
export const PRACTICE_SCOPES = ['all', ...DSA_LIST_KEYS, 'catalog'] as const
export const ML_SCOPES = ['all', 'mlCore30', 'mlCoding60', 'llmCoding20'] as const
export type PracticeScope = typeof PRACTICE_SCOPES[number]
export type MlScope = typeof ML_SCOPES[number]

export function scopeLabel(scope: List, t: Translate, track: Track = 'algorithm') {
  if (scope === 'ml' || (scope === 'all' && track === 'ml')) return t('All ML problems', '全部 ML 题目')
  if (scope === 'algorithm' || scope === 'all') return t('All DSA', '全部 DSA')
  if (scope === 'catalog') return t(LISTS.catalog, DSA_LISTS.leetcode + '（原始 600 题）')
  return LISTS[scope]
}

const SETS = {
  hot100: 'Hot100', top150: 'TopInterview150', lc75: 'LeetCode75',
  blind75: 'Blind75', neetcode150: 'NeetCode150', neetcode250: 'NeetCode250',
  mlCore30: 'MLCore30', mlCoding60: 'MLCoding60', llmCoding20: 'LLMCoding20',
}
const setLabels = new Map(Object.entries(SETS).map(([key, name]) => [name, LISTS[key as keyof typeof SETS]]))
const reservedLabels = new Set<string>(Object.values(LISTS))
export const isBuiltInSet = (name: string) => setLabels.has(name)
export function setLabel(name: string, t: Translate) {
  return setLabels.get(name) ?? (reservedLabels.has(name) ? name + t(' (custom)', '（自定义）') : name)
}

export function inList<P extends Pick<Problem, 'id' | 'track' | 'source' | 'problemSets'>>(problem: P, list: List) {
  if (list === 'all') return true
  if (list === 'algorithm' || list === 'ml') return problem.track === list
  const track = ML_SCOPES.some(key => key === list) ? 'ml' : 'algorithm'
  if (problem.track !== track) return false
  if (list === 'leetcode') return problem.source === list
  if (list === 'catalog') return inOriginalCatalog(problem)
  if (list === 'design') return !!designSkill(problem)
  const entry = interviewEntry(problem)
  if (list === 'hot') return !!entry && entry.companies.length >= 5
  if (list === 'core') return !!entry && (entry.companies.length >= 5 || entry.lists.length > 0)
  if (list === 'hot100' || list === 'lc75' || list === 'top150') return !!entry?.lists.includes(SETS[list])
  return problem.problemSets.includes(SETS[list])
}
