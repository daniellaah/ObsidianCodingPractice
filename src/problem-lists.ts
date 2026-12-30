import { interviewEntry } from './interview'
import type { Problem } from './model'

export const LISTS = {
  all: 'All', algorithm: 'DSA', ml: 'ML Coding', leetcode: 'LeetCode',
  core: 'Interview Core 412', hot: 'Interview Hot 240', catalog: 'LeetCode 600',
  hot100: 'Hot 100', top150: 'Top Interview 150', lc75: 'LeetCode 75',
  blind75: 'Blind 75', neetcode150: 'NeetCode 150', neetcode250: 'NeetCode 250',
  mlCore30: 'ML Core 30', mlCoding60: 'ML Coding 60', llmCoding20: 'LLM Coding 20',
} as const
export type List = keyof typeof LISTS
export const PRACTICE_SCOPES = ['all', 'core', 'hot', 'catalog', 'hot100', 'top150', 'lc75', 'blind75', 'neetcode150', 'neetcode250'] as const
export const ML_SCOPES = ['all', 'mlCore30', 'mlCoding60', 'llmCoding20'] as const
export type PracticeScope = typeof PRACTICE_SCOPES[number]
export type MlScope = typeof ML_SCOPES[number]
const SETS = {
  hot100: 'Hot100', top150: 'TopInterview150', lc75: 'LeetCode75',
  blind75: 'Blind75', neetcode150: 'NeetCode150', neetcode250: 'NeetCode250',
  mlCore30: 'MLCore30', mlCoding60: 'MLCoding60', llmCoding20: 'LLMCoding20',
}
export function inList(problem: Problem, list: List) {
  if (list === 'all') return true
  if (list === 'algorithm' || list === 'ml') return problem.track === list
  const track = ML_SCOPES.some(key => key === list) ? 'ml' : 'algorithm'
  if (problem.track !== track) return false
  if (list === 'leetcode') return problem.source === list
  const entry = interviewEntry(problem)
  if (list === 'catalog') return !!entry
  if (list === 'hot') return !!entry && entry.companies.length >= 5
  if (list === 'core') return !!entry && (entry.companies.length >= 5 || entry.lists.length > 0)
  if (list === 'hot100' || list === 'lc75' || list === 'top150') return !!entry?.lists.includes(SETS[list])
  return problem.problemSets.includes(SETS[list])
}
