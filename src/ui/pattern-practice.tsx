import { useState } from 'react'
import { Notice } from 'obsidian'
import { Plus } from 'lucide-react'
import type CodingPlugin from '../main'
import { mastery, type Mastery } from '../mastery'
import { displayTitle, lastPracticed } from '../model'
import type { Pattern } from '../patterns/groups'
import { Button } from './controls'
import { MasteryIcon, masteryLabels } from './mastery'

const priority: Record<Mastery, number> = { weak: 0, learning: 1, new: 2, familiar: 3, mastered: 4 }

export function PatternPractice({ plugin, pattern }: { plugin: CodingPlugin; pattern: Pattern }) {
  const { t, folder } = plugin
  const day = plugin.day()
  const [section, setSection] = useState('')
  const [selected, select] = useState<Set<string> | null>(null)
  const [busy, setBusy] = useState(false)
  const labels = masteryLabels(t)
  const target = pattern.sections.find(s => s.name === section)
  const sections = target ? [target] : pattern.sections
  const matches = sections.flatMap(s => s.matches ?? s.problems)
  const available = [...new Map(matches.map(p => [p.id, p])).values()]
    .filter(p => !plugin.queueStatus(p) && !plugin.identities.blockedPaths(p.id).length)
    .map(p => ({ p, level: mastery(p) }))
    .sort((a,b) => priority[a.level] - priority[b.level] ||
      lastPracticed(a.p).localeCompare(lastPracticed(b.p)) || a.p.number - b.p.number)
  const ids = available.map(({ p }) => p.id)
  const picks = selected ? ids.filter(id => selected.has(id)) : ids.slice(0, 3)
  function add() {
    if (busy || !picks.length) return
    setBusy(true)
    plugin.run(async () => {
      try {
        const added = await plugin.addBatchToQueue(picks, day, folder)
        select(null)
        new Notice(t('Added to today’s queue', '已加入今日练习队列') + ' · ' + added + ' / ' + picks.length)
      } finally { setBusy(false) }
    })
  }
  return <div className="cp-pattern-practice">
    <div className="cp-drill-actions">
      {pattern.sections.length > 1 && <select aria-label={t('Practice sub-pattern','专项练习范围')} value={target?.name ?? ''} disabled={busy}
        onChange={e => { setSection(e.target.value); select(null) }}>
        <option value="">{t('All sub-patterns','全部子分类')}</option>
        {pattern.sections.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
      </select>}
      <Button variant="default" disabled={busy || !picks.length} onClick={e => { if (e.detail < 2) add() }}
        title={t('Add to today’s queue, weak problems first','加入今日练习队列，薄弱题优先')}>
        <Plus aria-hidden="true"/>{selected ? t('Add selected','加入所选') : t('Targeted practice','专项练习')} · {picks.length}
      </Button>
      <Button disabled={busy || (!selected && !ids.length)} aria-expanded={!!selected}
        onClick={() => select(selected ? null : new Set())}>
        {selected ? t('Cancel','取消') : t('Select problems','批量选择')}
      </Button>
    </div>
    {!ids.length && <small role="status">{t('No more eligible problems today.', '今天没有可追加的题目。')}</small>}
    {selected && !!ids.length && <>
      <label><input type="checkbox" checked={picks.length === ids.length} disabled={busy}
        onChange={e => select(new Set(e.target.checked ? ids : []))}/>
        {t('Select all eligible','全选可加入题目')} · {ids.length}</label>
      <div className="cp-drill-options">
        {available.map(({ p, level }) => <label key={p.id}>
          <input type="checkbox" disabled={busy} checked={selected.has(p.id)} onChange={e => {
            const next = new Set(selected)
            if (e.target.checked) next.add(p.id)
            else next.delete(p.id)
            select(next)
          }}/>
          <MasteryIcon level={level} labels={labels}/>{displayTitle(p)}
        </label>)}
      </div>
    </>}
  </div>
}
