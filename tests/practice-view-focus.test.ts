import { Window } from 'happy-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { WorkspaceLeaf } from 'obsidian'
import type CodingPlugin from '../src/main'
import { defaultSettings } from '../src/config'
import { parseProblem, type Problem } from '../src/model'
import { PracticeView } from '../src/practice-view'

vi.mock('obsidian', () => ({
  ItemView: class {}, Modal: class {}, Plugin: class {}, PluginSettingTab: class {}, Menu: class {}, Notice: class {},
  Keymap: { isModEvent: () => false }, debounce: (fn: unknown) => fn, getLanguage: () => 'en', setIcon: () => {}, setTooltip: () => {},
}))

const problems = ['A', 'B', 'C'].map((id, index) => {
  const p = parseProblem(id + '.md', { problem_id: 'leetcode:' + (index + 1), title: id })
  if (typeof p === 'string') throw Error(p)
  return p
})

let pending: Problem[]
let view: PracticeView
let card: HTMLElement, row: HTMLElement, pane: HTMLElement

beforeEach(() => {
  const dom = new Window()
  vi.stubGlobal('window', dom)
  vi.stubGlobal('document', dom.document)
  pending = [...problems]
  const plugin = {
    config: { ...defaultSettings },
    problems: () => problems, pending: () => pending,
    today: () => ({ plan: { done: problems.filter(p => !pending.includes(p)) } }),
    t: (en: string) => en,
    rate: async (p: Problem) => { pending = pending.filter(item => item.id !== p.id); return true },
    rememberSelection: () => {}, renderCurrent: () => {},
  } as unknown as CodingPlugin
  view = new PracticeView({} as WorkspaceLeaf, plugin)
  // The one-column layout: the card's pane above the queue.
  const content = document.body.appendChild(document.createElement('div'))
  const desk = content.appendChild(document.createElement('div'))
  pane = desk.appendChild(document.createElement('div'))
  pane.className = 'cp-pane'
  card = pane.appendChild(document.createElement('section'))
  card.tabIndex = -1
  const list = desk.appendChild(document.createElement('section'))
  row = list.appendChild(document.createElement('button'))
  row.setAttribute('aria-current', 'true')
  Object.assign(view, { contentEl: content, desk, currentEl: card, list, selectedId: problems[0].id,
    app: { workspace: { requestSaveLayout: () => {} } } })
  view.render = () => {}
  vi.spyOn(content.ownerDocument, 'hasFocus').mockReturnValue(true)
})
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('records a deliberate outcome even without a timer and clears it on a new card', async () => {
  const card = view['drawProblem'](problems[0])
  view.renderCurrent = vi.fn()
  card.props.mark!('assisted')
  expect(view['drawProblem'](problems[0]).props.outcome).toBe('assisted')
  const rate = vi.spyOn(view['plugin'], 'rate')
  await view.submit(problems[0], 'good')
  expect(rate.mock.calls[0][3]).toMatchObject({ outcome: 'assisted' })
  expect(view['drawProblem'](problems[1]).props.outcome).toBeUndefined()
})

it('keeps a timer only while both path and problem identity match', async () => {
  const original = view['drawProblem'](problems[0]).props.clock!
  vi.spyOn(original, 'seconds').mockReturnValue(35)
  expect(view['drawProblem']({ ...problems[0] }).props.clock).toBe(original)
  const replacement = { ...problems[1], path: problems[0].path }
  const rate = vi.spyOn(view['plugin'], 'rate')
  view['selectedId'] = replacement.id
  await view.submit(replacement, 'hard')
  expect(rate.mock.calls[0][3]).toBeUndefined()
  expect(view['drawProblem'](replacement).props.clock!.seconds()).toBe(0)
})

it('leaves focus mode on Escape or session completion without changing selection', () => {
  const desk = view['desk']
  view['focused'] = true
  view['renderHeading']()
  expect(desk.classList.contains('cp-focused')).toBe(true)
  card.addEventListener('keydown', e => view['keys'](e))
  card.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }))
  expect(desk.classList.contains('cp-focused')).toBe(false)
  expect(view.currentProblem()).toBe(problems[0])
  view['focused'] = true
  pending = []
  view['renderHeading']()
  expect(view['focused']).toBe(false)
})

it('keeps focus on the card after a rating, without scrolling to the queue row', async () => {
  const cardFocus = vi.spyOn(card, 'focus')
  const rowFocus = vi.spyOn(row, 'focus')
  expect(await view.submit(problems[0], 'good')).toBe(true)
  expect(view['selectedId']).toBe(problems[1].id)
  expect(cardFocus).toHaveBeenCalledWith({ preventScroll: true })
  expect(rowFocus).not.toHaveBeenCalled()
})

