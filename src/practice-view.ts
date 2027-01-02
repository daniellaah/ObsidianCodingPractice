import { ItemView, Menu, setIcon, type ViewStateResult, type WorkspaceLeaf } from 'obsidian'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { RATINGS, awaitsFirstSchedule, daysBetween, displayTitle, review, type Outcome, type Problem, type Rating, type Today } from './model'
import type CodingPlugin from './main'
import { PracticeTabs, type PracticeTab } from './ui/practice-tabs'
import type { RatingReceipt } from './main'
import { ratingLabel, showReviewInterval } from './strings'
import { QueueHeading, SessionEnd } from './ui/queue-heading'
import { Related } from './ui/related'
import { CausePrompt } from './ui/cause-prompt'
import { PracticeCard } from './ui/practice-card'
import { Stopwatch } from './practice-session'
import { QueuePicker } from './queue-picker'

// Obsidian persists this type in saved layouts and bookmarks. Keep it stable across display-name changes.
export const PRACTICE_VIEW_TYPE = 'coding-practice-workbench'

/** Why a problem is in today's queue. The kind sets the text color. */
type Reason = { kind: 'new' | 'review' | 'overdue' | 'added' | 'awaiting'; text: string }

export class PracticeView extends ItemView {
  private currentEl!: HTMLElement
  private list!: HTMLElement
  private detailRoot?: Root
  private shellRoot?: Root
  private desk!: HTMLElement
  private tab: PracticeTab = 'practice'
  private selectedId = ''
  private selectionDay = ''
  private selectionFolder = ''
  private session?: { path: string; id: string; clock: Stopwatch; outcome?: Outcome }
  private focused = false
  private submitting = false
  private dragged = ''
  private openingNotes = new Map<string, Promise<void>>()
  /** The tab this view opens notes in, reused from one problem to the next. */
  private noteLeaf?: WorkspaceLeaf
  private lastReceipt?: RatingReceipt
  private feedbackRoot?: Root
  private receiptIndex = 0
  private ratingStatus!: HTMLElement
  private headerRoot?: Root
  private queueLabel?: HTMLElement

  constructor(leaf: WorkspaceLeaf, private plugin: CodingPlugin) { super(leaf) }

  override getViewType() { return PRACTICE_VIEW_TYPE }
  override getDisplayText() { return this.plugin.manifest.name }
  override getIcon() { return 'code-2' }

  override async onOpen() {
    const root = this.contentEl
    root.empty()
    root.addClass('cp-practice-view', 'cp-ui')
    // A click on empty space keeps focus inside the view, so the shortcuts keep working.
    root.tabIndex = -1
    this.shellRoot = createRoot(root.createDiv({ cls: 'cp-shell-host' }))
    const desk = this.desk = root.ownerDocument.createElement('div')
    desk.className = 'cp-desk cp-stack'
    // Keep the card first in keyboard order even in the two-column layout.
    this.headerRoot = createRoot(desk.createDiv({ cls: 'cp-queue-header' }))
    const cardColumn = desk.createDiv({ cls: 'cp-card-column' })
    const pane = cardColumn.createDiv({ cls: 'cp-pane' })
    this.currentEl = pane.createEl('section', { cls: 'cp-detail', attr: { tabindex: '-1' } })
    this.ratingStatus = cardColumn.createDiv({ cls: 'cp-rating-status', attr: { role: 'status' } })
    this.feedbackRoot = createRoot(cardColumn.createDiv({ cls: 'cp-feedback' }))
    const drawer = desk.createDiv({ cls: 'cp-queue-drawer' })
    // Queue rows take focus, not the list.
    this.list = drawer.createEl('section', { cls: 'cp-rail-list', attr: { tabindex: '-1' } })
    this.list.id = 'cp-queue-' + crypto.randomUUID()
    this.list.setAttribute('aria-labelledby', this.list.id + '-heading')
    this.detailRoot = createRoot(this.currentEl)
    this.registerDomEvent(root, 'keydown', event => this.keys(event))
    this.render()
  }

  override async onClose() {
    for (const root of [this.headerRoot, this.detailRoot, this.shellRoot, this.feedbackRoot]) root?.unmount()
    this.headerRoot = this.detailRoot = this.shellRoot = this.feedbackRoot = undefined
  }

