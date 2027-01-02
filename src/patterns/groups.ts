import type { Definition } from './pages'
import { additionalGoals, resolveGoal, resolveProblem } from './names'
import { algorithmCatalog, designSkill, interviewEntry, skillName } from '../interview'
import { parentPatterns, type Problem } from '../model'

export type Grouping = 'interview' | 'notes'
export type Section = { name: string; problems: Problem[]; matches?: Problem[] }
export type Pattern = Section & { sections: Section[] }
export const UNCLASSIFIED = 'Uncategorized'

const catalog = new Map(algorithmCatalog.map(row => [row.problem_id, row]))

/** Derive display groups without changing the user's properties or queue. */
export function classifications(p: Problem, mode: Grouping, defs: Definition[] = []) {
  const entry = interviewEntry(p), defaults = catalog.get(p.id)
  const standard = defaults && !p.explicitClassification && p.patterns.length === 1 && defaults.patterns.length === 1 &&
    resolveGoal(defs, { pattern:defaults.patterns[0], name:'' }).pattern === resolveGoal(defs, { pattern:p.patterns[0], name:'' }).pattern &&
    p.goals.length === defaults.subpatterns.length && p.goals.every(g => g.pattern === p.patterns[0] &&
      defaults.subpatterns.some(name => resolveGoal(defs, {pattern:defaults.patterns[0],name}).name === resolveGoal(defs,g).name))
  const parents = parentPatterns(p)
  const result = mode === 'interview' && standard && entry ? [{ pattern: entry.pattern, name: entry.skill }]
    : (parents.length ? parents : ['']).flatMap(pattern => {
      const children = p.goals.filter(g => g.pattern === pattern)
      return (children.length ? children.map(g => skillName(g.name)) : [UNCLASSIFIED])
        .map(name => ({ pattern: pattern || UNCLASSIFIED, name }))
    })
  const design = mode === 'interview' && designSkill(p)
  if (design && !result.some(g => g.pattern === 'Design' && g.name === design)) result.push({ pattern: 'Design', name: design })
  return result
}

function alphabetical(a: Section, b: Section) { return a.name.localeCompare(b.name, 'en') }

export function groupProblems(problems: Problem[], mode: Grouping, defs: Definition[] = []): Pattern[] {
  const groups = new Map<string, Map<string, Map<string, Problem>>>()
  for (const def of defs) groups.set(def.name, new Map(def.children.map(c => [c.name, new Map<string, Problem>()])))
  for (const raw of [...problems].sort((a, b) => a.number - b.number)) {
    const problem = resolveProblem(defs,raw,false,false)
    const assignments = [...classifications(raw,mode,defs),...additionalGoals(defs,raw)]
    for (const goal of assignments) {
      const { pattern, name } = resolveGoal(defs,goal,false,raw)
      const sections = groups.get(pattern) ?? new Map<string, Map<string, Problem>>()
      const items = sections.get(name) ?? new Map<string, Problem>()
      items.set(problem.id, problem)
      sections.set(name, items)
      groups.set(pattern, sections)
    }
  }
  return [...groups].map(([name, children]) => {
    const sections = [...children].map(([name, items]) => ({ name, problems: [...items.values()] })).sort(alphabetical)
    const distinct = new Map(sections.flatMap(s => s.problems).map(p => [p.id, p]))
    return { name, sections, problems: [...distinct.values()] }
  }).sort(alphabetical)
}

export function searchGroups(groups: Pattern[], query: string) {
  const words = query.trim().toLowerCase().replace(/^#(?=\d)/, '').split(/\s+/)
  if (!words[0]) return groups
  return groups.flatMap(group => {
    const matches = (text: string) => words.every(word => text.toLowerCase().includes(word))
    if (matches(group.name)) return [group]
    const sections = group.sections.flatMap(section => {
      if (matches(group.name + ' ' + section.name)) return [section]
      const problems = section.problems.filter(p => {
        const value = [group.name, section.name, p.number, p.title].join(' ').toLowerCase()
        return words.every(word => value.includes(word))
      })
      return problems.length ? [{ ...section, matches: problems }] : []
    })
    return sections.length ? [{ ...group, sections }] : []
  })
}
