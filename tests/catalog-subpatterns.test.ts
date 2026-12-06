import { expect, it } from 'vitest'
import catalog from '../catalog/problems.json'
import previousSubpatterns from '../catalog/legacy-subpatterns.json'
import { libraryRows, noLibraryFilters } from '../src/library'
import { parseProblem } from '../src/model'

function read(id: string, patterns: string[], subpatterns: string[], path = 'note.md') {
  const p = parseProblem(path, { problem_id: id, title: id, patterns, subpatterns, practice_log: ['2026-12-01 good'] })
  if (typeof p === 'string') throw Error(p)
  return p
}

it('resolves every previously shipped label set to the same goals as a new import', () => {
  const byId = new Map(catalog.map(row => [row.problem_id, row]))
  for (const { parent, names, numbers } of previousSubpatterns) for (const number of numbers) {
    const id = 'leetcode:' + number
    const entry = byId.get(id)!
    const links = names.map(name => '[[Patterns/' + parent.replace(' / ', ' - ') + '/' + name.replaceAll('/', ' - ') + '/README|' + name + ']]')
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

it('preserves same-named goals under the other former DP parent', () => {
  const old = 'String partitions & palindromes'
  expect(read('leetcode:5', ['2-D Dynamic Programming'], [old]).subpatterns).toEqual([old])
  const note = read('leetcode:5', ['1-D Dynamic Programming', '2-D Dynamic Programming'], [
    old, '[[Patterns/2-D Dynamic Programming/Personal|' + old + ']]',
  ])
  expect(note.subpatterns).toEqual(['Expand Around Center', 'Interval DP', old])
})

it('prefers the primary legacy goal when both plain and alternate-parent labels exist', () => {
  const old = 'Constraint & path search'
  const note = read('leetcode:22', ['Stack', 'Backtracking'], [old, '[[Patterns/Backtracking/Personal|' + old + ']]'])
  expect(note.goals).toEqual([{ pattern: 'Backtracking', name: old }])
})

it('distinguishes a shipped wikilink target from a personal alias with the same displayed name', () => {
  const old = 'Constraint & path search'
  const note = read('leetcode:22', ['Stack', 'Backtracking'], [
    '[[Patterns/Backtracking/' + old + '/README|' + old + ']]', '[[Patterns/Stack/Personal|' + old + ']]',
  ])
  expect(note.goals).toEqual([{ pattern: 'Stack', name: old }])
  expect(read('leetcode:22', ['Stack', 'Backtracking'], [old, '[[Patterns/Backtracking/' + old + ']]']).goals).toEqual([])
  expect(read('leetcode:141', ['Linked List'], ['[[Patterns/Linked List/Fast - slow pointers/README|Fast/slow pointers]]'])
    .subpatterns).toEqual(["Floyd's Cycle Detection"])
})

it('upgrades short-form default links while keeping unrelated targets with a matching alias', () => {
  const parent = ['Array & Hash'], old = 'Hash lookup & grouping'
  for (const link of ['[[' + old + ']]', '[[Array & Hash/' + old + '/README|' + old + ']]',
    '[[./' + old + ']]']) {
    expect(read('leetcode:1', parent, [link]).subpatterns).toEqual(['Hash Map'])
  }
  expect(read('leetcode:1', parent, ['[[../Array & Hash/' + old + '/README]]'], 'Coding/Problems/note.md').subpatterns)
    .toEqual(['Hash Map'])
  expect(read('leetcode:1', parent, ['[[../' + old + '/README]]'], 'Personal/Problems/note.md').subpatterns).toEqual([old])
  expect(read('leetcode:1', parent, ['[[Patterns/Personal/Array & Hash/' + old + '/README]]']).subpatterns).toEqual([old])
  expect(read('leetcode:1', parent, ['[[../Personal/' + old + '/README]]']).subpatterns).toEqual([old])
  expect(read('leetcode:1', parent, ['[[Personal|' + old + ']]']).subpatterns).toEqual([old])
})

it('checks the source parent of relative links and recognizes unaliased legacy filenames', () => {
  const old = 'String partitions & palindromes'
  const note = read('leetcode:5', ['1-D Dynamic Programming'], ['[[2-D Dynamic Programming/' + old + '/README]]'])
  expect(note.subpatterns).toEqual([old])
  expect(read('leetcode:1', ['Array & Hash'], ['[[Hash lookup & grouping.md]]']).subpatterns).toEqual(['Hash Map'])
  expect(read('leetcode:141', ['Linked List'], ['[[Fast - slow pointers]]']).subpatterns).toEqual(["Floyd's Cycle Detection"])
  expect(read('leetcode:141', ['Linked List'], ['[[Fast - slow pointers.md|My pointers]]']).subpatterns).toEqual(['My pointers'])
})
