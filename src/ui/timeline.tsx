import type CodingPlugin from '../main'
import type { Problem } from '../model'
import { causeLabel, outcomeLabel, ratingLabel } from '../strings'
import { durationLabel } from '../practice-session'
import { Button } from './controls'

export function Timeline({ plugin, problem }: { plugin: CodingPlugin; problem: Problem }) {
  const { t } = plugin
  if (!problem.attempts.length) return null
  async function reviewNote() {
    const leaf = await plugin.openNote(problem, true)
    const file = plugin.app.vault.getFileByPath(problem.path)
    if (!leaf || !file) return
    const heading = plugin.app.metadataCache.getFileCache(file)?.headings?.find(h => h.heading === 'History')
    if (heading) leaf.setEphemeralState({ line: heading.position.start.line })
  }
  return <details className="cp-timeline" key={problem.path}>
    <summary>{t('Practice history', '练习时间线')} · {problem.attempts.length}</summary>
    <ol>
      {[...problem.attempts].reverse().map((a, i) => <li key={i}>
        <time>{a.date} {a.time}</time>
        <strong>{ratingLabel(a.rating, t)}</strong>
        {a.seconds && <span>{durationLabel(a.seconds)}</span>}
        {a.outcome && <small>{outcomeLabel(a.outcome, t)}</small>}
        {a.cause && <small>{causeLabel(a.cause, t)}</small>}
        {!a.scheduled && <small>{t('Backfill','补录')}</small>}
      </li>)}
    </ol>
    <Button variant="ghost" onClick={() => plugin.run(reviewNote)}>{t('Review notes','查看复盘笔记')}</Button>
  </details>
}
