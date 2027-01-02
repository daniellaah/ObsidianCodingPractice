import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { ArrowUpRight, Check, Copy, FileText, Sparkles } from 'lucide-react'
import { Keymap, Notice, setTooltip } from 'obsidian'
import type CodingPlugin from '../main'
import { displayTitle, type Outcome, OUTCOMES, RATINGS, reviewAfter, type Problem, type Rating } from '../model'
import { outcomeLabel, ratingDescription, ratingLabel, relativeDay, showReviewInterval, type Translate } from '../strings'
import { displayGrouping } from '../patterns/names'
import { heat, interviewEntry } from '../interview'
import { Stopwatch, durationLabel } from '../practice-session'
import { Related } from './related'
import { Timeline } from './timeline'
import { Badge, Button } from './controls'

export function ProblemLink({ url, label, compact }: { url: string; label: string; compact?: boolean }) {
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
  return <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}
    className={compact ? 'cp-source-link' : 'cp-platform-link'}
    onPointerDown={e => { press.current = { x: e.clientX, y: e.clientY, dragged: false, controlMenu: false } }}
    onPointerMove={e => {
      if (e.buttons && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) >= 4) press.current.dragged = true
    }}
    onDragStart={e => { press.current.dragged = true; e.preventDefault() }}
    onContextMenu={e => {
      // On macOS a Control-click produces a context menu instead of a click.
      if (e.ctrlKey && e.button === 0) {
        e.preventDefault()
        e.stopPropagation()
        press.current.controlMenu = true
      }
    }}
    onMouseUp={e => {
      if (e.button === 0 && press.current.controlMenu && !press.current.dragged && e.detail <= 1) open(e.currentTarget)
    }}
    onClick={activate} onAuxClick={activate}>{!compact && 'LeetCode'}<ArrowUpRight size={compact ? 16 : 13} aria-hidden="true"/></a>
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

function PracticeTimer({ t, clock }: { t: Translate; clock?: Stopwatch }) {
  const [watch] = useState(() => clock ?? new Stopwatch())
  const [, redraw] = useState(0)
  const running = watch.running
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => redraw(n => n + 1), 1000)
    return () => window.clearInterval(timer)
  }, [running])
  return <div className="cp-toolbar cp-stopwatch">
    <span role="timer">{durationLabel(watch.seconds())}</span>
    <Button variant="ghost" onClick={() => { watch.toggle(); redraw(n => n + 1) }}>
      {running ? t('Pause', '暂停') : t('Start timer', '开始计时')}</Button>
    <Button variant="ghost" onClick={() => { watch.reset(); redraw(n => n + 1) }}>{t('Reset', '重置')}</Button>
  </div>
}

export function PracticeCard({ plugin, problem, openNote, rate, clock, outcome, mark }: {
  outcome?: Outcome; mark?: (value?: Outcome) => void
  clock?: Stopwatch
  plugin: CodingPlugin; problem: Problem; openNote: (newTab: boolean) => void; rate: (rating: Rating) => void
}) {
  const { t, locks } = plugin
  const ratingLabelId = useId()
  const busy = useSyncExternalStore(locks.subscribe, () => locks.busy(problem.id))
  const day = plugin.day()
  const last = problem.attempts.filter(attempt => attempt.scheduled && attempt.date === day).at(-1)
  const copyPrompt = t('Copy practice prompt', '复制练习提示词')
  const { pattern, skill } = displayGrouping(plugin.config.practiceScope, plugin.patternDefinitions)
  const openNoteLabel = t('Open note', '打开笔记')
  return <>
    <div className="cp-card-face">
      <div className="cp-card-heading">
        <div className="cp-card-title-group">
          <h2 className="cp-title">{displayTitle(problem)}</h2>
          {problem.url && <CopyTitleButton title={problem.title} t={t}/>}
        </div>
        {!plugin.config.hideHints && problem.difficulty !== 'Unknown' && <Badge className={'cp-difficulty cp-difficulty-' + problem.difficulty.toLowerCase()}>{problem.difficulty}</Badge>}
      </div>
      <div className="cp-card-tags">
        {problem.url
          ? <ProblemLink url={problem.url}
            label={'LeetCode · ' + problem.title + t(', open problem externally', '，在外部浏览器打开原题')}/>
          : <Badge>LeetCode</Badge>}
        <div className="cp-title-actions">
          <Button variant="ghost" className="cp-card-icon" aria-label={openNoteLabel}
            ref={el => { if (el) setTooltip(el, openNoteLabel) }}
            onClick={e => openNote(Keymap.isModEvent(e.nativeEvent) === 'tab')}><FileText aria-hidden="true"/></Button>
          <Button variant="ghost" className="cp-card-icon cp-card-ai" aria-label={copyPrompt} aria-keyshortcuts="C"
            ref={el => { if (el) setTooltip(el, copyPrompt) }} onClick={() => plugin.run(() => plugin.copy(problem))}>
            <Sparkles aria-hidden="true"/>
          </Button>
        </div>
      </div>
      <PracticeTimer key={problem.id} t={t} clock={clock}/>
      {!plugin.config.hideHints && interviewEntry(problem) &&
        <details key={'hints-' + problem.id} className="cp-muted"><summary>{t('Study hints', '查看题型提示')}</summary>
          {pattern(problem)} · {skill(problem)} · {t('Companies', '公司数')} {heat(problem)}
        </details>}
      <Timeline plugin={plugin} problem={problem}/>
      <Related plugin={plugin} problem={problem}/>
    </div>
    <div className="cp-rating-bar" aria-busy={busy}>
      {last && <p className="cp-rated-today">{t('Rated today', '今天已评')} · {ratingLabel(last.rating,t)} · {t('Rating again adds a record.', '再次评级将追加一条记录。')}</p>}
      {mark && <div className="cp-outcomes" role="group" aria-label={t('Optional result','作答结果（可选）')}>
        <span>{t('Result (optional)', '作答结果（可选）')}</span>
        {OUTCOMES.map(value => <Button key={value} variant="ghost" disabled={busy} aria-pressed={outcome === value}
          onClick={() => mark(value === outcome ? undefined : value)}>{outcomeLabel(value, t)}</Button>)}
      </div>}
      <div className="cp-ratings" role="group" aria-label={t('Practice rating', '练习评级')}>{RATINGS.map((rating, i) => {
        const description = ratingDescription(rating, t)
        const labelId = ratingLabelId + '-' + rating
        // When this rating would bring the problem back, e.g. tomorrow or in 4 days.
        const due = showReviewInterval(plugin.config.studyMode) && reviewAfter(problem.attempts, day, rating).nextReview
        const next = due ? relativeDay(due, day, t) : ''
        return <Button key={rating} data-rating={rating} ref={el => { if (el) setTooltip(el, description) }}
          aria-labelledby={labelId} aria-description={description} disabled={busy} className="cp-rate" aria-keyshortcuts={String(i + 1)}
          onClick={e => { if (e.detail <= 1) rate(rating) }}>
          <span id={labelId} className="cp-rate-label">{ratingLabel(rating, t)}</span>
          {next && <span className="cp-rate-next">{next}</span>}
        </Button>
      })}</div>
    </div>
  </>
}
