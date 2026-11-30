import { FileView, Menu, Notice, Plugin, TFile, debounce, getLanguage, parseYaml, type WorkspaceLeaf } from 'obsidian'
import { AddProblemModal } from './add'
import { builtInProblems, importLibrary } from './import-library'
import { canonical, defaultSettings, legacyFolder, loadSettings, promptTemplate, queueRules, sameRules, validFields, type Fields } from './config'
import { RATINGS, activity, addDays, dailyPlan, daysBetween, displayTitle, libraryOrder, orderedPending, parseProblem, practiceDay, review, type Added, type Limits, type Problem, type Rating } from './model'
import { practicePrompt } from './notes'
import { PracticeSettings } from './settings'
import { mirrors, ratingConflict, ratingFields, removeRating, splitNote, trackReviewAliases, updateNote, writeProperties, type NoteChange, type RatingMappings } from './storage'
import { errorText, queueStatusLabel, ratingLabel } from './strings'
import { identifyNote, IdentityIndex, problemUrl, type IdentityIssue } from './identity'
import { RatingLocks } from './practice-session'
import { planQueue, queueOverview, unavailableProblems, type Skip } from './queue'

import { PracticeView, PRACTICE_VIEW_TYPE } from './practice-view'

export type RatingReceipt = {
  day: string; days: number; problem: Problem; rating: Rating; canUndo: () => boolean; undo: () => Promise<void>
}
type ScheduledRules = { from: string; rules: Limits }
export type RulePreview = { day: string; added: number; removed: number; clearsOrder: boolean }
type Saved = { selection?: { id: string; day: string; folder: string }; scheduledRules?: ScheduledRules; skips?: (Skip & { folder?: string })[]; order?: { day: string; ids: string[]; manual?: boolean }; settings?: Parameters<typeof loadSettings>[0]; added?: Added[] }
/** The sidebar view of earlier versions. Its leaves are closed on load. */
const RETIRED_SIDEBAR = 'coding-practice'
const pause = () => new Promise<void>(resolve => window.setTimeout(resolve, 0))

export default class CodingPlugin extends Plugin {
  private queueListeners = new Set<() => void>()
  subscribeQueue = (listener: () => void) => {
    this.queueListeners.add(listener)
    return () => { this.queueListeners.delete(listener) }
  }
  readonly locks = new RatingLocks()
  identities = new IdentityIndex()
  config = { ...defaultSettings }
  added: Added[] = []
  private selection?: Saved['selection']
  private skips: (Skip & { folder: string })[] = []
  private order?: Saved['order']
  scheduledRules?: ScheduledRules
  private opening?: Promise<void>
  private importing = false
  ready = false
  private byPath = new Map<string, Problem>()
  private library?: Problem[]
  private snapshot?: ReturnType<typeof queueOverview> & { day: string; skipped: Problem[]; plan: ReturnType<typeof dailyPlan>; activity: ReturnType<typeof activity> }
  private stale = new Set<string>()
  private syncing?: Promise<void>
  private lastDay = ''
  private status!: HTMLElement
  private generation = 0
  private revisions = new WeakMap<TFile, number>()
  private persistence: Promise<void> = Promise.resolve()
  /** This session's ratings per note, newest last, so each can be taken back while its log entry is identifiable. */
  private ratings = new Map<string, (RatingMappings & { file: TFile; before: string; after: string; id: string })[]>()
  private refresh = debounce(() => this.render(), 80, false)
  t = (en: string, zh: string) => (this.config.language === 'auto' ? getLanguage() : this.config.language).startsWith('zh') ? zh : en
  get folder() { return this.config.folder }
  day() { return practiceDay() }
  run = (action: () => Promise<unknown>) => { void action().catch(error => new Notice(errorText(error, this.t))) }

