import { mastery, type Mastery } from './mastery'
import { lastPracticed, type Problem } from './model'
import { groupProblems, UNCLASSIFIED, type Grouping } from './patterns/groups'
import type { Definition } from './patterns/pages'

const priority: Record<Mastery, number> = { new: 0, weak: 1, learning: 2, familiar: 3, mastered: 4 }

export function relatedProblems(id: string, problems: Problem[], mode: Grouping, defs: Definition[] = []) {
  const matches = new Map<string, { problem: Problem; shared: string[] }>()
  for (const group of groupProblems(problems, mode, defs)) {
    if (group.name === UNCLASSIFIED) continue
    for (const section of group.sections) {
      if (section.name === UNCLASSIFIED || !section.problems.some(p => p.id === id)) continue
      for (const p of section.problems) {
        if (p.id === id || p.suspended) continue
        const row = matches.get(p.id) ?? { problem: p, shared: [] as string[] }
        row.shared.push(group.name + ' / ' + section.name)
        matches.set(p.id, row)
      }
    }
  }
  return [...matches.values()].sort((a,b) =>
    priority[mastery(a.problem)] - priority[mastery(b.problem)] ||
    b.shared.length - a.shared.length ||
    lastPracticed(a.problem).localeCompare(lastPracticed(b.problem)) ||
    a.problem.number - b.problem.number)
}
