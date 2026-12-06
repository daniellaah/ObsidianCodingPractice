import { expect, it } from 'vitest'
import { parseProblem } from '../src/model'
import { libraryRows, noLibraryFilters } from '../src/library'

const wiki = (path: string, alias: string) => '[[Coding/Patterns/' + path + '/README|' + alias + ']]'

function read(id: string, patterns: string[], subpatterns: string[]) {
  const note = parseProblem('problem.md', { problem_id: id, title: 'Problem', patterns, subpatterns, practice_log: ['2026-12-02 good'] })
  if (typeof note === 'string') throw Error(note)
  return note
}

it('upgrades graph defaults from wiki links and keeps personal goals and rating history', () => {
  const old = ['DFS reachability & components', 'Disjoint set union (DSU)']
  const note = read('leetcode:261', [wiki('Graphs', 'Graphs'), 'Personal'], [
    ...old.map(name => wiki('Graphs/' + name, name)), wiki('Personal/My goal', 'My goal'),
  ])
  expect(note.patterns).toEqual(['Graph', 'Personal'])
  expect(note.subpatterns).toEqual(['DFS', 'DSU', 'My goal'])
  expect(note.attempts).toHaveLength(1)
  expect(libraryRows([note], 'all', { ...noLibraryFilters(), pattern: 'Graph', subpattern: 'DSU' })).toEqual([note])
  expect(libraryRows([note], 'all', { ...noLibraryFilters(), pattern: 'Graph', subpattern: 'My goal' })).toEqual([])
})

it.each([
  ['leetcode:310', 'Tree diameter distance sweeps', 'Tree'],
  ['leetcode:953', 'Ordering & degree checks', 'Graph'],
  ['leetcode:997', 'Ordering & degree checks', 'Graph'],
])('removes retired default goals for %s', (id, old, pattern) => {
  expect(read(id, ['Graphs'], [old])).toMatchObject({ patterns: [pattern], subpatterns: [], goals: [] })
})

it('combines legacy parents on other notes while respecting custom or intentionally empty goals', () => {
  expect(read('custom:mine', ['Graphs', 'Advanced Graphs'], [wiki('Advanced Graphs/SCC', 'SCC')]))
    .toMatchObject({ patterns: ['Graph'], goals: [{ pattern: 'Graph', name: 'SCC' }] })
  expect(read('leetcode:261', ['Graphs'], ['My method']).subpatterns).toEqual(['My method'])
  expect(read('leetcode:261', ['Graph'], []).subpatterns).toEqual([])
})

it('keeps a new Graph parent on Trees and matches old defaults under their original parent only', () => {
  const custom = read('leetcode:310', ['Trees', 'Graph'], [wiki('Graph/Leaf peeling', 'Leaf peeling')])
  expect(custom).toMatchObject({ patterns: ['Tree', 'Graph'], goals: [{ pattern: 'Graph', name: 'Leaf peeling' }] })
  const moved = read('leetcode:310', ['Graphs'], ['Tree diameter distance sweeps', 'Leaf peeling'])
  expect(moved.patterns).toEqual(['Tree', 'Graph'])
  expect(moved.goals).toEqual(custom.goals)
  expect(read('leetcode:210', ['Advanced Graphs'], ['Topological sort']).goals)
    .toEqual([{ pattern: 'Graph', name: 'Topological sort' }])
})

it('includes a personal Graph goal in the library filter after a legacy Trees move', () => {
  const note = read('leetcode:310', ['Graphs'], ['Tree diameter distance sweeps', wiki('Graph/Leaf peeling', 'Leaf peeling')])
  expect(libraryRows([note], 'all', { ...noLibraryFilters(), pattern: 'Graph', subpattern: 'Leaf peeling' })).toEqual([note])
})

it('merges legacy parents and goal paths without duplicating a goal or losing its filter', () => {
  const note = read('custom:old', [
    wiki('Heap - Priority Queue', 'Heap / Priority Queue'), '1-D Dynamic Programming', '2-D Dynamic Programming',
    'Arrays & Hashing', 'Trees', 'Tries', 'Intervals',
  ], [
    wiki('Heap - Priority Queue/Updates', 'Updates'),
    wiki('1-D Dynamic Programming/Memoization', 'Memoization'), wiki('2-D Dynamic Programming/Memoization', 'Memoization'),
  ])
  expect(note.patterns).toEqual(['Heap / Priority Queue', 'Dynamic Programming', 'Array & Hash', 'Tree', 'Trie', 'Interval'])
  expect(note.goals).toEqual([
    { pattern: 'Heap / Priority Queue', name: 'Updates' }, { pattern: 'Dynamic Programming', name: 'Memoization' },
  ])
  expect(note.attempts).toHaveLength(1)
  for (const goal of note.goals) {
    expect(libraryRows([note], 'all', { ...noLibraryFilters(), pattern: goal.pattern, subpattern: goal.name })).toEqual([note])
  }
})