  override async onload() {
    const saved = (await this.loadData() as Saved | null) ?? {}
    this.config = loadSettings(saved.settings)
    if (!saved.settings?.folder && this.app.vault.getFolderByPath(legacyFolder)) this.config.folder = legacyFolder
    if (!validFields(this.config.fields)) throw new Error('Invalid property mappings')
    if (saved.scheduledRules?.rules && /^\d{4}-\d{2}-\d{2}$/.test(saved.scheduledRules.from)) {
      this.scheduledRules = { from: saved.scheduledRules.from, rules: queueRules(loadSettings(saved.scheduledRules.rules)) }
      this.activateScheduledRules(this.day())
    }
    this.added = saved.added ?? []
    this.selection = saved.selection
    this.order = saved.order
    if (!this.order && !saved.settings?.mixPolicy) {
      // Older vaults without a saved row order displayed manual additions first.
      const day = this.day(), ids = this.added.filter(entry => entry.on === day).map(entry => entry.id)
      if (ids.length) this.order = { day, ids }
    }
    this.skips = (saved.skips ?? []).map(skip => ({ ...skip, folder: skip.folder ?? this.folder }))
    this.status = this.addStatusBarItem().createEl('button', {cls:'cp-status-button', attr:{type:'button'}})
    this.status.addClass('mod-clickable')
    this.registerDomEvent(this.status, 'click', () => this.run(() => this.open()))
    this.registerView(PRACTICE_VIEW_TYPE, leaf => new PracticeView(leaf, this))
    this.addSettingTab(new PracticeSettings(this))
    this.addRibbonIcon('code-2', 'Coding Practice', () => this.run(() => this.open()))
    this.commands()
    const { workspace, vault, metadataCache } = this.app
    this.registerEvent(workspace.on('file-open', () => this.renderCurrent()))
    this.registerEvent(workspace.on('active-leaf-change', () => this.renderCurrent()))
    this.registerEvent(workspace.on('file-menu', (menu, file) => this.menu(menu, file.path)))
    this.registerEvent(workspace.on('editor-menu', (menu, _editor, info) => this.menu(menu, info.file?.path)))
    this.registerEvent(metadataCache.on('changed', (file, body) => {
      this.revisions.set(file, (this.revisions.get(file) ?? 0) + 1)
      this.ingest(file, body, this.ready)
    }))
    this.registerEvent(vault.on('delete', file => {
      this.forget(file.path)
      if (this.ready && this.stale.size) this.run(() => this.syncMirrors())
    }))
    this.registerEvent(vault.on('rename', (file, old) => {
      this.forget(old)
      if (file instanceof TFile) this.run(() => this.read(file))
      else this.run(() => this.index())
    }))
    this.registerInterval(window.setInterval(() => {
      if (this.ready && this.lastDay !== this.day()) this.run(() => this.rollover())
    }, 15000))
    workspace.onLayoutReady(() => {
      workspace.detachLeavesOfType(RETIRED_SIDEBAR)
      this.run(() => this.index())
    })
  }

  override onunload() { this.generation++; this.ready = false; this.refresh.cancel() }

  openSettings() {
    // Obsidian exposes the settings window on the desktop App at runtime.
    const { setting } = this.app as typeof this.app & { setting: { open(): void; openTabById(id: string): void } }
    setting.open()
    setting.openTabById(this.manifest.id)
  }

  refreshCommands() {
    for (const id of ['open', 'add-problem', 'import-library', 'open-next', 'rebuild-properties', 'import-legacy-ratings', 'add-today', 'toggle-suspended', 'copy-practice', ...RATINGS.map(r => 'rate-' + r)]) this.removeCommand(id)
    this.commands()
  }

  private commands() {
    const t = this.t
    const command = (id: string, en: string, zh: string, action: () => Promise<unknown>, needsIndex = false) =>
      this.addCommand({ id, name: t(en, zh), checkCallback: checking => {
        if (needsIndex && !this.ready) return false
        if (!checking) this.run(action)
        return true
      } })
    const current = (id: string, en: string, zh: string, action: (p: Problem) => Promise<unknown>) =>
      this.addCommand({ id, name: t(en, zh), checkCallback: checking => {
        const p = this.current()
        if (!p || !this.ready) return false
        if (!checking) this.run(() => action(p))
        return true
      } })
    command('open', 'Open practice', '打开练习', () => this.open())
    command('add-problem', 'Add a problem by link', '按链接新增题目', async () => new AddProblemModal(this).open(), true)
    command('import-library', 'Import all three built-in lists', '导入全部三个内置题单', () => this.importBuiltIn(), true)
    command('open-next', 'Open next problem', '打开下一题', () => this.next(), true)
    command('rebuild-properties', 'Rebuild properties from history', '由记录重算属性', () => this.rebuild(), true)
    current('import-legacy-ratings', 'Import legacy ratings from current note', '从当前题导入旧版评级', p => this.importLegacyRatings(p))
    for (const rating of RATINGS) current('rate-' + rating, 'Rate current problem · ' + rating, '给当前题评级 · ' + ratingLabel(rating, t), p => this.rateCurrent(p, rating))
    current('add-today', 'Add current problem to today', '把当前题加入今天', p => this.addToQueue(p.id))
    current('toggle-suspended', 'Suspend or resume current problem', '暂停或恢复当前题', p => this.suspend(p))
    current('copy-practice', 'Copy practice prompt', '复制练习提示词', p => this.copy(p))
  }

