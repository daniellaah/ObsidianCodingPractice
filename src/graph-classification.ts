import catalog from '../catalog/problems.json'
import type { Goal } from './model'

// Only replace previously shipped graph labels on their original problems.
// Keep user-defined goals, including identically named ones under other parents.
const oldDefaults = new Map<string, readonly string[]>()
function previous(labels: string[], numbers: number[]) {
  for (const number of numbers) oldDefaults.set('leetcode:' + number, labels)
}
previous(['BFS shortest path'], [127, 752])
previous(['DFS reachability & components'], [130, 133, 399, 417, 463, 695])
previous(['DFS reachability & components', 'Disjoint set union (DSU)'], [200, 261, 323])
previous(['Topological sort', 'DFS cycle detection'], [207])
previous(['Topological sort'], [210, 269, 1462, 2392])
previous(['Multi-source BFS'], [286, 994])
previous(['Tree diameter distance sweeps'], [310])
previous(['Euler trails'], [332])
previous(['Disjoint set union (DSU)'], [684, 721, 2709])
previous(["Dijkstra's algorithm"], [743, 778])
previous(['Bounded-edge shortest-path relaxation'], [787])
previous(['Ordering & degree checks'], [953, 997])
previous(['Minimum spanning trees'], [1489, 1584])
previous(["Dijkstra's algorithm", "Disjoint set union (DSU)"], [1631])

const replacements = new Map(catalog.filter(row => oldDefaults.has(row.problem_id)).map(row => [row.problem_id, row]))
const isGraph = (value: string) => value === 'Graphs' || value === 'Advanced Graphs' || value === 'Graph'

export function graphClassification(id: string, notePatterns: string[], noteGoals: Goal[]) {
  if (!notePatterns.some(isGraph) && !noteGoals.some(goal => isGraph(goal.pattern))) {
    return { patterns: notePatterns, goals: noteGoals }
  }
  const entry = replacements.get(id)
  const parent = entry?.patterns[0] ?? 'Graph'
  const patterns = [...new Set(notePatterns.map(value => isGraph(value) ? parent : value))]
  const goals = noteGoals.map(goal => isGraph(goal.pattern) ? { ...goal, pattern: parent } : goal)
  const previousNames = oldDefaults.get(id)
  if (!entry || !previousNames || !previousNames.every(name =>
    noteGoals.some(goal => isGraph(goal.pattern) && goal.name === name))) return { patterns, goals }

  const retained = goals.filter((_, index) => {
    const goal = noteGoals[index]
    return !isGraph(goal.pattern) || !previousNames.includes(goal.name)
  })
  const reviewed = entry.subpatterns.filter(name => !retained.some(goal => goal.pattern === parent && goal.name === name))
  return { patterns, goals: [...reviewed.map(name => ({ pattern: parent, name })), ...retained] }
}
