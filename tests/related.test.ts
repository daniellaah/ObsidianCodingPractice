import { expect, it } from 'vitest'
import { parseProblem } from '../src/model'
import { variants } from '../src/variants'
import { builtInProblems } from '../src/import-library'
import { relatedProblems } from '../src/related'

function problem(n: number, rating = '', pattern = 'Tree', subpatterns = ['DFS','Traversal']) {
  const p = parseProblem(n + '.md', { title: 'Example', problem_id: 'leetcode:' + n, patterns: [pattern],
    subpatterns, practice_log: rating ? ['2026-01-01 ' + rating] : [] })
  if (typeof p === 'string') throw Error(p)
  return p
}

it('links 18 catalog pairs in both directions, only when both notes exist', () => {
  const pool = builtInProblems.map(item => problem(item.number))
  const rows = variants(pool, new Set(pool.map(p => p.id)))
  expect(rows).toHaveLength(18)
  for (const { pair: [a,b] } of rows) {
    expect(variants([a,b], new Set([b.id]))[0].pair).toEqual([a,b])
    expect(variants([a], new Set([a.id]))).toEqual([])
  }
})

it('keeps parent scope, ranks unseen and weak first and removes repeated matches', () => {
  const current = problem(90001)
  const items = [current, problem(90002,'good'), problem(90003, 'again'), problem(90004), problem(90005,'','Graph'),
    { ...problem(90006), suspended: true }, problem(90007,'','Tree',[])]
  const rows = relatedProblems(current.id, items, 'notes')
  expect(rows.map(row => row.problem.number)).toEqual([90004,90003,90002])
  expect(rows[0].shared).toEqual(['Tree / DFS','Tree / Traversal'])
  expect(relatedProblems('missing', items, 'notes')).toEqual([])
})