  private button(parent: HTMLElement, label: string, action: (event: MouseEvent) => Promise<unknown>, icon?: string) {
    const button = parent.createEl('button', { cls: 'cp-button', attr: { 'data-variant': 'outline' } })
    if (icon) setIcon(button, icon)
    button.appendText(label)
    button.addEventListener('click', event => this.plugin.run(() => action(event)))
    return button
  }

  /** Why a pending problem is on today's list. */
  private reason(p: Problem, plan: Today, day: string): Reason {
    const { t } = this.plugin
    if (awaitsFirstSchedule(p)) return { kind: 'awaiting', text: t('Awaiting first schedule', '待首次排期') }
    if (this.plugin.config.studyMode === 'sprint' && plan.due.some(item => item.id === p.id))
      return { kind: 'review', text: t('Sprint', '冲刺') }
    if (plan.fresh.some(item => item.id === p.id) && p.attempts.some(a => a.scheduled))
      return { kind: 'review', text: t('New round', '本轮重练') }
    if (plan.fresh.some(item => item.id === p.id)) return { kind: 'new', text: t('New', '新题') }
    // A due problem says so even when it was added by hand.
    const next = review(p.attempts).nextReview
    if (!next || next > day) return { kind: 'added', text: t('Added', '手动加入') }
    const late = daysBetween(next, day)
    return late > 0 ? { kind: 'overdue', text: t(`${late}d overdue`, `逾期 ${late} 天`) } : { kind: 'review', text: t('Review', '复习') }
  }

  /** What can be done with one problem, for a right-click on its row. */
  private problemMenu(event: MouseEvent, p: Problem, open: (tab: boolean) => Promise<unknown>) {
    event.preventDefault()
    event.stopPropagation()
    const { plugin } = this, { t } = plugin
    const at = plugin.pending().findIndex(item => item.id === p.id)
    const menu = new Menu()
    const item = (title: string, icon: string, action: () => Promise<unknown>) =>
      menu.addItem(entry => entry.setTitle(title).setIcon(icon).onClick(() => plugin.run(action)))
    item(t('Open note', '打开笔记'), 'file-text', () => open(false))
    item(t('Open in new tab', '在新标签页打开'), 'file-plus', () => open(true))
    if (p.url) item(t('Open original problem', '打开原题'), 'arrow-up-right', async () => this.contentEl.ownerDocument.defaultView?.open(p.url!, '_blank', 'noopener,noreferrer'))
    item(t('Copy practice prompt', '复制练习提示词'), 'copy', () => plugin.copy(p))
    menu.addSeparator()
    const pending = plugin.pending()
    if (at > 0) item(t('Move up · Alt + ↑', '上移 · Alt + ↑'), 'arrow-up', () => plugin.move(p.id, pending[at - 1].id))
    if (at >= 0 && at + 1 < pending.length) item(t('Move down · Alt + ↓', '下移 · Alt + ↓'), 'arrow-down', () => plugin.move(p.id, pending[at + 1].id))
    if (at > 0) item(t('Move to top', '移到最前'), 'arrow-up-to-line', () => plugin.moveToTop(p.id))
    if (at >= 0) item(t('Skip today', '今天跳过'), 'forward', () => plugin.skipWithUndo(p))
    else if (!plugin.queueStatus(p)) item(t('Add to today', '加入今天'), 'calendar-plus', () => plugin.addToQueue(p.id))
    item(p.suspended ? t('Resume reviews', '恢复复习') : t('Suspend reviews', '暂停复习'), p.suspended ? 'play' : 'pause', () => plugin.suspend(p))
    menu.showAtMouseEvent(event)
  }

  override getState() { return { ...super.getState(), tab: this.tab } }


  override async setState(state: unknown, result: ViewStateResult) {
    if (state && typeof state === 'object' && 'tab' in state) {
      if (state.tab === 'practice' || state.tab === 'leetcode' || state.tab === 'patterns' || state.tab === 'activity') this.tab = state.tab
    }
    await super.setState(state, result)
    if (this.list) this.render()
  }

  currentProblem() { return this.plugin.problems().find(p => p.id === this.selectedId) }
  private renderShell() {
    this.shellRoot?.render(createElement(PracticeTabs, { plugin: this.plugin, desk: this.desk, tab: this.tab, change: tab => this.showTab(tab) }))
  }

