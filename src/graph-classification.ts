import catalog from '../catalog/problems.json'
import type { Goal } from './model'

// Only replace previously shipped graph labels on their original problems.
// Keep user-defined goals, including identically named ones under other parents.
type Legacy = { parent: string; names: readonly string[] }
const oldDefaults = new Map<string, Legacy>()
function previous(parent: string, names: string[], numbers: number[]) {
  for (const number of numbers) oldDefaults.set('leetcode:' + number, { parent, names })
}
previous('Graphs', ['BFS shortest path'], [127, 752])
previous('Graphs', ['DFS reachability & components'], [130, 133, 399, 417, 463, 695])
previous('Graphs', ['DFS reachability & components', 'Disjoint set union (DSU)'], [200, 261, 323])
previous('Graphs', ['Topological sort', 'DFS cycle detection'], [207])
previous('Graphs', ['Topological sort'], [210, 1462])
previous('Advanced Graphs', ['Topological sort'], [269, 2392])
previous('Graphs', ['Multi-source BFS'], [286, 994])
previous('Graphs', ['Tree diameter distance sweeps'], [310])
previous('Advanced Graphs', ['Euler trails'], [332])
previous('Graphs', ['Disjoint set union (DSU)'], [684, 721])
previous('Advanced Graphs', ["Dijkstra's algorithm"], [743, 778])
previous('Advanced Graphs', ['Bounded-edge shortest-path relaxation'], [787])
previous('Graphs', ['Ordering & degree checks'], [953, 997])
previous('Advanced Graphs', ['Minimum spanning trees'], [1489, 1584])
previous('Advanced Graphs', ["Dijkstra's algorithm", "Disjoint set union (DSU)"], [1631])
previous('Advanced Graphs', ['Disjoint set union (DSU)'], [2709])

const catalogById = new Map(catalog.map(row => [row.problem_id, row]))
const parentAliases = new Map([
  ['Graphs', 'Graph'],
  ['Advanced Graphs', 'Graph'],
  ['Heap - Priority Queue', 'Heap / Priority Queue'],
  ['1-D Dynamic Programming', 'Dynamic Programming'],
  ['2-D Dynamic Programming', 'Dynamic Programming'],
  ['Trees', 'Tree'],
  ['Arrays & Hashing', 'Array & Hash'],
  ['Intervals', 'Interval'],
  ['Tries', 'Trie'],
])
const canonicalParent = (name: string) => parentAliases.get(name) ?? name

export function graphClassification(id: string, notePatterns: string[], noteGoals: Goal[]) {
  const legacy = oldDefaults.get(id)
  const entry = catalogById.get(id)
  const matched = legacy && entry && notePatterns.includes(legacy.parent) &&
    legacy.names.every(name => noteGoals.some(goal => goal.pattern === legacy.parent && goal.name === name))
  const retained = matched
    ? noteGoals.filter(goal => goal.pattern !== legacy.parent || !legacy.names.includes(goal.name))
    : noteGoals
  const goals: Goal[] = []
  for (const { pattern, name } of retained) {
    const parent = canonicalParent(pattern)
    if (!goals.some(goal => goal.pattern === parent && goal.name === name)) goals.push({ pattern: parent, name })
  }
  const patterns = new Set(notePatterns.map(name =>
    matched && name === legacy.parent ? entry.patterns[0] : canonicalParent(name)))
  if (matched) {
    // A personal goal on the old graph parent stays discoverable even if the problem moved to Trees.
    if (goals.some(goal => goal.pattern === 'Graph')) patterns.add('Graph')
    const reviewed = entry.subpatterns
      .filter(name => !goals.some(goal => goal.pattern === entry.patterns[0] && goal.name === name))
      .map(name => ({ pattern: entry.patterns[0], name }))
    return { patterns: [...patterns], goals: [...reviewed, ...goals] }
  }
  return { patterns: [...patterns], goals }
}
