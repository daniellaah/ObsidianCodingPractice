import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type CodingPlugin from '../main'
import { LISTS } from '../problem-lists'
import { displayTitle, dailyLimits } from '../model'
import { Button, Input } from './controls'

export function PickProblems({ plugin, close, save }: {
  plugin: CodingPlugin; close: () => void; save: (count: number, day: string, ids: string[]) => Promise<void>
}) {
  const { t } = plugin
  const snapshot = useSyncExternalStore(plugin.subscribeQueue, () => plugin.today())
  const [quantity, setQuantity] = useState('1')
  const count = Number(quantity)
  const valid = Number.isSafeInteger(count) && count > 0
  const picks = useMemo(() => plugin.extraProblems(count), [plugin, snapshot, count])
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const { practiceScope: scope, newLimit, reviewLimit } = dailyLimits(plugin.config)
  const firstPass = plugin.config.studyMode === 'first-pass'
  const fresh = picks.filter(p => !p.attempts.some(a => a.scheduled)).length
  const status = !valid ? t('Enter a positive whole number.', '请输入大于零的整数。')
    : plugin.pending().length ? t('Finish the current queue first.', '当前队列还有待练题。')
    : firstPass && !newLimit ? t('The first-pass new problem limit is 0.', '首轮的每日新题上限为 0。')
    : plugin.config.studyMode === 'consolidate' && !reviewLimit
      ? t('The consolidation review limit is 0.', '薄弱巩固的每日复习题上限为 0。')
    : !newLimit && !reviewLimit ? t('Both problem types are disabled in daily rules.', '每日规则中的新题和复习题上限均为 0。')
    : !picks.length ? t('No eligible problems in this scope today.', '当前范围今天已无符合规则的题目。')
    : firstPass ? t(`Available: ${picks.length} · ${fresh} unrated · ${picks.length - fresh} previously rated`,
      `可加入 ${picks.length} 道 · 未正式评级 ${fresh} · 本轮重练 ${picks.length - fresh}`)
    : t(`Available: ${picks.length} · ${fresh} new · ${picks.length - fresh} reviews`,
      `可加入 ${picks.length} 道 · 新题 ${fresh} · 复习 ${picks.length - fresh}`)
  async function submit() {
    if (!valid || !picks.length || busy.current) return
    busy.current = true
    setSaving(true)
    try { await save(count, snapshot.day, picks.map(p => p.id)) }
    finally { busy.current = false; setSaving(false) }
  }
  return <form className="cp-add-form" onSubmit={e => { e.preventDefault(); plugin.run(submit) }}>
    <p className="cp-muted">{t('Active practice scope', '当前练习范围')} · {LISTS[scope]}</p>
    <label>{t('Number of problems', '追加题数')}<Input autoFocus type="number" min="1" step="1" value={quantity}
      onChange={e => setQuantity(e.target.value)} aria-invalid={!valid}/></label>
    <span role="status">{status}</span>
    {picks.length > 0 && <details className="cp-pick-preview"><summary>{t('Preview problems', '查看题目')}</summary>
      <ol>{picks.map(p => <li key={p.id}>{displayTitle(p)}</li>)}</ol></details>}
    <div className="cp-form-actions"><Button variant="ghost" onClick={close}>{t('Cancel', '取消')}</Button>
      <Button variant="default" type="submit" disabled={!picks.length || saving}>{t('Add ' + picks.length + ' to today', '加入今天（' + picks.length + '）')}</Button></div>
  </form>
}
