import catalog from '../../catalog/problems.json'
import type { Goal } from '../model'
import { Badge } from './controls'

// Bundled compound labels are still one saved goal and one filter option.
// Keep user-defined names such as "Divide & Conquer" intact.
const compoundLabels = new Map<string, Set<string>>()
for (const entry of catalog) {
  const parent = entry.patterns[0]
  const names = compoundLabels.get(parent) ?? new Set<string>()
  for (const name of entry.subpatterns) if (name.includes(' & ')) names.add(name)
  compoundLabels.set(parent, names)
}

export function SubpatternPills({ goals }: { goals: readonly Goal[] }) {
  if (!goals.length) return <>—</>
  const parts = goals.flatMap(({ pattern, name }) =>
    compoundLabels.get(pattern)?.has(name) ? name.split(/,\s*| & /) : [name])
  return <span className="cp-subpatterns">{[...new Set(parts)].map(part =>
    <Badge key={part} className="cp-subpattern-pill">{part}</Badge>)}</span>
}
