import { DIFFICULTIES, displayTitle, lastPracticed, libraryOrder, type Problem } from './model'

import { inList, type List } from './problem-lists'
export { inList, LISTS, type List } from './problem-lists'

export const INTERVIEW_STAGES = ['OA', 'Non-OA'] as const
/** Whether a problem was reported at an interview stage, for one company when one is chosen. A LeetCode problem counts
 *  as a non-OA question; any other needs a reported source: OA, or a phone screen or onsite for Non-OA. */
export function reportedAt(problem: Problem, stageName: string, company = ''): boolean {
  if (company && !problem.companies.includes(company)) return false
  if (!stageName) return true
  if (problem.source === 'leetcode') return stageName === 'Non-OA'
  return problem.interviewSources.some(source => (!company || source.company === company)
    && (stageName === 'OA' ? source.stages.includes('OA') : source.stages.some(value => ['Non-OA', 'Phone Screen', 'Onsite'].includes(value))))
}

export type LibraryFilters = { search: string; difficulty: string; pattern: string; subpattern: string; company: string; stage: string }
export const noLibraryFilters = (): LibraryFilters => ({ search: '', difficulty: '', pattern: '', subpattern: '', company: '', stage: '' })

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
  const words = filters.search.trim().toLowerCase().replace(/^#(?=\d)/, '')
  const source = { leetcode: 'LeetCode', fastprep: 'FastPrep', custom: 'Other' }
  return problems.filter(problem => inList(problem, list)
    && (!words || `${displayTitle(problem)} ${source[problem.source]} ${problem.companies.join(' ')} ${problem.patterns.join(' ')} ${problem.subpatterns.join(' ')}`.toLowerCase().includes(words))
    && (!filters.difficulty || problem.difficulty === filters.difficulty)
    && (!filters.company || problem.companies.includes(filters.company))
    && reportedAt(problem, filters.stage, filters.company)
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
      const exact = /^\d+$/.test(words) ? Number(b.number === Number(words)) - Number(a.number === Number(words)) : 0
      return exact || lastPracticed(a).localeCompare(lastPracticed(b)) || libraryOrder(a, b)
    })
}
