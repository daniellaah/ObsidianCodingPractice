import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { Check, ClipboardList, Copy, FileText } from 'lucide-react'
import { Keymap, Notice, setTooltip } from 'obsidian'
import type CodingPlugin from '../main'
import { RATINGS, type Problem, type Rating } from '../model'
import { ratingDescription, ratingLabel, type Translate } from '../strings'
import { Badge, Button } from './controls'

function TitleLink({ title, url, label }: { title: string; url: string; label: string }) {
  const press = useRef({ x: 0, y: 0, dragged: false, controlMenu: false })
  function open(link: HTMLAnchorElement) {
    link.ownerDocument.defaultView?.open(url, '_blank', 'noopener,noreferrer')
  }
  function activate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 && event.button !== 1) return
    event.preventDefault()
    if (event.detail > 1 || (event.detail > 0 && (press.current.dragged || press.current.controlMenu))) return
    open(event.currentTarget)
  }
  return <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label}
    onPointerDown={e => { press.current = { x: e.clientX, y: e.clientY, dragged: false, controlMenu: false } }}
    onPointerMove={e => {
      if (e.buttons && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) >= 4) press.current.dragged = true
    }}
    onDragStart={e => { press.current.dragged = true; e.preventDefault() }}
    onContextMenu={e => {
      // On macOS a Control-click produces a context menu instead of a click.
      if (e.ctrlKey && e.button === 0) {
        e.preventDefault()
        press.current.controlMenu = true
      }
    }}
    onMouseUp={e => {
      if (e.button === 0 && press.current.controlMenu && !press.current.dragged && e.detail <= 1) open(e.currentTarget)
    }}
    onClick={activate} onAuxClick={activate}>{title}</a>
}

function CopyTitleButton({ title, t }: { title: string; t: Translate }) {
  const button = useRef<HTMLButtonElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [successCount, setSuccessCount] = useState(0)
  const labelId = useId()
  const label = t('Copy title', '复制标题')
  const copied = t('Title copied', '标题已复制')
  const tooltip = successCount ? copied : label
  useLayoutEffect(() => {
    if (button.current) setTooltip(button.current, tooltip)
  }, [tooltip])
  useLayoutEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(title)
    } catch {
      if (button.current) {
        window.clearTimeout(timer.current)
        setSuccessCount(0)
        new Notice(t('Could not copy title. Try again.', '标题复制失败，请重试。'))
      }
      return
    }
    // The keyed card may have been replaced while the clipboard write was pending.
    if (!button.current) return
    window.clearTimeout(timer.current)
    setSuccessCount(count => count + 1)
    timer.current = window.setTimeout(() => setSuccessCount(0), 1500)
  }

  return <>
    <Button variant="ghost" className="cp-card-copy" ref={button} aria-labelledby={labelId} onClick={() => void copy()}>
      <span className="cp-sr-only" id={labelId}>{label}</span>
      {successCount ? <Check aria-hidden="true"/> : <Copy aria-hidden="true"/>}
    </Button>
    <span className="cp-sr-only" role="status">{successCount > 0 && <span key={successCount}>{copied}</span>}</span>
  </>
}

export function PracticeCard({ plugin, problem, openNote, rate }: {
  plugin: CodingPlugin; problem: Problem; openNote: (newTab: boolean) => void; rate: (rating: Rating) => void
}) {
  const { t, locks } = plugin
  const ratingLabelId = useId()
  const busy = useSyncExternalStore(locks.subscribe, () => locks.busy(problem.id))
  const day = plugin.day()
  const last = problem.attempts.filter(attempt => attempt.scheduled && attempt.date === day).at(-1)
  const platform = { leetcode: 'LeetCode', fastprep: 'FastPrep', custom: t('Custom problem', '自建题目') }[problem.source]
  const copyPrompt = t('Copy practice prompt', '复制练习提示词')
  return <>
    <div className="cp-card-face">
      <div className="cp-card-source">
        <Badge>{platform}</Badge>
        {problem.number !== null && <Badge>#{problem.number}</Badge>}
      </div>
      {problem.url ? <div className="cp-linked-title">
        <h2 className="cp-title"><TitleLink url={problem.url} title={problem.title}
          label={problem.title + t(', open problem externally', '，在外部浏览器打开原题')}/></h2>
        <CopyTitleButton title={problem.title} t={t}/>
      </div> : <h2 className="cp-title">{problem.title}</h2>}
      <div className="cp-toolbar">
        <Button className="cp-card-primary" variant="default"
          onClick={e => openNote(Keymap.isModEvent(e.nativeEvent) === 'tab')}><FileText/>{t('Open note', '打开笔记')}</Button>
        <Button variant="ghost" className="cp-card-copy" aria-label={copyPrompt} aria-keyshortcuts="C"
          ref={el => { if (el) setTooltip(el, copyPrompt) }} onClick={() => plugin.run(() => plugin.copy(problem))}>
          <ClipboardList aria-hidden="true"/>
        </Button>
      </div>
    </div>
    <div className="cp-rating-bar" aria-busy={busy}>
      {last && <p className="cp-rated-today">{t('Rated today', '今天已评')} · {ratingLabel(last.rating,t)} · {t('Rating again adds a record.', '再次评级将追加一条记录。')}</p>}
      <div className="cp-ratings" role="group" aria-label={t('Practice rating', '练习评级')}>{RATINGS.map((rating, i) => {
        const description = ratingDescription(rating, t)
        const labelId = ratingLabelId + '-' + rating
        return <Button key={rating} data-rating={rating} ref={el => { if (el) setTooltip(el, description) }}
          aria-labelledby={labelId} aria-description={description} disabled={busy} className="cp-rate" aria-keyshortcuts={String(i + 1)}
          onClick={e => { if (e.detail <= 1) rate(rating) }}>
          <span id={labelId}>{ratingLabel(rating, t)}</span>
          <kbd aria-hidden="true">{i + 1}</kbd>
        </Button>
      })}</div>
    </div>
  </>
}
