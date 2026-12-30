import type { App } from 'obsidian'
import mlEntries from '../catalog/deep-ml.json'
import { algorithmCatalog as entries } from './interview'
import type { Fields } from './config'
import { DIFFICULTIES, type Problem, type Track } from './model'
import { problemUrl } from './identity'
import { FOLDERS, notePath, noteText, type NewProblem } from './notes'

export const builtInProblems = entries.map(entry => {
  const difficulty = DIFFICULTIES.find(level => level === entry.difficulty)
  if (!difficulty) throw new Error('Invalid catalog difficulty: ' + entry.problem_id)
  return { id: entry.problem_id, source: 'leetcode', number: Number(entry.problem_id.slice('leetcode:'.length)),
    title: entry.title, url: entry.source, difficulty, companies: [],
    problemSets: entry.problem_sets, patterns: entry.patterns, subpatterns: entry.subpatterns } satisfies NewProblem
})

export const mlProblems = mlEntries.map(entry => {
  const difficulty = DIFFICULTIES.find(level => level === entry.difficulty)
  if (!difficulty) throw new Error('Invalid Deep-ML difficulty: ' + entry.number)
  return { id: 'deepml:' + entry.number, source: 'deepml', number: entry.number,
    title: entry.title, url: 'https://www.deep-ml.com/problems/' + entry.number, difficulty, companies: [],
    problemSets: entry.sets, patterns: [entry.pattern], subpatterns: [entry.subpattern] } satisfies NewProblem
})

export const catalogs = { algorithm: builtInProblems, ml: mlProblems }

/** Import one track. Existing notes only receive missing list memberships. */
export async function importLibrary(app: App, folder: string, fields: Fields,
  findNote: (id: string, url: string) => Problem | undefined, blockedPaths: (id: string, url: string) => string[],
  current: () => boolean, progress: (processed: number) => void, track: Track = 'algorithm') {
  let created = 0, reused = 0, conflictCount = 0
  let failure: { path: string; message: string } | undefined
  const conflicts: string[] = []
  const problems = catalogs[track]
  const destination = folder + '/' + FOLDERS[problems[0].source]
  let activePath = destination
  try {
    if (!current()) return null
    if (!app.vault.getFolderByPath(destination)) await app.vault.createFolder(destination)
    for (const [index, problem] of problems.entries()) {
      if (!current()) return null
      if (index % 25 === 0) progress(index)
      const blocked = blockedPaths(problem.id, problemUrl(problem.url))
      if (blocked.length) { conflictCount++; conflicts.push(...blocked); continue }
      const sets = problem.problemSets
      const existingNote = findNote(problem.id, problem.url)
      if (existingNote && existingNote.id !== problem.id) { conflictCount++; conflicts.push(existingNote.path); continue }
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
        await app.vault.create(path, noteText(problem, fields))
        created++
      }
    }
  } catch (error) {
    failure = { path: activePath, message: error instanceof Error ? error.message : String(error) }
  }
  return { created, reused, conflictCount, conflicts: [...new Set(conflicts)], failure }
}
