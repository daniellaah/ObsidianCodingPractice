import { describe, expect, it } from 'vitest'
import type { App } from 'obsidian'
import { parse, stringify } from 'yaml'
import { builtInProblems, importLibrary } from '../src/import-library'
import { canonical, defaultFields } from '../src/config'
import { parseProblem, type Problem } from '../src/model'
import { identifyNote, IdentityIndex } from '../src/identity'
import { splitNote } from '../src/storage'

function vault() {
  const files = new Map<string, string>()
  const fields = { ...defaultFields, problem_id: 'question_id', problem_sets: 'lists' }
  const directories = new Set<string>()
  const app = {
    vault: {
      getFolderByPath: (path: string) => directories.has(path),
      createFolder: async (path: string) => { directories.add(path) },
      getFileByPath: (path: string) => files.has(path) ? { path } : null,
      getAbstractFileByPath: (path: string) => files.has(path),
      create: async (path: string, text: string) => {
        if (files.has(path)) throw Error('Duplicate path')
        files.set(path, text)
      },
    },
    fileManager: {
      processFrontMatter: async (file: { path: string }, edit: (fm: Record<string, unknown>) => void) => {
        const note = splitNote(files.get(file.path)!)!
        const properties = parse(note.yaml)
        edit(properties)
        files.set(file.path, note.header + stringify(properties) + note.closing + note.body)
      },
    },
  } as unknown as App
  function index() {
    const problems: Problem[] = []
    for (const [path, text] of files) {
      const note = splitNote(text)
      if (!note) continue
      const problem = parseProblem(path, canonical(parse(note.yaml), fields))
      if (typeof problem !== 'string') problems.push(problem)
    }
    return problems
  }
  const run = (current = () => true) => {
    const identities = new IdentityIndex()
    const problems = index()
    for (const p of problems) identities.set(p.path, identifyNote(p.path, { problem_id: p.id, source: p.url }))
    return importLibrary(app, 'Coding', fields, id => problems.find(p => p.id === id),
      (id, url) => identities.blockedPaths(id, url), current, () => {})
  }
  return { files, index, run, app }
}

describe('first library import', () => {
  it('creates one local note per problem across the full interview catalog and can be rerun', async () => {
    const { run, index, files } = vault()
    expect(await run()).toEqual({ created: 607, reused: 0, conflictCount: 0, conflicts: [] })
    const problems = index()
    expect(new Set(problems.map(p => p.id)).size).toBe(607)
    expect(['Blind75', 'NeetCode150', 'NeetCode250'].map(list => problems.filter(p => p.problemSets.includes(list)).length)).toEqual([75, 150, 250])
    expect(new Set(builtInProblems.map(p => p.url)).size).toBe(607)
    expect(problems.every(p => p.url?.startsWith('https://leetcode.com/problems/') && !p.attempts.length)).toBe(true)
    for (const text of files.values()) {
      const note = splitNote(text)!
      expect(note.body).toBe('\n# Code\n\n# History\n')
      const properties = parse(note.yaml)
      expect(properties.practice_log).toEqual([])
      expect(properties).not.toHaveProperty('companies')
      expect(properties).not.toHaveProperty('practice_status')
    }
    const before = new Map(files)
    expect(await run()).toEqual({ created: 0, reused: 607, conflictCount: 0, conflicts: [] })
    expect(files).toEqual(before)
  })

  it('resumes an interrupted import, reuses a renamed note and leaves a conflicting file intact', async () => {
    const { files, run, index } = vault()
    const path = 'Coding/my notes/renamed.md'
    files.set(path, '---\nquestion_id: leetcode:1\ntitle: My title\nlists: [Personal]\npractice_log: ["2026-11-01 good"]\n---\nMy solution\n')
    const conflict = 'Coding/LeetCode/LeetCode_0002_Add_Two_Numbers.md'
    files.set(conflict, 'Unrelated note')
    expect(await run(() => files.size < 10)).toBeNull()
    expect(files.size).toBe(10)
    expect(await run()).toEqual({ created: 597, reused: 9, conflictCount: 1, conflicts: [conflict] })
    expect(files.get(conflict)).toBe('Unrelated note')
    expect(files.get(path)).toContain('My solution\n')
    const existing = index().find(p => p.id === 'leetcode:1')!
    expect(existing.title).toBe('My title')
    expect(existing.problemSets).toEqual(['Personal', 'Blind75', 'NeetCode150', 'NeetCode250', 'TopInterview150', 'Hot100'])
    expect(existing.attempts).toHaveLength(1)
  })
})

it('reports the failed path and resumes a partial write without rewriting earlier notes', async () => {
  const { app, run, files } = vault()
  const create = app.vault.create.bind(app.vault)
  app.vault.create = async (...args) => {
    if (files.size === 3) throw Error('read only')
    return create(...args)
  }
  const result = await run()
  expect(result?.created).toBe(3)
  expect(result?.failure).toEqual({ path: expect.stringContaining('LeetCode_0004'), message: 'read only' })
  const original = new Map(files)
  app.vault.create = create
  expect(await run()).toMatchObject({ created: 604, reused: 3, conflictCount: 0 })
  for (const [path, text] of original) expect(files.get(path)).toBe(text)
})
