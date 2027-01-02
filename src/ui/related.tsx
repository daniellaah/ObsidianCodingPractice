import { useState } from 'react'
import { Plus } from 'lucide-react'
import type CodingPlugin from '../main'
import { displayTitle, type Problem } from '../model'
import { mastery } from '../mastery'
import { relatedProblems } from '../related'
import { MasteryIcon, masteryLabels } from './mastery'
import { Variants } from './variants'
import { Button } from './controls'

export function Related({ plugin, problem, previous = false }: {
  plugin: CodingPlugin; problem: Problem; previous?: boolean
}) {
  const [open, setOpen] = useState(false)
  const { t, folder } = plugin
  if (plugin.config.hideHints) return null
  const label = t('Add to today’s practice queue', '加入今日练习队列')
  const day = plugin.day()
  const rows = open ? relatedProblems(problem.id, plugin.problems(), plugin.patternLocation?.mode ?? 'interview', plugin.patternDefinitions)
    .filter(({ problem: p }) => !plugin.queueStatus(p) && !plugin.identities.blockedPaths(p.id).length).slice(0, 3) : []
  return <details className="cp-related" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{previous && '#' + problem.number + ' · '}{t('Similar problems','相似题')}</summary>
    {open && <Variants plugin={plugin} visible={new Set([problem.id])}/>}
    {open && !rows.length && <p>{t('No other eligible problems in this sub-pattern.', '相同子分类暂无可加入的题目。')}</p>}
    {rows.map(({ problem: p, shared }) => <div className="cp-related-row" key={p.id}>
      <MasteryIcon level={mastery(p)} labels={masteryLabels(t)}/>
      <div><a className="internal-link" href={p.path} onClick={e => {
        e.preventDefault()
        plugin.run(() => plugin.openNote(p, true))
      }}>{displayTitle(p)}</a><small>{shared.join(' · ')}</small></div>
      <Button variant="ghost" title={label} aria-label={label + ' · ' + displayTitle(p)}
        onClick={e => { if (e.detail < 2) plugin.run(() => plugin.addBatchToQueue([p.id], day, folder)) }}>
        <Plus aria-hidden="true"/>
      </Button>
    </div>)}
  </details>
}
