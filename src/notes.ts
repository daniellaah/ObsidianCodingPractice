/** A new problem's note: where it goes and what it starts with. Pure, so it runs in tests. */
import { defaultSettings, defaultFields, fill, yamlKey, type Fields } from './config'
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

/** The note a new problem starts as: its properties and the three empty sections. */
export function noteText(problem: NewProblem, today: string, fields = defaultFields): string {
  const properties = {
    problem_id: problem.id, title: problem.title, source: problem.url, difficulty: problem.difficulty,
    problem_sets: problem.problemSets ?? [], patterns: problem.patterns ?? [], subpatterns: problem.subpatterns ?? [],
    companies: problem.companies, created_at: today, updated_at: null,
    practice_log: [], last_practiced: null, next_review: null, review_interval: null, practice_count: 0, practice_status: 'new',
  }
  const lines = Object.entries(properties).map(([key, value]) => {
    const name = fields[key as keyof Fields]
    return `${yamlKey(name)}: ${JSON.stringify(value)}`
  })
  return ['---', ...lines, '---', '', '# Problem', '', '# Code', '', '# Practice History', ''].join('\n')
}

export type Mode = 'practice' | 'mock'

export function practicePrompt(problem: Problem, mode: Mode, date: string, template = defaultSettings[mode]): string {
  return fill(template, { title: displayTitle(problem), id: problem.id, path: problem.path, url: problem.url ?? '', date })
}