it('focuses a chosen row without scrolling to it, then brings the card into view', () => {
  const rowFocus = vi.spyOn(row, 'focus')
  const scroll = pane.scrollIntoView = vi.fn()
  view.choose(problems[2], true)
  expect(rowFocus).toHaveBeenCalledWith({ preventScroll: true })
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })
})

// Provide Obsidian's element creation helpers on this test window.
function installRowHelpers() {
  type Options = { cls?: string; text?: string; attr?: Record<string, string> }
  function createEl(this: HTMLElement, tag: string, options: Options = {}) {
    const el = this.appendChild(this.ownerDocument.createElement(tag))
    el.className = options.cls ?? ''
    el.textContent = options.text ?? ''
    for (const [key, value] of Object.entries(options.attr ?? {})) el.setAttribute(key, value)
    return el
  }
  Object.assign(window.HTMLElement.prototype, {
    createEl,
    createDiv(this: HTMLElement, options: Options) { return createEl.call(this, 'div', options) },
    createSpan(this: HTMLElement, options: Options) { return createEl.call(this, 'span', options) },
  })
}

it.each([true, false])('applies hideHints to both pending and completed queue rows (hidden: %s)', hidden => {
  installRowHelpers()
  view['plugin'].config.studyMode = 'sprint'
  view['plugin'].config.hideHints = hidden
  const list = view['list']
  view['queueRow'](list, { ...problems[0], difficulty: 'Medium' }, { kind: 'new', text: 'New' })
  view['queueRow'](list, { ...problems[1], difficulty: 'Easy' }, undefined, true)
  expect(list.querySelectorAll('.cp-difficulty')).toHaveLength(hidden ? 0 : 2)
  expect(list.querySelector('.cp-reason')?.textContent).toBe('New')
})

it.each([true, false])('keeps the current card when clicking a completed title (pending: %s)', hasPending => {
  installRowHelpers()
  const [first, selected, done] = problems
  pending = hasPending ? [first, selected] : []
  view['selectedId'] = hasPending ? selected.id : ''
  const list = view['list']
  view['queueRow'](list, done, undefined, true)
  const remember = vi.spyOn(view['plugin'], 'rememberSelection')
  const scroll = pane.scrollIntoView = vi.fn()

  list.querySelector<HTMLElement>('.cp-line-name')!.click()

  expect(view.currentProblem()).toBe(hasPending ? selected : undefined)
  expect(remember).not.toHaveBeenCalled()
  expect(scroll).not.toHaveBeenCalled()
  expect(list.querySelector('.cp-line-name')!.closest('button')).toBeNull()
  expect(list.querySelector('button[aria-haspopup="menu"]')).not.toBeNull()
})

it('keeps card navigation within pending problems at the end of the queue', () => {
  pending = problems.slice(0, 2)
  view['selectedId'] = pending[1].id
  pane.scrollIntoView = vi.fn()
  card.addEventListener('keydown', event => view['keys'](event))
  card.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown' }))
  expect(view.currentProblem()).toBe(pending[1])
})

it('only moves keyboard focus into completed menus when their group is open', () => {
  installRowHelpers()
  pending = problems.slice(0, 1)
  const list = view['list']
  const queue = list.createDiv({ cls: 'cp-queue' })
  const completed = view['queueGroup']('cp-completed', 'Done', 2, false)
  view['queueRow'](queue, pending[0])
  for (const p of problems.slice(1)) view['queueRow'](completed, p, undefined, true)
  list.addEventListener('keydown', event => view['keys'](event))
  const down = () => document.activeElement!.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
  const menus = completed.querySelectorAll('.cp-row-more')
  const selected = queue.querySelector('button')!
  selected.focus()

  down()
  expect(document.activeElement).toBe(selected)
  const summary = completed.querySelector('summary')!
  expect(summary.textContent).toBe('Done · 2')
  summary.click()
  expect(completed.open).toBe(true)
  selected.focus()
  down()
  expect(document.activeElement).toBe(menus[0])
  down()
  expect(document.activeElement).toBe(menus[1])
  expect(view.currentProblem()).toBe(pending[0])
})

it.each([
  ['first-pass', false], ['maintenance', true],
] as const)('reports the review interval in %s only when applicable', (studyMode, visible) => {
  const day = '2026-12-30'
  const plugin = view['plugin']
  plugin.config.studyMode = studyMode
  Object.assign(plugin, { day: () => day, folder: 'Coding' })
  const problem = { ...problems[0], path: 'Coding/A.md' }
  const setText = vi.fn()
  Object.assign(view, { ratingStatus: { setText }, lastReceipt: { day, problem, rating: 'good', days: 7 } })
  view['renderRatingStatus']()
  expect(setText).toHaveBeenCalledWith(visible ? 'Rated 1. A · Good · review in 7d' : 'Rated 1. A · Good')
})
