import { companiesFor, designSkill, heat, interviewEntry, studyGrouping } from './interview'
import { DIFFICULTIES, displayTitle, lastPracticed, libraryOrder, type Problem } from './model'

import { inList, type List } from './problem-lists'
export { inList, LISTS, type List } from './problem-lists'

/** Interview scopes use the same primary technique as the scheduler. Keep custom tags in all other views. */
export function interviewRow(problem: Problem) {
  const entry = interviewEntry(problem)
  if (!entry) return problem
  const { pattern, skill } = entry
  return { ...problem, patterns: [pattern], subpatterns: [skill], goals: [{ pattern, name: skill }] }
}

// Include the curated skill beside native tags. Never write inferred goals back to the note.
function withDesign(problem: Problem): Problem {
  const name = designSkill(problem)
  if (!name) return problem
  const tagged = problem.goals.some(g => g.pattern === 'Design' && g.name === name)
  if (tagged && problem.patterns.includes('Design')) return problem
  return { ...problem,
    patterns: [...new Set([...problem.patterns, 'Design'])],
    subpatterns: [...new Set([...problem.subpatterns, name])],
    goals: tagged ? problem.goals : [...problem.goals, { pattern: 'Design', name }],
  }
}

export function libraryMembers(problems: Problem[], list: List) {
  const primary = ['core', 'hot', 'hot100', 'top150', 'lc75'].includes(list)
  return problems.filter(p => inList(p, list)).map(p => {
    const name = list === 'design' && designSkill(p)
    if (name) return { ...p, patterns: ['Design'], subpatterns: [name], goals: [{ pattern: 'Design', name }] }
    return withDesign(primary ? interviewRow(p) : p)
  })
}

export type LibraryFilters = { search: string; difficulty: string; pattern: string; subpattern: string; company: string }
export const noLibraryFilters = (): LibraryFilters => ({ search: '', difficulty: '', pattern: '', subpattern: '', company: '' })

export type LibrarySort = {
  column: 'heat' | 'problem' | 'pattern' | 'subpattern' | 'difficulty' | 'lastPracticed'
  direction: 'ascending' | 'descending'
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
function sortValue(p: Problem, column: LibrarySort['column']) {
  switch (column) {
    case 'heat': return interviewEntry(p) ? heat(p) : ''
    case 'problem': return displayTitle(p)
    case 'pattern': return p.patterns.join(' · ')
    case 'subpattern': return p.subpatterns.join(' · ')
    case 'difficulty': return p.difficulty === 'Unknown' ? '' : DIFFICULTIES.indexOf(p.difficulty)
    case 'lastPracticed': return lastPracticed(p)
  }
}

/** The Library's rows: one list, filtered, the problems practiced longest ago first (never practiced before any
 *  practiced) unless a column sort is selected. */
export function libraryRows(problems: Problem[], list: List, filters: LibraryFilters, sort?: LibrarySort): Problem[] {
  return filterMembers(libraryMembers(problems, list), filters, sort, list)
}

export function filterMembers(members: Problem[], filters: LibraryFilters, sort?: LibrarySort, list: List = 'all'): Problem[] {
  const { pattern, skill } = studyGrouping(list)
  const query = filters.search.trim().toLowerCase().replace(/^#(?=\d)/, '')
  const words = query.split(/\s+/)
  const source = { deepml: 'Deep-ML', leetcode: 'LeetCode', fastprep: 'FastPrep', custom: 'Other' }
  function matchesSearch(problem: Problem) {
    const text = [displayTitle(problem), source[problem.source], ...companiesFor(problem), pattern(problem), skill(problem), ...problem.patterns, ...problem.subpatterns].join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  }
  return members.filter(problem => (!query || matchesSearch(problem))
    && (!filters.difficulty || problem.difficulty === filters.difficulty)
    && (!filters.company || companiesFor(problem).includes(filters.company.toLowerCase()))
    && (!filters.pattern || problem.patterns.includes(filters.pattern))
    && (!filters.subpattern || problem.goals.some(goal => goal.name === filters.subpattern && (!filters.pattern || goal.pattern === filters.pattern))))
    .sort((a, b) => {
      if (sort) {
        const left = sortValue(a, sort.column), right = sortValue(b, sort.column)
        if (left === '' || right === '') return Number(left === '') - Number(right === '') || libraryOrder(a, b)
        const order = typeof left === 'number' && typeof right === 'number'
          ? left - right : collator.compare(String(left), String(right))
        return (sort.direction === 'ascending' ? order : -order) || libraryOrder(a, b)
      }
      const exact = /^\d+$/.test(query) ? Number(b.number === Number(query)) - Number(a.number === Number(query)) : 0
      return exact || lastPracticed(a).localeCompare(lastPracticed(b)) || libraryOrder(a, b)
    })
}