  showTab(tab: PracticeTab) {
    this.tab = tab
    if (tab === 'practice') {
      this.render()
    } else this.renderShell()
    this.app.workspace.requestSaveLayout()
  }

  isPracticeTab() { return this.tab === 'practice' }

  focusQueue() {
    if (!this.isPracticeTab()) {
      this.contentEl.querySelector<HTMLElement>('.cp-navigation [aria-selected="true"]')?.focus()
      return
    }
    if (this.currentEl) this.currentEl.focus({ preventScroll: true })
    else this.contentEl.focus({ preventScroll: true })
  }

  private renderHeading() {
    const { plan, skipped } = this.plugin.today()
    const pending = this.plugin.pending().length
    if (!pending) this.focused = false
    this.desk.classList.toggle('cp-focused', this.focused)
    this.headerRoot?.render(createElement(QueueHeading, {
      focused: this.focused, toggle: () => {
        this.focused = !this.focused
        this.renderHeading()
        this.focusQueue()
      },
      t: this.plugin.t, pending, done: plan.done.length, skipped: skipped.length,
      queueId: this.list.id,
    }))
  }

  advanceAfterSkip(id: string, next?: Problem) {
    if (this.selectedId !== id) return
    this.selectedId = next?.id ?? ''
    this.plugin.rememberSelection(this.selectedId)
    this.app.workspace.requestSaveLayout()
  }

  /** After a rating the next pending problem is selected. */
  async submit(p: Problem, rating: Rating) {
    const pending = this.plugin.pending()
    if (this.submitting || this.selectedId !== p.id) return false
    const at = pending.findIndex(item => item.id === p.id)
    const successor = at < 0 ? undefined : pending[at + 1]
    this.submitting = true
    try {
      const session = this.session?.path === p.path && this.session.id === p.id ? this.session : undefined
      const seconds = session?.clock.seconds(), outcome = session?.outcome
      if (!await this.plugin.rate(p, rating, receipt => {
        this.receiptIndex++
        this.lastReceipt = receipt
      }, seconds || outcome ? { seconds: seconds || undefined, outcome } : undefined)) return false
      if (this.selectedId !== p.id || !this.desk.isConnected) return true
      // A hidden Electron window can stop delivering animation frames. The incoming card
      // animates in CSS; advancing a saved rating must only depend on queue state.
      const remaining = this.plugin.pending()
      this.selectedId = (remaining.find(item => item.id === successor?.id) ?? remaining[0])?.id ?? ''
      this.plugin.rememberSelection(this.selectedId)
      this.render()
      if (this.isPracticeTab() && this.contentEl.ownerDocument.hasFocus()) {
        // Keep focus on the card: the queue sits below it, and focusing a row would scroll the next problem away.
        const target = remaining.length ? undefined
          : this.currentEl.querySelector<HTMLElement>('.cp-session-end .cp-extra-practice, .cp-session-end [data-variant=default]')
        if (target) target.focus({ preventScroll: true })
        else this.focusQueue()
      }
      return true
    } finally {
      this.submitting = false
    }
  }