  private menu(menu: Menu, path?: string) {
    const p = path && this.byPath.get(path)
    if (!p || !this.ready || this.identities.conflicts().has(p.path)) return
    const status = this.queueStatus(p)
    menu.addItem(item => item.setTitle(status ? queueStatusLabel(status, this.t) : this.t('Add to today', '加入今天')).setDisabled(!!status).setIcon('calendar-plus').onClick(() => this.run(() => this.addToQueue(p.id))))
    for (const rating of RATINGS) menu.addItem(item => item.setTitle(this.t('Rate', '评级') + ' · ' + ratingLabel(rating, this.t))
      .onClick(() => this.run(() => this.rate(p, rating))))
  }

  current(): Problem | undefined {
    const leaf = this.app.workspace.getMostRecentLeaf()
    if (leaf?.view instanceof PracticeView) return leaf.view.isPracticeTab() ? leaf.view.currentProblem() : undefined
    return this.noteIn(leaf)
  }

  noteIn(leaf: WorkspaceLeaf | null): Problem | undefined {
    const path = leaf?.getViewState().state?.file
    return typeof path === 'string' && !this.identities.conflicts().has(path) && leaf?.getViewState().type === 'markdown' ? this.byPath.get(path) : undefined
  }

  problems() {
    if (!this.library) {
      const conflicts = this.identities.conflicts()
      this.library = [...this.byPath.values()].filter(p => !conflicts.has(p.path)).sort(libraryOrder)
    }
    return this.library
  }

  private folderAdditions() { return this.added.filter(a => !a.folder || a.folder === this.folder) }

  private folderSkips() { return this.skips.filter(skip => skip.folder === this.folder) }

  today() {
    const day = this.day()
    this.activateScheduledRules(day)
    if (this.snapshot?.day !== day) {
      const library = this.problems()
      const added = this.folderAdditions()
      const { plan, skipped } = planQueue(library, added, day, this.config, this.folderSkips())
      this.snapshot = { day, plan, skipped, ...queueOverview(library, plan, skipped, day, this.config), activity: activity(library, day) }
    }
    return this.snapshot
  }

  private invalidate() { this.library = undefined; this.snapshot = undefined; if (this.ready) this.refresh() }
  private views() {
    return this.app.workspace.getLeavesOfType(PRACTICE_VIEW_TYPE).map(leaf => leaf.view).filter(view => view instanceof PracticeView)
  }
  renderCurrent() { this.views().forEach(view => view.renderCurrent()) }
  private render() {
    if (!this.ready) return
    const { plan } = this.today()
    const n = plan.manual.length + plan.due.length + plan.fresh.length
    this.status.setText(this.t(`Practice · ${n} left`, `练习 · 还剩 ${n} 题`))
    this.status.setAttribute('aria-label', this.t(`Open practice · ${n} remaining`, `打开练习 · 还剩 ${n} 题`))
    this.views().forEach(view => view.render())
    for (const listener of this.queueListeners) listener()
  }

  private inside(path: string) { return path.startsWith(this.folder + '/') && /\.md$/i.test(path) && !/(^|\/)(AGENTS|CLAUDE|README)\.md$/i.test(path) }
  private forget(path: string) {
    this.identities.forget(path)
    for (const key of this.byPath.keys()) if (key === path || key.startsWith(path + '/')) {
      this.byPath.delete(key)
      this.stale.delete(key)
    }
    this.invalidate()
  }
  private async read(file: TFile) {
    if (!this.inside(file.path)) return
    const generation = this.generation, revision = this.revisions.get(file), path = file.path
    const text = await this.app.vault.cachedRead(file)
    if (generation === this.generation && revision === this.revisions.get(file) && path === file.path && this.app.vault.getFileByPath(path) === file)
      this.ingest(file, text, this.ready)
  }

  private ingest(file: TFile, text: string, sync: boolean) {
    if (!this.inside(file.path)) return
    const parts = splitNote(text)
    let properties: Record<string, unknown> | undefined
    try { if (parts) properties = canonical(parseYaml(parts.yaml) ?? {}, this.config.fields) } catch { /* Invalid YAML is not indexed. */ }
    const p = parseProblem(file.path, properties)
    const identityChanged = this.identities.set(file.path, identifyNote(file.path, properties, typeof p === 'string' ? p : ''))
    if (typeof p === 'string') {
      if (this.byPath.delete(file.path) || identityChanged) this.invalidate()
      this.stale.delete(file.path)
      if (sync && identityChanged && this.stale.size) this.run(() => this.syncMirrors())
      return
    }
    if (identityChanged || JSON.stringify(this.byPath.get(file.path)) !== JSON.stringify(p)) { this.byPath.set(file.path, p); this.invalidate() }
    const stale = Object.entries(mirrors(p, this.config, properties)).some(([key, value]) => properties?.[key] !== value)
    if (stale) this.stale.add(file.path)
    else this.stale.delete(file.path)
    if (sync && this.stale.size) this.run(() => this.syncMirrors())
  }

