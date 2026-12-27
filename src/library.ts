import { DIFFICULTIES, displayTitle, lastPracticed, libraryOrder, type Problem } from './model'

import { inList, type List } from './problem-lists'
export { inList, LISTS, type List } from './problem-lists'

export type LibraryFilters = { search: string; difficulty: string; pattern: string; subpattern: string; company: string }
export const noLibraryFilters = (): LibraryFilters => ({ search: '', difficulty: '', pattern: '', subpattern: '', company: '' })

export type LibrarySort = {
  column: 'problem' | 'pattern' | 'subpattern' | 'difficulty' | 'lastPracticed'
  direction: 'ascending' | 'descending'
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
function sortValue(p: Problem, column: LibrarySort['column']) {
  switch (column) {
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
  const query = filters.search.trim().toLowerCase().replace(/^#(?=\d)/, '')
  const words = query.split(/\s+/)
  const source = { deepml: 'Deep-ML', leetcode: 'LeetCode', fastprep: 'FastPrep', custom: 'Other' }
  function matchesSearch(problem: Problem) {
    const text = [displayTitle(problem), source[problem.source], ...problem.companies, ...problem.patterns, ...problem.subpatterns].join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  }
  return problems.filter(problem => inList(problem, list)
    && (!query || matchesSearch(problem))
    && (!filters.difficulty || problem.difficulty === filters.difficulty)
    && (!filters.company || problem.companies.includes(filters.company))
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
