import { ItemView, Menu, Platform, setIcon, type ViewStateResult, type WorkspaceLeaf } from 'obsidian'
import { createPortal } from 'react-dom'
import { createElement, Fragment } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { RATINGS, awaitsFirstSchedule, daysBetween, displayTitle, review, type Problem, type Rating, type Today } from './model'
import type CodingPlugin from './main'
import { PracticeTabs, type PracticeTab } from './ui/practice-tabs'
import type { RatingReceipt } from './main'
import { difficultyLabel, ratingLabel } from './strings'
import { QueueHeading, SessionEnd } from './ui/queue-heading'
import { PracticeCard } from './ui/practice-card'
import { QueuePicker } from './queue-picker'

// Obsidian persists this type in saved layouts and bookmarks. Keep it stable across display-name changes.
export const PRACTICE_VIEW_TYPE = 'coding-practice-workbench'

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
  private submitting = false
  private dragged = ''
  private openingNotes = new Map<string, Promise<void>>()
  /** The tab this view opens notes in, reused from one problem to the next. */
  private noteLeaf?: WorkspaceLeaf
  private lastReceipt?: RatingReceipt
  private ratingStatus!: HTMLElement
  private headerRoot?: Root
  private emptyQueueCard?: HTMLElement
  private wide = false
  private queueExpanded = false
  private get drawerOpen() { return this.queueExpanded && !this.wide }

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
    desk.className = 'cp-desk'
    const drawer = desk.createDiv({ cls: 'cp-queue-drawer' })
    this.headerRoot = createRoot(drawer.createDiv({ cls: 'cp-queue-header' }))
    this.list = drawer.createEl('section', { cls: 'cp-rail-list', attr: { tabindex: '0' } })
    this.list.id = 'cp-queue-' + crypto.randomUUID()
    this.list.hidden = true
    const backdrop = desk.createDiv({ cls: 'cp-queue-backdrop', attr: { 'aria-hidden': 'true' } })
    this.registerDomEvent(backdrop, 'click', () => this.closeQueue())
    const cardColumn = desk.createDiv({ cls: 'cp-card-column' })
    const pane = cardColumn.createDiv({ cls: 'cp-pane' })
    this.currentEl = pane.createEl('section', { cls: 'cp-detail', attr: { tabindex: '-1' } })
    this.ratingStatus = cardColumn.createDiv({ cls: 'cp-rating-status', attr: { role: 'status' } })
    this.detailRoot = createRoot(this.currentEl)
    this.registerDomEvent(root, 'keydown', event => this.keys(event))
    const observer = new ResizeObserver(() => this.syncQueueLayout())
    observer.observe(root)
    this.register(() => observer.disconnect())
    this.syncQueueLayout()
    this.render()
  }

  override async onClose() {
    for (const root of [this.headerRoot, this.detailRoot, this.shellRoot]) root?.unmount()
    this.headerRoot = this.detailRoot = this.shellRoot = undefined
  }

  private button(parent: HTMLElement, label: string, action: (event: MouseEvent) => Promise<unknown>) {
    const button = parent.createEl('button', { text: label, cls: 'cp-button', attr: { 'data-variant': 'outline' } })
    button.addEventListener('click', event => this.plugin.run(() => action(event)))
    return button
  }

  /** Why a pending problem is on today's list. */
  private reason(p: Problem, plan: Today, day: string) {
    const { t } = this.plugin
    if (awaitsFirstSchedule(p)) return t('Awaiting first schedule', '待首次排期')
    if (plan.fresh.some(item => item.id === p.id)) return t('New', '新题')
    // A due problem says so even when it was added by hand.
    const next = review(p.attempts).nextReview
    if (!next || next > day) return t('Added', '手动')
    const late = daysBetween(next, day)
    return late > 0 ? t(`${late}d overdue`, `逾期 ${late} 天`) : t('Due', '到期')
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
    if (state && typeof state === 'object') {
      if ('tab' in state && (state.tab === 'practice' || state.tab === 'library' || state.tab === 'activity')) this.tab = state.tab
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
    this.syncQueueLayout()
    if (this.drawerOpen) this.setQueueExpanded(false)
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
    const target = this.drawerOpen ? this.list : this.currentEl
    if (target) target.focus({ preventScroll: true })
    else this.contentEl.focus({ preventScroll: true })
  }

  syncQueueLayout() {
    if (!this.list || !this.contentEl.clientWidth) return
    const wide = !Platform.isMobile && this.contentEl.getBoundingClientRect().width >= 600
    const open = wide ? !this.plugin.queueColumnHidden : !this.wide && this.queueExpanded
    if (this.wide === wide && this.queueExpanded === open) return
    const focusInList = this.list.contains(this.contentEl.ownerDocument.activeElement)
    this.wide = wide
    this.setQueueExpanded(open)
    if (!open && focusInList) this.focusToggle()
  }

  private focusToggle() { this.desk.querySelector<HTMLElement>('.cp-queue-toggle')?.focus() }

  private setQueueExpanded(open: boolean) {
    if (open && !this.wide && !this.queueExpanded) {
      const completed = this.list.querySelector<HTMLDetailsElement>('.cp-completed')
      if (completed) completed.open = false
    }
    this.queueExpanded = open
    this.list.hidden = !open
    this.currentEl.inert = this.drawerOpen
    this.ratingStatus.inert = this.drawerOpen
    this.list.tabIndex = this.wide ? -1 : 0
    if (this.wide && open) this.list.setAttribute('aria-labelledby', this.list.id + '-heading')
    else this.list.removeAttribute('aria-labelledby')
    this.desk.toggleClass('cp-queue-expanded', this.drawerOpen)
    this.desk.toggleClass('cp-queue-column', this.wide && open)
    if (!this.plugin.ready) return
    this.renderHeading()
    this.renderCurrent()
  }

  private closeQueue() {
    this.setQueueExpanded(false)
    this.focusToggle()
  }

  private renderHeading() {
    const { plan, skipped } = this.plugin.today()
    this.headerRoot?.render(createElement(QueueHeading, {
      t: this.plugin.t, pending: this.plugin.pending().length, done: plan.done.length, skipped: skipped.length,
      expanded: this.queueExpanded, column: this.wide && this.queueExpanded,
      queueId: this.list.id, toggle: () => {
        if (this.wide) {
          this.plugin.setQueueColumnHidden(this.queueExpanded)
          this.focusToggle()
          return
        }
        if (this.drawerOpen) return this.closeQueue()
        this.setQueueExpanded(true)
        const target = this.list.querySelector<HTMLElement>('.cp-queue [aria-current=true]')
          ?? this.list.querySelector<HTMLElement>('.cp-queue .cp-line-select')
          ?? this.list.querySelector<HTMLElement>('.cp-completed summary') ?? this.list
        target.focus()
      },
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
      if (!await this.plugin.rate(p, rating, receipt => {
        this.lastReceipt = receipt
      })) return false
      if (this.selectedId !== p.id || !this.desk.isConnected) return true
      // A hidden Electron window can stop delivering animation frames. The incoming card
      // animates in CSS; advancing a saved rating must only depend on queue state.
      const remaining = this.plugin.pending()
      this.selectedId = (remaining.find(item => item.id === successor?.id) ?? remaining[0])?.id ?? ''
      this.plugin.rememberSelection(this.selectedId)
      this.render()
      if (this.isPracticeTab() && this.contentEl.ownerDocument.hasFocus()) {
        const target = remaining.length
          ? this.wide && this.queueExpanded && this.list.querySelector<HTMLElement>('.cp-queue [aria-current=true]')
          : (this.drawerOpen ? this.list : this.currentEl).querySelector<HTMLElement>('.cp-session-end .cp-extra-practice, .cp-session-end [data-variant=default]')
        if (target) target.focus()
        else this.focusQueue()
      }
      return true
    } finally {
      this.submitting = false
    }
  }

  choose(p: Problem, fromRow = false) {
    this.selectedId = p.id
    this.plugin.rememberSelection(this.plugin.pending().some(item => item.id === p.id) ? p.id : '')
    this.app.workspace.requestSaveLayout()
    this.plugin.renderCurrent()
    const row = this.list.querySelector<HTMLElement>('[aria-current="true"]')
    if (this.drawerOpen) this.setQueueExpanded(false)
    if (fromRow && !this.list.hidden && row) row.focus()
    else this.focusQueue()
    if (!this.list.hidden) row?.scrollIntoView({ block: 'nearest' })
  }

  renderCurrent() {
    if (!this.currentEl) return
    this.renderRatingStatus()
    const p = this.currentProblem()
    const emptyTarget = this.drawerOpen && this.emptyQueueCard
    if (p && !emptyTarget) {
      this.detailRoot?.render(this.drawProblem(p))
    } else {
      const card = this.plugin.ready && !this.plugin.pending().length ? createElement(SessionEnd, {
        t: this.plugin.t, folder: this.plugin.folder, emptyLibrary: !this.plugin.problems().length, done: this.plugin.today().plan.done.length,
        skipped: this.plugin.today().skipped.length,
        showSkipped: () => {
          if (this.wide) this.plugin.setQueueColumnHidden(false)
          else this.setQueueExpanded(true)
          const group = this.list.querySelector<HTMLDetailsElement>('.cp-skipped')
          if (group) { group.open = true; group.querySelector('button')?.focus() }
        },
        activity: () => this.showTab('activity'), pick: () => new QueuePicker(this.plugin).open(),
        add: () => this.plugin.run(() => this.plugin.importBuiltIn()), settings: () => this.plugin.openSettings(),
      }) : null
      this.detailRoot?.render(emptyTarget
        ? createElement(Fragment, null, p && this.drawProblem(p), createPortal(card, emptyTarget))
        : card)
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
    const label = last ? [t('Rated ', '已评 ') + displayTitle(last.problem), ratingLabel(last.rating,t),
      t('review in ' + last.days + 'd', last.days + ' 天后复习')].join(' · ') : ''
    if (this.ratingStatus.textContent !== label) this.ratingStatus.setText(label)
  }

  private drawProblem(p: Problem) {
    return createElement(PracticeCard, { key: p.path, plugin: this.plugin, problem: p,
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
    if (event.key === 'Escape' && this.queueExpanded) {
      if (this.drawerOpen) this.closeQueue()
      else if (this.list.contains(target)) this.currentEl.focus()
      else return
      event.preventDefault()
      return
    }
    const key = event.key.toLowerCase()
    const rowKey = ['j', 'k', 'arrowdown', 'arrowup'].includes(key)
    if (!event.altKey && target.closest('[aria-haspopup=menu]') && (key === 'arrowdown' || key === 'enter' || key === ' ')) return
    if (this.drawerOpen || (rowKey && target.closest('.cp-line'))) {
      if (!this.list.contains(target) || !rowKey) return
      const rows = [...this.list.querySelectorAll<HTMLButtonElement>('.cp-queue .cp-line-select, .cp-completed[open] .cp-line-select')]
      const current = target.closest('.cp-line')?.querySelector<HTMLButtonElement>('.cp-line-select')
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
    const items = [...pending, ...this.plugin.today().plan.done]
    const p = this.currentProblem()
    const index = items.findIndex(item => item.path === p?.path)
    if (event.altKey) {
      if (key !== 'arrowup' && key !== 'arrowdown') return
      const to = index + (key === 'arrowup' ? -1 : 1)
      if (pending[index] && pending[to]) this.plugin.run(() => this.plugin.move(pending[index].id, pending[to].id))
    } else if (['j', 'k', 'arrowdown', 'arrowup'].includes(key)) {
      const down = key === 'j' || key === 'arrowdown'
      const position = index < 0 ? (down ? 0 : items.length - 1) : Math.max(0, Math.min(items.length - 1, index + (down ? 1 : -1)))
      if (items[position]) this.choose(items[position])
    } else if (key === 'enter' && p && !target.closest('button, a, [role=button], summary')) this.plugin.run(() => this.revealNote(p))
    else if (key === 'c' && p) this.plugin.run(() => this.plugin.copy(p))
    else if (key.length === 1 && '1234'.includes(key) && p) { if (!event.repeat) this.plugin.run(() => this.submit(p, RATINGS[Number(key) - 1])) }
    else if (key === 'o' && p?.url) this.contentEl.ownerDocument.defaultView?.open(p.url, '_blank', 'noopener,noreferrer')
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  private queueRow(parent: HTMLElement, p: Problem, reason?: string, done = false) {
    const row = parent.createDiv({ cls: 'cp-line', attr: { draggable: String(!done) } })
    const difficulty = p.difficulty === 'Unknown' ? '' : difficultyLabel(p.difficulty, this.plugin.t)
    const select = row.createEl('button', { cls: 'cp-line-select', attr: { 'data-id': p.id,
      'aria-label': [displayTitle(p), difficulty, reason].filter(Boolean).join(' · ') } })
    setIcon(select.createSpan({ cls: done ? 'cp-done-mark' : 'cp-handle' }), done ? 'circle-check' : 'grip-vertical')
    select.createSpan({ cls: 'cp-line-name', text: displayTitle(p), attr: { title: displayTitle(p) } })
    if (difficulty || reason) {
      const meta = select.createSpan({ cls: 'cp-line-meta' })
      if (difficulty) meta.createSpan({ cls: 'cp-badge cp-difficulty cp-difficulty-' + p.difficulty.toLowerCase(), text: difficulty })
      if (reason) meta.createSpan({ cls: 'cp-reason', text: reason })
    }
    select.onclick = () => this.choose(p, true)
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

  private queueSelection(day: string, folder: string, items: Problem[], done: Problem[]) {
    if (this.selectionDay !== day || this.selectionFolder !== folder) {
      this.selectionDay = day
      this.selectionFolder = folder
      this.selectedId = items.find(item => item.id === this.plugin.resumeId())?.id ?? ''
    }
    const selected = items.find(item => item.id === this.selectedId) ?? done.find(item => item.id === this.selectedId)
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
    const focusedRowId = active?.closest<HTMLElement>('.cp-line-select')?.dataset.id
    const expanded = this.list.querySelector<HTMLDetailsElement>('.cp-completed')?.open ?? false
    const backlogOpen = this.list.querySelector<HTMLDetailsElement>('.cp-backlog')?.open ?? false
    const showSkipped = this.list.querySelector<HTMLDetailsElement>('.cp-skipped')?.open ?? false
    this.list.empty()
    if (!this.plugin.ready) return
    const { day, plan, skipped, dueCount, remainingDue } = this.plugin.today()
    const items = this.plugin.pending()
    const folder = this.plugin.folder
    this.queueSelection(day, folder, items, plan.done)
    this.list.setAttribute('aria-label', t('Practice queue', '练习队列'))

    const finished = plan.done.length
    this.renderHeading()

    const pick = this.list.createDiv({ cls: 'cp-queue-tools' })
    pick.createEl('h3', { text: t('Practice queue', '练习队列') })
    const queue = this.list.createDiv({ cls: 'cp-queue' })
    for (const p of items) this.queueRow(queue, p, this.reason(p, plan, day))
    this.emptyQueueCard = items.length ? undefined : queue.createDiv()
    if (remainingDue.length > 0) {
      const group = this.list.createEl('details', { cls: 'cp-backlog' })
      group.open = backlogOpen
      const remaining = remainingDue.length, scheduled = dueCount - remaining
      group.createEl('summary', { text: t(
        'Due in this scope ' + dueCount + ' · Queued ' + scheduled + ' · Remaining ' + remaining,
        '当前范围到期 ' + dueCount + ' · 已安排 ' + scheduled + ' · 其余 ' + remaining) })
      const skippedIds = new Set(skipped.map(item => item.id))
      for (const problem of remainingDue) {
        const row = group.createDiv({ cls: 'cp-restorable' })
        row.createSpan({ cls: 'cp-line-name', text: displayTitle(problem) })
        const isSkipped = skippedIds.has(problem.id)
        this.button(row, isSkipped ? t('Restore', '恢复') : t('Add', '加入'), () =>
          isSkipped ? this.plugin.undoSkip(problem.id, day, folder) : this.plugin.addToQueue(problem.id))
      }
    }
    if (skipped.length) {
      const group = this.list.createEl('details', { cls: 'cp-done cp-skipped' })
      group.open = showSkipped
      group.createEl('summary', { text: t('Skipped today', '今天已跳过') + ' · ' + skipped.length })
      for (const p of skipped) {
        const row = group.createDiv({ cls: 'cp-restorable' })
        row.createSpan({ cls: 'cp-line-name', text: displayTitle(p), attr: { title: displayTitle(p) } })
        this.button(row, t('Restore', '恢复'), () => this.plugin.undoSkip(p.id, day, folder))
      }
    }
    if (finished) {
      const done = this.list.createEl('details', { cls: 'cp-done cp-completed' })
      done.open = expanded
      const summary = done.createEl('summary')
      summary.createSpan({ text: t('Done', '已完成') + ' · ' + finished })
      summary.createSpan({ cls: 'cp-expand-done', text: t('Expand', '展开') })
      summary.createSpan({ cls: 'cp-collapse-done', text: t('Collapse', '收起') })
      for (const p of plan.done) this.queueRow(done, p, undefined, true)
    }

    this.renderCurrent()
    // Redrawing removes the focused row or button. Typing in the note box keeps its focus.
    if (hadFocus && !this.contentEl.contains(this.contentEl.ownerDocument.activeElement)) {
      const row = this.queueExpanded && focusedRowId && this.list.querySelector<HTMLElement>('[data-id="' + CSS.escape(focusedRowId) + '"]')
      if (row && !row.closest('details:not([open])')) row.focus({ preventScroll: true })
      else this.focusQueue()
    }
  }
}