  async importBuiltIn() {
    if (this.importing || !this.ready) return
    this.importing = true
    const generation = this.generation
    const folder = this.folder
    const current = () => generation === this.generation && folder === this.folder
    const t = this.t
    const progress = new Notice(t('Importing problem library…', '正在导入题库…'), 0)
    try {
      const result = await importLibrary(this.app, this.folder, this.config.fields,
        id => this.problems().find(note => note.id === id), (id, url) => this.identities.blockedPaths(id, url), current,
        count => progress.setMessage(t('Importing problems · ', '正在导入题目 · ') + count + '/' + builtInProblems.length))
      if (!result || !current()) return
      const { created, reused, conflicts, conflictCount, failure } = result
      const summary = t(`Created ${created} · reused ${reused} · conflicts ${conflictCount}`, `新增 ${created} 道 · 复用 ${reused} 道 · 冲突 ${conflictCount} 道`)
      if (!conflictCount && !failure) { new Notice(summary); return }
      const message = createFragment()
      message.createDiv({ text: summary })
      if (failure) message.createDiv({ text: t('Import paused at ', '导入暂停于 ') + failure.path + ' · ' + failure.message })
      for (const path of conflicts) {
        const link = message.createDiv().createEl('a', { text: path, href: '#' })
        link.onclick = event => { event.preventDefault(); this.run(() => this.openNote({ path })) }
      }
      message.createDiv({ text: t('Run “Import all three built-in lists” to retry.', '处理后可运行「导入全部三个内置题单」重试。') })
      new Notice(message, 0)
    } finally {
      progress.hide()
      try { if (current()) await this.index() }
      finally { this.importing = false }
    }
  }

  private async index() {
    const generation = ++this.generation
    this.ready = false
    this.views().forEach(view => view.render())
    this.identities = new IdentityIndex()
    this.byPath.clear()
    this.stale.clear()
    this.invalidate()
    const files = this.app.vault.getMarkdownFiles().filter(file => this.inside(file.path))
    for (let i = 0; i < files.length; i += 20) {
      if (generation !== this.generation) return
      await Promise.all(files.slice(i, i + 20).map(file => this.read(file)))
      await pause()
    }
    if (generation !== this.generation) return
    this.ready = true
    await this.rollover()
    await this.syncMirrors()
  }

  /** Only changed or missing mirrors are written. Yield between batches so editing stays responsive. */
  private syncMirrors(): Promise<void> {
    if (this.syncing) return this.syncing
    const drain = async () => {
      let writes = 0
      while (this.ready && this.stale.size) {
        const conflicts = this.identities.conflicts()
        let path: string | undefined
        for (const key of this.stale) if (!conflicts.has(key)) { path = key; break }
        if (path === undefined) break
        this.stale.delete(path)
        const p = this.byPath.get(path)
        if (p) {
          try { await this.write(p, { kind: 'sync' }) }
          catch (error) { console.error('Coding Practice', path, error); new Notice(this.t('Could not update ', '更新失败：') + path + '\n' + errorText(error, this.t)) }
        }
        if (++writes % 10 === 0) await pause()
      }
    }
    this.syncing = drain().finally(() => { this.syncing = undefined })
    return this.syncing
  }

  private savedState(): Saved {
    return { settings: { ...this.config }, added: this.added, selection: this.selection,
      ...(this.scheduledRules && { scheduledRules: this.scheduledRules }),
      ...(this.skips.length ? { skips: this.skips } : {}), ...(this.order ? { order: this.order } : {}) }
  }

  private serializeSave(save: () => Promise<void>) {
    this.persistence = this.persistence.then(save, save)
    return this.persistence
  }

  persist() { return this.serializeSave(() => this.saveData(this.savedState())) }

  private activateScheduledRules(day: string) {
    if (!this.scheduledRules || this.scheduledRules.from > day) return
    Object.assign(this.config, this.scheduledRules.rules)
    this.scheduledRules = undefined
    this.snapshot = undefined
  }

  private async rollover() {
    this.lastDay = this.day()
    this.activateScheduledRules(this.lastDay)
    if (this.order?.day !== this.lastDay) this.order = undefined
    this.added = this.added.filter(entry => entry.on === this.lastDay)
    if (this.selection?.day !== this.lastDay) this.selection = undefined
    this.skips = this.skips.filter(entry => entry.on === this.lastDay)
    this.snapshot = undefined
    this.render()
    await this.persist()
  }

  private hasManualOrder() {
    if (!this.order || this.order.day !== this.day()) return false
    if (this.order.manual !== undefined) return this.order.manual
    // Older versions also stored an order after adding or skipping a row.
    const { plan } = this.today()
    const automatic = orderedPending(plan)
    return orderedPending(plan, this.order.ids).some((problem, index) => problem.id !== automatic[index].id)
  }

