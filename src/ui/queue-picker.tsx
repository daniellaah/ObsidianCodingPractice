import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type CodingPlugin from '../main'
import { scopeLabel } from '../problem-lists'
import { displayTitle, trackRules, type Track } from '../model'
import { Button, Input } from './controls'

export function PickProblems({ plugin, close, save }: {
  plugin: CodingPlugin; close: () => void; save: (count: number, day: string, ids: string[], track: Track) => Promise<void>
}) {
  const { t } = plugin
  const snapshot = useSyncExternalStore(plugin.subscribeQueue, () => plugin.today())
  const tracks = new Set(plugin.problems().map(p => p.track))
  const [selection, select] = useState<Track>()
  const algorithm = trackRules(plugin.config, 'algorithm')
  const track = selection && tracks.has(selection) ? selection
    : tracks.has('ml') && (!tracks.has('algorithm') || (!algorithm.reviewLimit && !algorithm.newLimit)) ? 'ml' : 'algorithm'
  const [quantity, setQuantity] = useState('1')
  const count = Number(quantity)
  const valid = Number.isSafeInteger(count) && count > 0
  const picks = useMemo(() => plugin.extraProblems(count, track), [plugin, snapshot, count, track])
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const { practiceScope: scope, newLimit, reviewLimit } = trackRules(plugin.config, track)
  const firstPass = track === 'algorithm' && plugin.config.studyMode === 'first-pass'
  const fresh = picks.filter(p => !p.attempts.some(a => a.scheduled)).length
  const status = !valid ? t('Enter a positive whole number.', '请输入大于零的整数。')
    : plugin.pending().length ? t('Finish the current queue first.', '当前队列还有待练题。')
    : track === 'ml' && plugin.config.studyMode === 'first-pass' && plugin.config.pauseMl
      ? t('ML is paused for the first pass. Resume it in DSA settings.', '首轮期间已暂停 ML，可在 DSA 设置中恢复。')
    : firstPass && !newLimit ? t('The first-pass new problem limit is 0.', '首轮的每日新题上限为 0。')
    : track === 'algorithm' && plugin.config.studyMode === 'consolidate' && !reviewLimit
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
    try { await save(count, snapshot.day, picks.map(p => p.id), track) }
    finally { busy.current = false; setSaving(false) }
  }
  return <form className="cp-add-form" onSubmit={e => { e.preventDefault(); plugin.run(submit) }}>
    {tracks.size > 1 && <label>{t('Practice track', '练习方向')}<select disabled={saving} value={track}
      onChange={e => select(e.target.value as Track)}>
      <option value="algorithm">DSA</option><option value="ml">ML Coding</option>
    </select></label>}
    <p className="cp-muted">{t('Active practice scope', '当前练习范围')} · {scopeLabel(scope, t, track)}</p>
    <label>{t('Number of problems', '追加题数')}<Input autoFocus type="number" min="1" step="1" value={quantity}
      onChange={e => setQuantity(e.target.value)} aria-invalid={!valid}/></label>
    <span role="status">{status}</span>
    {picks.length > 0 && <details className="cp-pick-preview"><summary>{t('Preview problems', '查看题目')}</summary>
      <ol>{picks.map(p => <li key={p.id}>{displayTitle(p)}</li>)}</ol></details>}
    <div className="cp-form-actions"><Button variant="ghost" onClick={close}>{t('Cancel', '取消')}</Button>
      <Button variant="default" type="submit" disabled={!picks.length || saving}>{t('Add ' + picks.length + ' to today', '加入今天（' + picks.length + '）')}</Button></div>
  </form>
}