  choose(p: Problem, fromRow = false) {
    if (!this.plugin.pending().some(item => item.id === p.id)) return
    this.selectedId = p.id
    this.plugin.rememberSelection(p.id)
    this.app.workspace.requestSaveLayout()
    this.plugin.renderCurrent()
    const row = this.list.querySelector<HTMLElement>('[aria-current="true"]')
    if (fromRow && row) row.focus({ preventScroll: true })
    else this.focusQueue()
    // Bring the changed card into view.
    this.currentEl.closest('.cp-pane')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  renderCurrent() {
    if (!this.currentEl) return
    this.renderRatingStatus()
    const p = this.currentProblem()
    if (this.queueLabel) {
      const pending = this.plugin.pending()
      this.queueLabel.setText(this.plugin.t('Queue', '队列') + ' · ' + pending.length)
      this.queueLabel.parentElement?.toggleClass('cp-hidden', pending.length === 0)
    }
    if (p) {
      this.detailRoot?.render(this.drawProblem(p))
    } else {
      this.session = undefined
      const card = this.plugin.ready && !this.plugin.pending().length ? createElement(SessionEnd, {
        t: this.plugin.t, folder: this.plugin.folder, emptyLibrary: !this.plugin.problems().length, done: this.plugin.today().plan.done.length,
        skipped: this.plugin.today().skipped.length,
        pick: () => new QueuePicker(this.plugin).open(),
        add: () => this.plugin.run(() => this.plugin.importBuiltIn()), settings: () => this.plugin.openSettings(),
      }) : null
      this.detailRoot?.render(card)
    }
    for (const row of this.list?.querySelectorAll<HTMLElement>('[data-id]') ?? []) {
      const selected = row.dataset.id === this.selectedId
      row.setAttribute('aria-current', String(selected))
      row.toggleClass('is-on', selected)
    }
  }

  private renderRatingStatus() {
    const { t } = this.plugin
    const receipt = this.lastReceipt
    if (receipt && (receipt.day !== this.plugin.day() || !receipt.problem.path.startsWith(this.plugin.folder + '/'))) {
      this.lastReceipt = undefined
    }
    const last = this.lastReceipt
    this.feedbackRoot?.render(last && last.canUndo() ? createElement('div', { key: this.receiptIndex },
      last.saveCause && createElement(CausePrompt, { plugin: this.plugin, problem: last.problem, save: last.saveCause }),
      createElement(Related, { plugin: this.plugin, problem: last.problem, previous: true }),
    ) : null)
    const label = last ? [t('Rated ', '已评 ') + displayTitle(last.problem), ratingLabel(last.rating, t),
      showReviewInterval(this.plugin.config.studyMode) && t('review in ' + last.days + 'd', last.days + ' 天后复习'),
    ].filter(Boolean).join(' · ') : ''
    if (this.ratingStatus.textContent !== label) this.ratingStatus.setText(label)
  }

  private drawProblem(p: Problem) {
    if (this.session?.path !== p.path || this.session.id !== p.id)
      this.session = { path: p.path, id: p.id, clock: new Stopwatch() }
    const session = this.session
    return createElement(PracticeCard, { key: JSON.stringify([p.path, p.id]), clock: session.clock,
      outcome: session.outcome, mark: value => { session.outcome = value; this.renderCurrent() }, plugin: this.plugin, problem: p,
      rate: rating => this.plugin.run(() => this.submit(p, rating)),
      openNote: tab => this.plugin.run(() => this.revealNote(p, tab)),
    })
  }

  /** Show a problem's note: its open tab if there is one, else the tab this view last used, else a new tab.
   *  With `tab`, always a new tab. */
  private async revealNote(p: Problem, tab = false) {
    const pending = this.openingNotes.get(p.path)
    if (pending) return pending
    const ws = this.app.workspace
    if (!tab) {
      const matches = ws.getLeavesOfType('markdown').filter(leaf => leaf.getViewState().state?.file === p.path)
      const existing = matches.find(leaf => leaf.parent === this.leaf.parent)
        ?? matches.find(leaf => leaf.getRoot() === this.leaf.getRoot()) ?? matches[0]
      if (existing) {
        await ws.revealLeaf(existing)
        ws.setActiveLeaf(existing, { focus: true })
        return
      }
    }
    const last = this.noteLeaf
    const reuse = !tab && last && !last.getViewState().pinned
      && [...ws.getLeavesOfType('markdown'), ...ws.getLeavesOfType('empty')].includes(last) ? last : undefined
    const opening = (async () => {
      const leaf = await this.plugin.openNote(p, true, reuse)
      if (!leaf) return
      if (!tab) this.noteLeaf = leaf
      await ws.revealLeaf(leaf)
    })()
    this.openingNotes.set(p.path, opening)
    try { await opening } finally { this.openingNotes.delete(p.path) }
  }

  private keys(event: KeyboardEvent) {
    if (!this.isPracticeTab() || event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.shiftKey) return
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, select, [role=menu], [role=tablist], [contenteditable=true]')) return
    if (event.key === 'Escape' && this.focused) {
      this.focused = false
      this.renderHeading()
      this.focusQueue()
      event.preventDefault()
      return
    }
    if (event.key === 'Escape' && this.list.contains(target)) {
      this.currentEl.focus()
      event.preventDefault()
      return
    }
    const key = event.key.toLowerCase()
    const rowKey = ['j', 'k', 'arrowdown', 'arrowup'].includes(key)
    if (rowKey && target.closest('.cp-line')) {
      if (!this.list.contains(target)) return
      const rows = [...this.list.querySelectorAll<HTMLButtonElement>('.cp-queue .cp-line-select, .cp-completed[open] .cp-row-more')]
      const current = target.closest('.cp-line')?.querySelector<HTMLButtonElement>('button')
        ?? rows.find(row => row.getAttribute('aria-current') === 'true')
      const index = current ? rows.indexOf(current) : -1
      const delta = key === 'j' || key === 'arrowdown' ? 1 : -1
      const next = rows[index < 0 ? 0 : index + delta]
      if (event.altKey) {
        if (current?.closest('.cp-queue') && next?.closest('.cp-queue') && (key === 'arrowup' || key === 'arrowdown'))
          this.plugin.run(() => this.plugin.move(current.dataset.id!, next.dataset.id!))
      } else next?.focus()
      event.preventDefault()
      return
    }
    const pending = this.plugin.pending()
    const p = this.currentProblem()
    const index = pending.findIndex(item => item.path === p?.path)
    if (event.altKey) {
      if (key !== 'arrowup' && key !== 'arrowdown') return
      const to = index + (key === 'arrowup' ? -1 : 1)
      if (pending[index] && pending[to]) this.plugin.run(() => this.plugin.move(pending[index].id, pending[to].id))
    } else if (['j', 'k', 'arrowdown', 'arrowup'].includes(key)) {
      const down = key === 'j' || key === 'arrowdown'
      const position = index < 0 ? (down ? 0 : pending.length - 1) : Math.max(0, Math.min(pending.length - 1, index + (down ? 1 : -1)))
      if (pending[position]) this.choose(pending[position])
    } else if (key === 'enter' && p && !target.closest('button, a, [role=button], summary')) this.plugin.run(() => this.revealNote(p))
    else if (key === 'c' && p) this.plugin.run(() => this.plugin.copy(p))
    else if (key.length === 1 && '1234'.includes(key) && p) { if (!event.repeat) this.plugin.run(() => this.submit(p, RATINGS[Number(key) - 1])) }
    else if (key === 'o' && p?.url) this.contentEl.ownerDocument.defaultView?.open(p.url, '_blank', 'noopener,noreferrer')
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  private queueRow(parent: HTMLElement, p: Problem, reason?: Reason, done = false) {
    const row = parent.createDiv({ cls: 'cp-line', attr: { draggable: String(!done), 'data-row-id': p.id } })
    const difficulty = this.plugin.config.hideHints || p.difficulty === 'Unknown' ? '' : p.difficulty
    // The visible title, difficulty and reason name the button. An aria-label would also show a tooltip.
    const label = done ? row.createDiv({ cls: 'cp-line-label' })
      : row.createEl('button', { cls: 'cp-line-label cp-line-select', attr: { 'data-id': p.id } })
    setIcon(label.createSpan({ cls: done ? 'cp-done-mark' : 'cp-handle' }), done ? 'circle-check' : 'grip-vertical')
    label.createSpan({ cls: 'cp-line-name', text: displayTitle(p) })
    if (difficulty || reason) {
      const meta = label.createSpan({ cls: 'cp-line-meta' })
      if (difficulty) meta.createSpan({ cls: 'cp-badge cp-difficulty cp-difficulty-' + p.difficulty.toLowerCase(), text: difficulty })
      if (reason) meta.createSpan({ cls: 'cp-reason cp-reason-' + reason.kind, text: reason.text })
    }
    if (!done) label.onclick = () => this.choose(p, true)
    const menu = (event: MouseEvent) => this.problemMenu(event, p, tab => this.revealNote(p, tab))
    row.oncontextmenu = menu
    const more = row.createEl('button', { cls: 'cp-row-more', attr: { 'aria-label': this.plugin.t('Actions for ', '题目操作 · ') + displayTitle(p), 'aria-haspopup': 'menu' } })
    setIcon(more, 'ellipsis')
    more.title = this.plugin.t('Problem actions · Alt + ↑/↓ to reorder','题目操作 · Alt + ↑/↓ 调序')
    more.onclick = menu
    if (done) return
    row.ondragstart = event => { this.dragged = p.id; event.dataTransfer?.setData('text/plain', p.path); row.addClass('is-dragging') }
    row.ondragend = () => {
      this.dragged = ''
      row.removeClass('is-dragging')
      this.list.querySelectorAll('.is-target-before, .is-target-after').forEach(el => el.removeClass('is-target-before', 'is-target-after'))
    }
    row.ondragover = event => {
      if (!this.dragged || this.dragged === p.id) return
      event.preventDefault()
      // The line marks where the row lands: after the target when dragging down, before it when dragging up.
      const ids = this.plugin.pending().map(item => item.id)
      const after = ids.indexOf(this.dragged) < ids.indexOf(p.id)
      row.toggleClass('is-target-after', after)
      row.toggleClass('is-target-before', !after)
    }
    row.ondragleave = () => row.removeClass('is-target-before', 'is-target-after')
    row.ondrop = event => {
      if (!this.dragged) return
      event.preventDefault()
      event.stopPropagation()
      const id = this.dragged
      this.dragged = ''
      this.plugin.run(() => this.plugin.move(id, p.id))
    }
  }

  private queueGroup(cls: string, title: string, count: number, open: boolean) {
    const group = this.list.createEl('details', { cls: 'cp-done ' + cls })
    group.open = open
    const summary = group.createEl('summary')
    summary.createSpan({ text: title + ' · ' + count })
    setIcon(summary.createSpan({ cls: 'cp-group-chevron', attr: { 'aria-hidden': 'true' } }), 'chevron-down')
    return group
  }

  private queueSelection(day: string, folder: string, items: Problem[]) {
    if (this.selectionDay !== day || this.selectionFolder !== folder) {
      this.selectionDay = day
      this.selectionFolder = folder
      this.selectedId = items.find(item => item.id === this.plugin.resumeId())?.id ?? ''
    }
    const selected = items.find(item => item.id === this.selectedId)
    if (selected) return selected
    const first = items[0]
    this.selectedId = first?.id ?? ''
    this.plugin.rememberSelection(this.selectedId)
    return first
  }

  render() {
    const { t } = this.plugin
    this.renderShell()
    const active = this.contentEl.ownerDocument.activeElement
    const hadFocus = this.contentEl.contains(active)
    const focusedRowId = active?.closest<HTMLElement>('.cp-line')?.dataset.rowId
    const focusedControl = active?.closest('.cp-row-more') ? '.cp-row-more' : '.cp-line-select'
    const expanded = this.list.querySelector<HTMLDetailsElement>('.cp-completed')?.open ?? false
    const showSkipped = this.list.querySelector<HTMLDetailsElement>('.cp-skipped')?.open ?? false
    this.list.empty()
    if (!this.plugin.ready) return
    const { day, plan, skipped } = this.plugin.today()
    const items = this.plugin.pending()
    const folder = this.plugin.folder
    this.queueSelection(day, folder, items)

    const finished = plan.done.length
    this.renderHeading()

    const pick = this.list.createDiv({ cls: 'cp-queue-tools' })
    this.queueLabel = pick.createEl('h3')
    if (items.length) this.button(pick, t('Clear queue', '清空队列'), () => this.plugin.clearQueue(day, folder), 'list-x')
    const queue = this.list.createDiv({ cls: 'cp-queue' })
    for (const p of items) this.queueRow(queue, p, this.reason(p, plan, day))
    if (skipped.length) {
      const group = this.queueGroup('cp-skipped', t('Skipped today', '今天已跳过'), skipped.length, showSkipped)
      for (const p of skipped) {
        const row = group.createDiv({ cls: 'cp-restorable' })
        row.createSpan({ cls: 'cp-line-name', text: displayTitle(p), attr: { title: displayTitle(p) } })
        this.button(row, t('Restore', '恢复'), () => this.plugin.undoSkip(p.id, day, folder))
      }
    }
    if (finished) {
      const done = this.queueGroup('cp-completed', t('Done', '已完成'), finished, expanded)
      for (const p of plan.done) this.queueRow(done, p, undefined, true)
    }

    this.renderCurrent()
    // Redrawing removes the focused row or button. Typing in the note box keeps its focus.
    if (hadFocus && !this.contentEl.contains(this.contentEl.ownerDocument.activeElement)) {
      const row = focusedRowId && this.list.querySelector<HTMLElement>('[data-row-id="' + CSS.escape(focusedRowId) + '"] ' + focusedControl)
      if (row && !row.closest('details:not([open])')) row.focus({ preventScroll: true })
      else this.focusQueue()
    }
  }
}