  previewRules(rules: Limits): RulePreview | undefined {
    if (!this.ready) return
    const day = this.day()
    const before = new Set(this.pending().map(problem => problem.id))
    const { plan } = planQueue(this.problems(), this.folderAdditions(), day, rules, this.folderSkips())
    const after = orderedPending(plan)
    const added = after.filter(problem => !before.has(problem.id)).length
    return { day, added, removed: before.size - (after.length - added), clearsOrder: this.hasManualOrder() }
  }

  async saveRules(rules: Limits, when: 'now' | 'tomorrow', displayedDay: string, preview?: RulePreview) {
    let saved = false
    await this.serializeSave(async () => {
      const day = this.day()
      if (day !== displayedDay) return
      this.activateScheduledRules(day)
      const state = this.savedState()
      if (when === 'tomorrow') {
        const schedule = sameRules(this.config, rules) ? undefined : { from: addDays(day, 1), rules: queueRules(rules) }
        await this.saveData({ ...state, scheduledRules: schedule })
        this.scheduledRules = schedule
      } else {
        const latest = this.previewRules(rules)
        if (!latest || !preview || latest.day !== preview.day || latest.added !== preview.added ||
          latest.removed !== preview.removed || latest.clearsOrder !== preview.clearsOrder) return
        const orderAtConfirmation = this.order
        await this.saveData({ ...state, settings: { ...this.config, ...rules }, scheduledRules: undefined, order: undefined })
        this.scheduledRules = undefined
        Object.assign(this.config, rules)
        if (this.order === orderAtConfirmation) this.order = undefined
        this.snapshot = undefined
        for (const view of this.views()) if (view instanceof PracticeView) view.resetQueueSelection()
        this.render()
      }
      saved = true
    })
    return saved
  }

  async settingsChanged(index: boolean, rebuild: boolean) {
    await this.persist()
    if (index) await this.index()
    else if (this.day() !== this.lastDay) await this.rollover()
    else { this.snapshot = undefined; this.render() }
    if (rebuild && this.ready) await this.rebuild()
  }

  assertUnambiguous(id: string, url = '') {
    if (!this.ready) throw new Error(this.t('Please wait for the problem library to finish indexing.', '请等题库读取完成后再试。'))
    const conflicts = this.identities.blockedPaths(id, url)
    if (conflicts.length) throw new Error(this.t('Check problem identity in Library: ', '请在题库检查题目标识：') + conflicts.join(', '))
  }

  private assertWritable(p: Pick<Problem, 'path' | 'id'>, generation: number) {
    if (!this.ready || generation !== this.generation || !this.inside(p.path) || this.byPath.get(p.path)?.id !== p.id)
      throw new Error('Problem identity changed')
    this.assertUnambiguous(p.id)
  }

  async repairIdentity(issue: IdentityIssue) {
    const file = this.app.vault.getFileByPath(issue.path)
    const generation = this.generation
    if (!file || !issue.repair) throw new Error('Problem identity changed')
    const after = await this.app.vault.process(file, text => {
      const parts = splitNote(text), current = this.identities.conflicts().get(issue.path)
      if (!parts || !this.ready || generation !== this.generation || file.path !== issue.path || !current?.repair
        || current.expected !== issue.expected) throw new Error('Problem identity changed')
      const properties = canonical(parseYaml(parts.yaml) ?? {}, this.config.fields)
      const identity = identifyNote(file.path, properties)
      if (!identity?.editableId || identity.expected !== issue.expected || identity.id !== issue.id || identity.url !== issue.url)
        throw new Error('Problem identity changed')
      return writeProperties(parts, parts.yaml, this.config.fields, { problem_id: issue.expected }, parts.header.endsWith('\r\n') ? '\r\n' : '\n')
    })
    this.revisions.set(file, (this.revisions.get(file) ?? 0) + 1)
    this.ingest(file, after, true)
  }

  private async write(p: Problem, change: NoteChange) {
    const file = this.app.vault.getFileByPath(p.path)
    if (!file || !this.inside(p.path)) throw new Error(this.t('Problem note moved', '题目笔记已移动'))
    let before = ''
    let fields!: Fields
    const generation = this.generation
    const after = await this.app.vault.process(file, input => {
      // Recheck both the live index and this revision within the atomic write.
      if (file.path !== p.path) throw new Error('Problem identity changed')
      this.assertWritable(p, generation)
      const parts = splitNote(input)
      if (parts) {
        const identity = identifyNote(file.path, canonical(parseYaml(parts.yaml) ?? {}, this.config.fields))
        this.assertUnambiguous(p.id, identity?.url)
        if (identity?.error || identity?.url !== problemUrl(p.url)) throw new Error('Problem identity changed')
      }
      before = input
      fields = { ...this.config.fields }
      return updateNote(input, file.path, p.id, this.config, change)
    })
    const receipts = this.ratings.get(file.path)
    if (receipts) trackReviewAliases(receipts.filter(r => r.file === file && r.id === p.id), fields, before, after)
    this.revisions.set(file, (this.revisions.get(file) ?? 0) + 1)
    this.ingest(file, after, false)
    return { file, before, after, fields }
  }

