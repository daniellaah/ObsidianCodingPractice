/** A new problem's note: where it goes and what it starts with. Pure, so it runs in tests. */
import { defaultFields, fill, yamlKey, type Fields } from './config'
import type { Translate } from './strings'
import { type Difficulty, type Problem, type Source, displayTitle } from './model'

export const FOLDERS: Record<Source, string> = { leetcode: 'LeetCode', fastprep: 'FastPrep', custom: 'Other' }

export type Link = { source: 'leetcode' | 'fastprep'; slug: string; url: string }

/** A public LeetCode or FastPrep problem link, in its canonical form. */
export function parseLink(value: string): Link {
  let url: URL
  try { url = new URL(value.trim()) } catch { throw new Error('Enter a LeetCode or FastPrep problem link') }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) throw new Error('Use a public problem link')
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  if (host === 'leetcode.com' || host === 'leetcode.cn') {
    const slug = /^\/problems\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/|$)/.exec(url.pathname)?.[1]
    if (slug) return { source: 'leetcode', slug, url: `https://leetcode.com/problems/${slug}/` }
  }
  if (host === 'fastprep.io') {
    const slug = /^\/problems\/([a-z0-9]+(?:[.-][a-z0-9]+)*)\/?$/.exec(url.pathname)?.[1]
    if (slug) return { source: 'fastprep', slug, url: `https://www.fastprep.io/problems/${slug}` }
  }
  throw new Error('Use a LeetCode or FastPrep problem link')
}

export type NewProblem = { id: string; source: Source; number: number | null; title: string; url: string; difficulty: Difficulty; companies: string[];
  problemSets?: string[]; patterns?: string[]; subpatterns?: string[] }

/** `<folder>/<Source>/<Source>[_<4-digit number>]_<Title_With_Underscores>.md` */
export function notePath(folder: string, problem: Pick<NewProblem, 'source' | 'number' | 'title' | 'id'>): string {
  const source = FOLDERS[problem.source]
  let name = problem.title.replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '') || problem.id.slice(problem.id.indexOf(':') + 1)
  while (new TextEncoder().encode(name).length > 180) name = name.slice(0, -1)
  const number = problem.number ? '_' + String(problem.number).padStart(4, '0') : ''
  return `${folder}/${source}/${source}${number}_${name.replace(/_+$/, '')}.md`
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

export function practicePrompt(problem: Pick<Problem, 'title' | 'number' | 'id' | 'path' | 'url'>, date: string, template: string, t: Translate): string {
  return fill(template, { title: displayTitle(problem), id: problem.id, path: problem.path, url: problem.url ?? '', date })
    + '\n\n' + t('I choose and submit my own rating in Coding Practice. Leave the rating controls, practice log and review properties to me.',
      '我会亲自在 Coding Practice 中选择并提交评级。请把评级操作、练习日志和复习属性留给我处理。')
}
