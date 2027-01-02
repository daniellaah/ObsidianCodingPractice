import type { Goal } from '../model'
import { Badge } from './controls'

export function SubpatternPills({ goals }: { goals: readonly Goal[] }) {
  if (!goals.length) return <>—</>
  const parts = goals.map(goal => goal.name)
  return <span className="cp-subpatterns">{[...new Set(parts)].map(part =>
    <Badge key={part} className="cp-subpattern-pill">{part}</Badge>)}</span>
}
