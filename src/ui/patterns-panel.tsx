import { useMemo, useState } from 'react'
import { CheckCircle2, ChevronRight, Circle, Search } from 'lucide-react'
import type CodingPlugin from '../main'
import { displayTitle, type Problem } from '../model'
import { groupProblems, searchGroups, type Grouping, type Section } from '../patterns/groups'
import { openManager } from './pattern-manager'
import { generateDialog } from './pattern-dialog'
import { pagePath } from '../patterns/pages'
import { Button, Input, Progress } from './controls'

const practiced = ({ problems }: Section) => problems.filter(p => p.attempts.length).length

export function PatternsPanel({ plugin, active }: { plugin: CodingPlugin; active: boolean }) {
  const [mode, setMode] = useState<Grouping>(plugin.patternLocation?.mode ?? 'interview')
  const [, redraw] = useState(0)
  const [query, setQuery] = useState('')
  const [selected, select] = useState('')
  const [expanded, expand] = useState<Record<string, boolean>>({})
  const problems = active ? plugin.problems() : undefined
  const groups = useMemo(() => problems ? groupProblems(problems, mode, plugin.patternDefinitions) : [], [problems, mode, plugin.patternDefinitions])
  const visible = useMemo(() => searchGroups(groups, query), [groups, query])
  const current = visible.find(g => g.name === selected) ?? visible[0]
  if (!active) return null
  let path = ''
  try {
    if (current && plugin.patternLocation) path = pagePath(plugin.patternLocation.dir, current.name)
  } catch { /* Invalid names are reported during preview. */ }
  function link(p: Problem) {
    const done = !!p.attempts.length
    return <a className="cp-pattern-link internal-link" key={p.id} href={p.path} onClick={event => {
      event.preventDefault()
      plugin.run(() => plugin.openNote(p, event.ctrlKey || event.metaKey))
    }}>
      {done ? <CheckCircle2 size={15} aria-label="Practiced"/> : <Circle size={15} aria-label="Unpracticed"/>}
      {displayTitle(p)}
    </a>
  }
  return <section className="cp-patterns" aria-label="Patterns">
    <header><h2>Patterns</h2>
      <div className="cp-search"><Search size={15} aria-hidden="true"/>
        <Input type="search" aria-label="Search patterns or problems" placeholder="Search patterns or problems"
          value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQuery('') }}/>
      </div>
      <select aria-label="Group by" value={mode} onChange={e => setMode(e.target.value as Grouping)}>
        <option value="interview">Interview groups</option><option value="notes">Note classifications</option>
      </select>
      <Button onClick={() => generateDialog(plugin, mode, () => redraw(n => n + 1))}>Generate notes</Button>
      <Button onClick={() => openManager(plugin, current?.name, name => { select(name); setQuery('') })}>Manage</Button>
    </header>
    {!current ? <div role="status" className="cp-empty">{!groups.length ? 'Import problems from the LeetCode tab to start exploring patterns.'
      : <>No matches. <Button onClick={() => setQuery('')}>Clear search</Button></>}</div> :
      <div className="cp-pattern-layout">
        <nav aria-label="Choose a pattern">
          {visible.map(g => <Button key={g.name} variant="ghost" aria-pressed={current.name === g.name} onClick={() => select(g.name)}>
            {g.name}<small>{practiced(g)}/{g.problems.length}</small>
          </Button>)}
        </nav>
        <select aria-label="Pattern" value={current.name} onChange={e => select(e.target.value)}>
          {visible.map(g => <option key={g.name}>{g.name}</option>)}
        </select>
        <article key={current.name}>
          <div className="cp-pattern-heading"><h3>{current.name}</h3>
            {path && plugin.app.vault.getFileByPath(path) && <Button onClick={() => plugin.run(() => plugin.openNote({ path }))}>Open note</Button>}
          </div>
          <div className="cp-pattern-stats" role="status">
            <span>{mode === 'interview' ? 'Interview groups' : 'Note classifications'} · {current.sections.length} sub-patterns</span>
            {practiced(current)} of {current.problems.length} practiced
            <Progress aria-label="Pattern progress" value={current.problems.length ? 100 * practiced(current) / current.problems.length : 0}/>
          </div>
          {!current.sections.length && <p className="cp-muted">Choose Manage to create your first sub-pattern.</p>}
          {current.sections.map((s, i) => {
            const id = JSON.stringify([mode, current.name, s.name, query])
            const open = expanded[id] ?? (!!query.trim() || i === 0)
            return <div key={s.name} className="cp-pattern-section">
              <Button variant="ghost" aria-expanded={open} onClick={() => expand(prev => ({ ...prev, [id]: !open }))}>
                <ChevronRight size={15} aria-hidden="true"/>{s.name}<small>{practiced(s)}/{s.problems.length}</small>
              </Button>
              {open && (s.matches ?? s.problems).map(link)}
              {open && !s.problems.length && <p className="cp-muted">No problems assigned yet.</p>}
            </div>
          })}
        </article>
      </div>}
  </section>
}
