import { Notice } from 'obsidian'
import type CodingPlugin from '../main'
import { displayTitle } from '../model'
import { queueStatusLabel } from '../strings'
import { variants } from '../variants'
import { Button } from './controls'

export function Variants({ plugin, visible }: { plugin: CodingPlugin; visible: Set<string> }) {
  const { t, folder } = plugin
  const rows = variants(plugin.problems(), visible)
  if (!rows.length) return null
  const day = plugin.day()
  return <details className="cp-variants">
    <summary>{t('Compare variants','对比练习')} · {rows.length}</summary>
    {rows.map(({ pair, en, zh }) => {
      const items = pair.map(p => {
        const status = plugin.queueStatus(p)
        const reason = status ? queueStatusLabel(status, t) : plugin.identities.blockedPaths(p.id).length
          ? t('Check identity','需检查题号') : ''
        return { p, reason }
      })
      const ids = items.filter(item => !item.reason).map(item => item.p.id)
      return <section key={pair[0].id}>
        {items.map(({ p, reason }) => <div key={p.id}>
          <a className="internal-link" href={p.path} onClick={e => {
            e.preventDefault()
            plugin.run(() => plugin.openNote(p, true))
          }}>{displayTitle(p)}</a>
          {reason && <small>{reason}</small>}
        </div>)}
        <p>{t(en, zh)}</p>
        <Button disabled={!ids.length} onClick={e => {
          if (e.detail < 2) plugin.run(async () => {
            const added = await plugin.addBatchToQueue(ids, day, folder)
            new Notice(t('Added to today’s queue','已加入今日练习队列') + ' · ' + added)
          })
        }}>{t('Add to today','加入今日队列')} · {ids.length}</Button>
      </section>
    })}
  </details>
}
