import { expect, it } from 'vitest'
import catalog from '../catalog/problems.json'
import previousSubpatterns from '../catalog/legacy-subpatterns.json'
import { libraryRows, noLibraryFilters } from '../src/library'
import { parseProblem } from '../src/model'

function read(id: string, patterns: string[], subpatterns: string[]) {
  const p = parseProblem('note.md', { problem_id: id, title: id, patterns, subpatterns, practice_log: ['2026-12-01 good'] })
  if (typeof p === 'string') throw Error(p)
  return p
}

it('resolves every previously shipped label set to the same goals as a new import', () => {
  const byId = new Map(catalog.map(row => [row.problem_id, row]))
  for (const { parent, names, numbers } of previousSubpatterns) for (const number of numbers) {
    const id = 'leetcode:' + number
    const entry = byId.get(id)!
    const links = names.map(name => '[[Patterns/' + parent.replace(' / ', ' - ') + '/' + name + '/README|' + name + ']]')
    const old = read(id, entry.patterns, links)
    const fresh = read(id, entry.patterns, entry.subpatterns)
    expect(old.goals, id).toEqual(fresh.goals)
    expect(old.subpatterns, id).toEqual(entry.subpatterns)
    expect(old.patterns, id).toEqual(entry.patterns)
    expect(old.attempts).toHaveLength(1)
  }
})

it('preserves personal and deliberately empty goals while migrating old tree defaults', () => {
  const id = 'leetcode:572', old = 'DFS & subtree summaries'
  const note = read(id, ['Trees', 'Personal'], [old, '[[Patterns/Personal/Other|' + old + ']]', 'My DFS variant'])
  expect(note.goals).toEqual([
    { pattern: 'Tree', name: 'DFS' }, { pattern: 'Tree', name: 'BFS' },
    { pattern: 'Personal', name: old }, { pattern: 'Tree', name: 'My DFS variant' },
  ])
  for (const subpattern of ['DFS', 'BFS']) {
    expect(libraryRows([note], 'all', { ...noLibraryFilters(), pattern: 'Tree', subpattern })).toEqual([note])
  }
  expect(read(id, ['Trees'], []).goals).toEqual([])
  expect(read('leetcode:999999', ['Trees'], [old]).subpatterns).toEqual([old])
  expect(read('leetcode:208', ['Tries'], ['Prefix indexing & operations']).goals).toEqual([])
})
