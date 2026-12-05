import catalog from '../../catalog/problems.json'
import { Badge } from './controls'

// Bundled compound labels are still one saved goal and one filter option.
// Keep user-defined names such as "Divide & Conquer" intact.
const compoundLabels = new Set(catalog.flatMap(row => row.subpatterns.filter(name => name.includes(' & '))))

export function SubpatternPills({ names }: { names: string[] }) {
  if (!names.length) return <>—</>
  return <span className="cp-subpatterns">{names.map(name => {
    const parts = compoundLabels.has(name) ? name.split(/,\s*| & /) : [name]
    return parts.map((part, index) => <Badge key={name + ':' + index} className="cp-subpattern-pill">{part}</Badge>)
  })}</span>
}
