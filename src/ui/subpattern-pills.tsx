import previousSubpatterns from '../../catalog/legacy-subpatterns.json'
import type { Goal } from '../model'
import { Badge } from './controls'

// Older compound labels can still appear on notes outside the reviewed list.
// Keep user-defined names such as "Divide & Conquer" intact.
const compoundLabels = new Map<string, Set<string>>()
for (const { parent, names: previousNames } of previousSubpatterns) {
  const names = compoundLabels.get(parent) ?? new Set<string>()
  for (const name of previousNames) if (name.includes(' & ')) names.add(name)
  compoundLabels.set(parent, names)
}

export function SubpatternPills({ goals }: { goals: readonly Goal[] }) {
  if (!goals.length) return <>—</>
  const parts = goals.flatMap(({ pattern, name }) =>
    compoundLabels.get(pattern)?.has(name) ? name.split(/,\s*| & /) : [name])
  return <span className="cp-subpatterns">{[...new Set(parts)].map(part =>
    <Badge key={part} className="cp-subpattern-pill">{part}</Badge>)}</span>
}
