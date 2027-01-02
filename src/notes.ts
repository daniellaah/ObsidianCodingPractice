/** A new problem's note: where it goes and what it starts with. Pure, so it runs in tests. */
import { defaultFields, fill, yamlKey, type Fields } from './config'
import { type Difficulty, type Problem, displayTitle } from './model'

export const problemFolder = (root: string) => root + '/LeetCode'

export type NewProblem = { id: string; number: number; title: string; url: string; difficulty: Difficulty; companies: string[];
  problemSets?: string[]; patterns?: string[]; subpatterns?: string[] }

/** `<folder>/LeetCode/LeetCode_<4-digit number>_<Title_With_Underscores>.md` */
export function notePath(folder: string, problem: Pick<NewProblem, 'number' | 'title' | 'id'>): string {
  let name = problem.title.replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '') || problem.id.slice(problem.id.indexOf(':') + 1)
  while (new TextEncoder().encode(name).length > 180) name = name.slice(0, -1)
  return problemFolder(folder) + '/LeetCode_' + String(problem.number).padStart(4, '0') + '_' + name.replace(/_+$/, '') + '.md'
}

/** New notes start with an empty practice log and two sections for the user's code and attempts. */
export function noteText(problem: NewProblem, fields = defaultFields): string {
  const properties = {
    problem_id: problem.id, title: problem.title, source: problem.url, difficulty: problem.difficulty,
    ...(problem.problemSets?.length && { problem_sets: problem.problemSets }),
    ...(problem.patterns?.length && { patterns: problem.patterns }),
    ...(problem.subpatterns?.length && { subpatterns: problem.subpatterns }),
    ...(problem.companies.length && { companies: problem.companies }),
    practice_log: [],
  }
  const lines = Object.entries(properties).map(([key, value]) => {
    const name = fields[key as keyof Fields]
    return `${yamlKey(name)}: ${JSON.stringify(value)}`
  })
  return ['---', ...lines, '---', '', '# Code', '', '# History', ''].join('\n')
}

export function practicePrompt(problem: Pick<Problem, 'title' | 'number' | 'id' | 'path' | 'url'>, date: string, template: string): string {
  return fill(template, { title: displayTitle(problem), id: problem.id, path: problem.path, url: problem.url ?? '', date })
}
