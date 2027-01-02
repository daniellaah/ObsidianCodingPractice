import type { Definition, Label } from './pages'
import type { Goal, Problem } from '../model'
import { skillName, studyGrouping } from '../interview'
import type { List } from '../problem-lists'

export const named = (item: Label, name: string) => item.name === name || item.aliases.includes(name)
const spelling = (item: Label | undefined, fallback: string, original: boolean) =>
  item ? (original ? item.aliases[0] ?? item.name : item.name) : fallback

export function resolveGoal(defs: Definition[] = [], goal: Goal, original = false): Goal {
  const parent = defs.find(d => named(d, goal.pattern))
  const child = parent?.children.find(c => named(c, skillName(goal.name)))
  return { pattern: spelling(parent, goal.pattern, original), name: spelling(child, skillName(goal.name), original) }
}

export function resolveProblem(defs: Definition[] = [], p: Problem, original = false): Problem {
  if (!defs.length && p.goals.every(g => g.name === skillName(g.name))) return p
  const patterns = p.patterns.map(pattern => resolveGoal(defs,{ pattern, name: '' },original).pattern)
  const goals = p.goals.map(g => resolveGoal(defs,g,original))
  return { ...p, patterns, goals, subpatterns: [...new Set(goals.map(g => g.name))] }
}

export function displayGrouping(scope: List, defs: Definition[] = []) {
  const base = studyGrouping(scope)
  const goal = (p: Problem) => resolveGoal(defs, { pattern:base.pattern(p), name:base.skill(p) })
  return { pattern: (p: Problem) => goal(p).pattern, skill: (p: Problem) => goal(p).name }
}

export function validateDefinitions(defs: Definition[]) {
  const ids = new Set<string>()
  function check(items: Label[]) {
    const names = new Set<string>()
    for (const item of items) {
      if (ids.has(item.id)) throw Error('Duplicate classification ID: ' + item.id)
      ids.add(item.id)
      for (const name of [item.name, ...item.aliases]) {
        const key = name.normalize('NFC').toLowerCase()
        if (names.has(key)) throw Error('Name already in use: ' + name)
        names.add(key)
      }
    }
  }
  check(defs)
  for (const d of defs) check(d.children)
}
