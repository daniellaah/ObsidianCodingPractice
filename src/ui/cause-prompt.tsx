import { useState } from 'react'
import type CodingPlugin from '../main'
import { CAUSES, type Cause, type Problem } from '../model'
import { causeLabel } from '../strings'
import { Button } from './controls'

export function CausePrompt({ plugin, problem, save }: {
  plugin: CodingPlugin; problem: Problem; save: (cause: Cause) => Promise<void>
}) {
  const { t } = plugin
  const [busy, setBusy] = useState(false)
  const [closed, close] = useState(false)
  if (closed) return null
  function choose(cause: Cause) {
    if (busy) return
    setBusy(true)
    plugin.run(async () => {
      try { await save(cause); close(true) }
      finally { setBusy(false) }
    })
  }
  const label = '#' + problem.number + ' · ' + t('What got in the way?', '上题卡在哪里？')
  return <div className="cp-causes" role="group" aria-label={label}>
    <span>{label}</span>
    {CAUSES.map(c => <Button key={c} disabled={busy} onClick={() => choose(c)}>{causeLabel(c, t)}</Button>)}
    <Button variant="ghost" disabled={busy} onClick={() => close(true)}>{t('Skip','跳过')}</Button>
  </div>
}
