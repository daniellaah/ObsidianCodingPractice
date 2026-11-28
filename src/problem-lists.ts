import type { Problem } from './model'

export const LISTS = { all: 'All', leetcode: 'LeetCode', blind75: 'Blind 75', neetcode150: 'NeetCode 150', neetcode250: 'NeetCode 250' } as const
export type List = keyof typeof LISTS
export const PRACTICE_SCOPES = ['all', 'blind75', 'neetcode150', 'neetcode250'] as const
export type PracticeScope = typeof PRACTICE_SCOPES[number]
const SETS: Partial<Record<List, string>> = { blind75: 'Blind75', neetcode150: 'NeetCode150', neetcode250: 'NeetCode250' }
export const inList = (problem: Problem, list: List) =>
  list === 'all' || (list === 'leetcode' ? problem.source === 'leetcode' : problem.problemSets.includes(SETS[list]!))