  /** The notice names the next review and can take the rating back while the entry is identifiable. */
  async rate(p: Problem, rating: Rating, onRecorded?: (receipt: RatingReceipt) => void) {
    return this.locks.run(p.id, () => this.recordRating(p, rating, onRecorded))
  }

  private async recordRating(p: Problem, rating: Rating, onRecorded?: (receipt: RatingReceipt) => void) {
    const now = new Date(), day = practiceDay(now), t = this.t
    const { file, before, after, fields } = await this.write(p, { kind: 'rate', day, time: now.toTimeString().slice(0, 5), rating })
    const next = review(this.byPath.get(file.path)?.attempts ?? []).nextReview
    const days = next ? daysBetween(day, next) : 0
    const stack = this.ratings.get(file.path) ?? []
    const entry = { file, before, after, fields, id: p.id, createdAliases: new Map<string, unknown>() }
    this.ratings.set(file.path, [...stack.slice(-9), entry])
    const undo = async () => {
      if (this.ratings.get(file.path)?.at(-1) !== entry) throw new Error(ratingConflict)
      await this.undoRating(file.path, after)
    }
    if (onRecorded) onRecorded({ day, days, problem: p, rating, undo, canUndo: () => this.ratings.get(file.path)?.at(-1) === entry })
    else this.undoNotice(t('Recorded', '已记录') + ' · ' + displayTitle(p) + ' · ' + ratingLabel(rating, t)
      + (next ? ' · ' + t(`next review ${next} (in ${days}d)`, `下次复习 ${next}（${days} 天后）`) : ''), undo)
    this.renderCurrent()
  }

  /** A notice with an Undo button. The button runs `undo` once and closes the notice. */
  private undoNotice(message: string, undo: () => Promise<unknown>) {
    const notice = new Notice(message + ' ', 8000)
    notice.messageEl.createEl('button', { text: this.t('Undo', '撤销') }).onclick = event => {
      event.stopPropagation()
      notice.hide()
      this.run(undo)
    }
  }

  /** Serialize with rating writes and check the live identity inside the atomic edit. */
  async undoRating(path: string, after?: string) {
    const stack = this.ratings.get(path)
    const last = stack?.at(-1)
    if (!last || !stack || (after !== undefined && last.after !== after)) throw new Error(ratingConflict)
    const ran = await this.locks.run(last.id, async () => {
      const generation = this.generation
      let before = ''
      const text = await this.app.vault.process(last.file, current => {
        if (last.file.path !== path || this.app.vault.getFileByPath(path) !== last.file) throw new Error('Problem identity changed')
        if (ratingFields.some(field => this.config.fields[field] !== last.fields[field]))
          throw new Error(this.t('Rating property mappings changed. Restore the mappings used for this rating before undoing it.',
            '评级属性映射已更改。请先恢复这次评级时使用的映射，再撤销评级。'))
        this.assertWritable({ path, id: last.id }, generation)
        const parts = splitNote(current)
        const identity = parts && identifyNote(path, canonical(parseYaml(parts.yaml) ?? {}, this.config.fields))
        if (!identity || identity.error || identity.id !== last.id) throw new Error('Problem identity changed')
        this.assertUnambiguous(last.id, identity.url)
        before = current
        return removeRating(current, last.before, last.after, path, last.id, this.config, last.createdAliases)
      })
      stack.pop()
      trackReviewAliases(stack.filter(r => r.file === last.file && r.id === last.id), last.fields, before, text)
      this.revisions.set(last.file, (this.revisions.get(last.file) ?? 0) + 1)
      this.ingest(last.file, text, false)
      this.renderCurrent()
      new Notice(this.t('Rating removed', '已撤销评级'))
    })
    if (!ran) throw new Error(this.t('A rating is being saved. Try again.', '评级正在保存，请重试。'))
  }

  /** A rating command in the practice view behaves like its rating buttons: it takes the typed note and moves on. */
  private async rateCurrent(p: Problem, rating: Rating) {
    const view = this.app.workspace.getMostRecentLeaf()?.view
    if (view instanceof PracticeView) await view.submit(p, rating)
    else await this.rate(p, rating)
  }

  /** Suspend or resume. A suspended problem leaves today's list, so the practice view moves on as after a skip. */
  async suspend(p: Problem) {
    const t = this.t, value = !p.suspended
    if (value) this.leaving(p.id)
    await this.write(p, { kind: 'suspend', value })
    const name = displayTitle(p)
    this.undoNotice(value ? t('Suspended', '已暂停') + ' · ' + name : t('Resumed', '已恢复') + ' · ' + name, async () => {
      const now = this.byPath.get(p.path)
      if (now && now.suspended === value) await this.write(now, { kind: 'suspend', value: !value })
    })
  }

