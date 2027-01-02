import type { Definition, Label } from './pages'
import type { Goal, Problem } from '../model'
import { skillName, studyGrouping } from '../interview'
import type { List } from '../problem-lists'

export const named = (item: Label, name: string) => item.name === name || item.aliases.includes(name)
const spelling = (item: Label | undefined, fallback: string, original: boolean) =>
  item ? (original ? item.originalName ?? item.aliases[0] ?? item.name : item.name) : fallback

export const identifies = (item: Label, id: string) => item.id === id || !!item.redirects?.includes(id)

export function resolveGoal(defs: Definition[] = [], goal: Goal, original = false, problem?: Problem): Goal {
  const parent = defs.find(d => named(d, goal.pattern))
  const name = skillName(goal.name)
  const child = parent?.children.find(c => named(c, name))
  if (original) return { pattern: spelling(parent,goal.pattern,true), name: spelling(child,name,true) }
  let owner = parent, resolved = child
  if (parent && !child && name) {
    for (const d of defs) {
      const moved = d.children.find(c=>c.origins?.some(o=>identifies(parent,o.parent) && o.name === name))
      if (moved) { owner = d; resolved = moved; break }
    }
  }
  if (resolved && problem?.assignments) {
    const visited = new Set<string>()
    while (!visited.has(resolved.id)) {
      visited.add(resolved.id)
      const current: Label = resolved
      const destination = Object.entries(problem.assignments).find(([from])=>identifies(current,from))?.[1]
      if (!destination) break
      const next = defs.find(d=>d.children.some(c=>identifies(c,destination)))
      const selected = next?.children.find(c=>identifies(c,destination))
      if (!next || !selected) break
      owner = next
      resolved = selected
    }
  }
  return { pattern:owner?.name ?? goal.pattern, name:resolved?.name ?? name }
}

export function additionalGoals(defs: Definition[], p: Problem): Goal[] {
  if (!p.assignments) return []
  const result: Goal[] = []
  for (const [key,id] of Object.entries(p.assignments)) {
    if (!key.startsWith('also:')) continue
    for (const d of defs) {
      const child = d.children.find(c=>identifies(c,id))
      if (!child) continue
      result.push(resolveGoal(defs,{pattern:d.name,name:child.name},false,p))
      break
    }
  }
  return result
}

export function resolveProblem(defs: Definition[] = [], p: Problem, original = false, includeAdditional = true): Problem {
  if (!defs.length && p.goals.every(g => g.name === skillName(g.name))) return p
  const patterns = p.patterns.map(pattern => resolveGoal(defs,{ pattern, name: '' },original).pattern)
  const goals = p.goals.map(g => resolveGoal(defs,g,original,p))
  if (!original) {
    for (const additional of includeAdditional ? additionalGoals(defs,p) : []) {
      if (!goals.some(g=>g.name===additional.name && g.pattern===additional.pattern)) goals.push(additional)
    }
    const withGoals = p.patterns.filter(pattern=>p.goals.some(g=>g.pattern===pattern))
    const keep = patterns.filter((_,i)=>!withGoals.includes(p.patterns[i]))
    patterns.splice(0,patterns.length,...new Set([...keep,...goals.map(g=>g.pattern)].filter(Boolean)))
  }
  return { ...p, patterns, goals, subpatterns: [...new Set(goals.map(g => g.name))] }
}

export function displayGrouping(scope: List, defs: Definition[] = []) {
  const base = studyGrouping(scope)
  const goal = (p: Problem) => resolveGoal(defs, { pattern:base.pattern(p), name:base.skill(p) },false,p)
  return { pattern: (p: Problem) => goal(p).pattern, skill: (p: Problem) => goal(p).name }
}

export function validateDefinitions(defs: Definition[]) {
  const ids = new Set<string>()
  function check(items: Label[]) {
    const names = new Set<string>()
    for (const item of items) {
      for (const id of [item.id,...item.redirects ?? []]) {
        if (ids.has(id)) throw Error('Duplicate classification ID: ' + id)
        ids.add(id)
      }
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
