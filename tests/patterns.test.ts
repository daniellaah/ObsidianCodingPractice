import { it, expect } from 'vitest'
import { algorithmCatalog } from '../src/interview'
import { parseProblem } from '../src/model'
import { groupProblems, searchGroups } from '../src/patterns/groups'
import skills from '../catalog/skills.json'

const all = algorithmCatalog.map(row => {
  const p = parseProblem(row.problem_id + '.md', row)
  if (typeof p === 'string') throw Error(p)
  return p
})
const problem = (n: number) => all.find(p => p.number === n)!

it('keeps unique English labels, Design cross-listings and distinct progress denominators', () => {
  const groups = groupProblems(all, 'interview')
  expect(new Set(groups.flatMap(g => g.problems.map(p => p.id))).size).toBe(607)
  expect(groups.find(g => g.name === 'Design')?.problems).toHaveLength(40)
  expect(new Set(Object.values(skills).map(s => s.id)).size).toBe(161)
  expect(groups.flatMap(g => g.sections.map(s => s.name)).join(' ')).not.toMatch(/\p{Script=Han}/u)
  expect(searchGroups(groups, '#981').filter(g=>g.sections.some(s=>s.problems.includes(problem(981))))).toHaveLength(2)
})

it('distinguishes note techniques from interview groups and preserves explicit choices', () => {
  const samples = [200,695,994].map(problem)
  const group = groupProblems(samples, 'interview')[0]
  expect(group.sections.map(s => s.name)).toEqual(['Grid Search and Connected Components', 'Multi-Source BFS'])
  const filtered = searchGroups([group], 'islands number')[0].sections[0]
  expect(filtered.problems).toHaveLength(2)
  expect(filtered.matches).toEqual([problem(200)])
  const native = groupProblems(samples, 'notes')[0]
  expect(native.problems).toHaveLength(3)
  expect(native.sections.map(s => s.name)).toEqual(['BFS','DFS','DSU','Multi-Source BFS'])
  expect(groupProblems([{...problem(200),explicitClassification:true}], 'interview')[0].sections).toHaveLength(3)
  expect(groupProblems([], 'interview')).toEqual([])
})