  /** Tell each open practice view that a pending problem is about to leave the list, so a selected one hands over to the next. */
  private leaving(id: string) {
    const pending = this.pending()
    const index = pending.findIndex(p => p.id === id)
    if (index < 0) return
    for (const view of this.views()) {
      if (view instanceof PracticeView) view.advanceAfterSkip(id, pending[index + 1] ?? pending.find(p => p.id !== id))
    }
  }

  /** Keep hidden rows in the saved order, so multiple skips can be undone in any order. */
  private queueOrder() {
    const { day, skipped } = this.today()
    const ids = new Set([...this.pending(), ...skipped].map(p => p.id))
    const saved = this.order?.day === day ? this.order.ids.filter(id => ids.delete(id)) : []
    return [...saved, ...ids]
  }

  private async saveQueue() {
    this.snapshot = undefined
    this.render()
    await this.persist()
  }

  queueStatus(p: Problem) {
    const { plan, skipped } = this.today()
    return p.suspended ? 'suspended' as const : unavailableProblems(plan, skipped).get(p.id)
  }

  extraProblems(count: number) {
    if (!this.ready || !Number.isSafeInteger(count) || count < 1 || this.pending().length) return []
    const { plan } = planQueue(this.problems(), this.folderAdditions(), this.day(), this.config, this.folderSkips(), count)
    return orderedPending(plan)
  }

  async addExtraProblems(count: number, day: string, expected: string[]) {
    const picks = this.extraProblems(count)
    if (day !== this.day() || !picks.length || picks.length !== expected.length ||
      picks.some((p, index) => p.id !== expected[index])) return 0
    return this.appendToQueue(expected)
  }

  async addToQueue(id: string) {
    // A freshly created note can precede its metadata-cache event.
    return this.appendToQueue([id], true)
  }

  async appendToQueue(ids: string[], allowUnindexed = false) {
    if (!this.ready) return 0
    const { day, plan, skipped } = this.today()
    const blocked = unavailableProblems(plan, skipped)
    const byId = new Map(this.problems().map(p => [p.id, p]))
    const fresh = [...new Set(ids)].filter(id => (allowUnindexed || byId.has(id)) && !this.identities.blockedPaths(id).length && !byId.get(id)?.suspended && !blocked.has(id))
    if (!fresh.length) return 0
    this.order = { day, manual: this.hasManualOrder(), ids: [...this.queueOrder(), ...fresh] }
    const added = new Set(fresh)
    const keep = this.added.filter(entry => entry.on !== day || (entry.folder && entry.folder !== this.folder) || !added.has(entry.id))
    this.added = [...keep, ...fresh.map(id => ({ id, on: day, folder: this.folder }))]
    await this.saveQueue()
    return fresh.length
  }

  resumeId() {
    return this.selection?.day === this.day() && this.selection.folder === this.folder ? this.selection.id : ''
  }

  rememberSelection(id: string) {
    if (this.resumeId() === id) return
    this.selection = id ? { id, day: this.day(), folder: this.folder } : undefined
    this.run(() => this.persist())
  }

  async skipToday(id: string) {
    const { plan, day } = this.today()
    const kind = (['manual', 'due', 'fresh'] as const).find(key => plan[key].some(p => p.id === id))
    if (!kind) return false
    this.order = { day, manual: this.hasManualOrder(), ids: this.queueOrder() }
    this.leaving(id)
    this.skips.push({ id, on: day, kind, folder: this.folder })
    await this.saveQueue()
    return true
  }

  /** Skip for today with a notice that can bring the problem back. */
  async skipWithUndo(p: Problem) {
    const day = this.day(), folder = this.folder
    if (!await this.skipToday(p.id)) return
    this.undoNotice(this.t('Skipped', '已跳过') + ' · ' + displayTitle(p), () => this.undoSkip(p.id, day, folder))
  }

  /** Put a pending problem first in today's order. */
  async moveToTop(id: string) {
    const first = this.pending()[0]
    if (first && first.id !== id) await this.move(id, first.id)
  }

  async undoSkip(id: string, on: string, folder: string) {
    if (!this.ready || this.day() !== on || this.folder !== folder) return
    const remaining = this.skips.filter(entry => entry.id !== id || entry.on !== on || entry.folder !== folder)
    if (remaining.length === this.skips.length) return
    this.skips = remaining
    this.snapshot = undefined
    const p = this.problems().find(item => item.id === id)
    // A changed quota or recency ranking can move the original automatic slot out of today's plan.
    if (p && !p.suspended && !p.attempts.some(a => a.scheduled && a.date === on) && !this.pending().some(item => item.id === id))
      this.added.push({ id, on, folder: this.folder })
    await this.saveQueue()
  }

