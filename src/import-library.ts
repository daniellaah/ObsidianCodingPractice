import type { App } from 'obsidian'
import type { Definition } from './patterns/pages'
import { resolveGoal } from './patterns/names'
import { algorithmCatalog as entries } from './interview'
import type { Fields } from './config'
import { DIFFICULTIES, type Problem } from './model'
import { problemUrl } from './identity'
import { problemFolder, notePath, noteText, type NewProblem } from './notes'

export const builtInProblems = entries.map(entry => {
  const difficulty = DIFFICULTIES.find(level => level === entry.difficulty)
  if (!difficulty) throw new Error('Invalid catalog difficulty: ' + entry.problem_id)
  return { id: entry.problem_id, number: Number(entry.problem_id.slice('leetcode:'.length)),
    title: entry.title, url: entry.source, difficulty, companies: [],
    problemSets: entry.problem_sets, patterns: entry.patterns, subpatterns: entry.subpatterns } satisfies NewProblem
})

/** Existing notes only receive missing list memberships. */
export async function importLibrary(app: App, folder: string, fields: Fields,
  findNote: (id: string) => Problem | undefined, blockedPaths: (id: string, url: string) => string[],
  current: () => boolean, progress: (processed: number) => void, defs: Definition[] = []) {
  let created = 0, reused = 0, conflictCount = 0
  let failure: { path: string; message: string } | undefined
  const conflicts: string[] = []
  const destination = problemFolder(folder)
  let activePath = destination
  try {
    if (!current()) return null
    if (!app.vault.getFolderByPath(destination)) await app.vault.createFolder(destination)
    for (const [index, problem] of builtInProblems.entries()) {
      if (!current()) return null
      if (index % 25 === 0) progress(index)
      const blocked = blockedPaths(problem.id, problemUrl(problem.url))
      if (blocked.length) { conflictCount++; conflicts.push(...blocked); continue }
      const sets = problem.problemSets
      const existingNote = findNote(problem.id)
      activePath = existingNote?.path ?? notePath(folder, problem)
      if (existingNote) {
        if (sets.some(set => !existingNote.problemSets.includes(set))) {
          const file = app.vault.getFileByPath(existingNote.path)
          if (!file) { conflictCount++; conflicts.push(existingNote.path); continue }
          let matched = false
          await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
            if (fm[fields.problem_id] !== problem.id || !current() || blockedPaths(problem.id, problemUrl(problem.url)).length) return
            const url = problemUrl(fm[fields.source])
            if (url && url !== problemUrl(problem.url)) return
            const values = fm[fields.problem_sets] ?? []
            if (!Array.isArray(values) || !values.every((value: unknown) => typeof value === 'string')) return
            fm[fields.problem_sets] = [...new Set([...values, ...sets])]
            matched = true
          })
          if (!matched) { conflictCount++; conflicts.push(existingNote.path); continue }
        }
        reused++
      } else {
        const path = activePath
        if (app.vault.getAbstractFileByPath(path)) { conflictCount++; conflicts.push(path); continue }
        const parent = problem.patterns[0]
        const patterns = problem.patterns.map(pattern => resolveGoal(defs, { pattern, name: '' }).pattern)
        const subpatterns = problem.subpatterns.map(name => resolveGoal(defs, { pattern: parent, name }).name)
        await app.vault.create(path, noteText({ ...problem, patterns, subpatterns }, fields))
        created++
      }
    }
  } catch (error) {
    failure = { path: activePath, message: error instanceof Error ? error.message : String(error) }
  }
  return { created, reused, conflictCount, conflicts: [...new Set(conflicts)], failure }
}