  async copy(p: Problem) {
    await navigator.clipboard.writeText(practicePrompt(p, this.day(), promptTemplate(this.config, this.t), this.t))
    new Notice(this.t('Prompt copied', '提示词已复制'))
  }

  pending() {
    const { day, plan } = this.today()
    return orderedPending(plan, this.order?.day === day ? this.order.ids : [])
  }

  async move(id: string, toId: string) {
    const visible = this.pending().map(p => p.id)
    const from = visible.indexOf(id), to = visible.indexOf(toId)
    if (from < 0 || to < 0 || from === to) return
    const visibleIds = new Set(visible)
    visible.splice(from, 1)
    visible.splice(to, 0, id)
    let i = 0
    this.order = { day: this.day(), manual: true, ids: this.queueOrder().map(key => visibleIds.has(key) ? visible[i++] : key) }
    this.render()
    await this.persist()
  }

  open(): Promise<void> {
    this.opening ??= this.openPracticeView().finally(() => { this.opening = undefined })
    return this.opening
  }

  private async openPracticeView() {
    const ws = this.app.workspace
    const root = ws.getMostRecentLeaf()?.getRoot() ?? ws.rootSplit
    let leaf = ws.getLeavesOfType(PRACTICE_VIEW_TYPE).find(candidate => candidate.getRoot() === root)
    if (!leaf) {
      const recent = ws.getMostRecentLeaf()
      leaf = recent?.getViewState().type === 'empty' && !recent.getViewState().pinned ? recent : ws.getLeaf('tab')
      await leaf.setViewState({ type: PRACTICE_VIEW_TYPE })
    }
    await ws.revealLeaf(leaf)
    ws.setActiveLeaf(leaf, { focus: false })
    if (leaf.view instanceof PracticeView) {
      leaf.view.showTab('practice')
      leaf.view.focusQueue()
    }
  }

  private mainLeaf(tab: boolean): WorkspaceLeaf {
    const ws = this.app.workspace
    const leaf = ws.getMostRecentLeaf()
    return !tab && leaf && !leaf.getViewState().pinned && (leaf.view instanceof FileView || leaf.view.getViewType() === 'empty')
      ? leaf : ws.getLeaf('tab')
  }

  /** Open a problem's note. `into` names a leaf to reuse; otherwise the active note's leaf, or a new tab with `tab`. */
  async openNote(p: Pick<Problem, 'path'>, tab = false, into?: WorkspaceLeaf) {
    const file = this.app.vault.getFileByPath(p.path)
    if (!file) return undefined
    const leaf = into ?? this.mainLeaf(tab)
    await leaf.openFile(file, { active: true })
    return leaf
  }

  async next(practiceView?: PracticeView) {
    const active = this.app.workspace.getMostRecentLeaf()
    const view = practiceView ?? (active?.view instanceof PracticeView ? active.view : undefined)
    const remaining = this.pending()
    const path = (view ? view.currentProblem() : this.current())?.path
    const current = remaining.findIndex(item => item.path === path)
    const p = remaining[current + 1] ?? remaining[0]
    if (p && view) view.choose(p)
    else if (p) await this.openNote(p)
    else new Notice(this.t('All done for today', '今天的练习已完成'))
  }

  async importLegacyRatings(p: Problem) {
    const { before, after } = await this.write(p, { kind: 'migrate' })
    new Notice(before === after
      ? this.t('Nothing to import. Check that the log property is absent and the note contains legacy ratings.',
        '没有可导入的评级。请核对是否已存在日志属性，以及正文是否含有旧版评级。')
      : this.t('Imported legacy ratings from ', '已导入旧版评级：') + p.path)
  }

  async rebuild() {
    await this.syncMirrors()
    let updated = 0, failed = 0, checked = 0
    const generation = this.generation
    for (const p of this.problems()) {
      if (generation !== this.generation) return
      const file = this.app.vault.getFileByPath(p.path)
      if (!file) continue
      try {
        const before = await this.app.vault.cachedRead(file)
        const next = updateNote(before, p.path, p.id, this.config, { kind: 'sync' })
        if (next !== before) { await this.write(p, { kind: 'sync' }); updated++ }
      } catch (error) { failed++; console.error('Coding Practice', p.path, error) }
      if (++checked % 20 === 0) await pause()
    }
    new Notice(this.t(`Updated ${updated} notes · ${failed} failed`, `已更新 ${updated} 篇 · ${failed} 篇失败`))
    if (failed) throw new Error(this.t('Some notes could not be rebuilt. See the console for their paths.', '部分笔记重算失败，路径已写入控制台。'))
  }
}
