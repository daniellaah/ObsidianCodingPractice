import { Window } from 'happy-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { WorkspaceLeaf } from 'obsidian'
import type CodingPlugin from '../src/main'
import { parseProblem, type Problem } from '../src/model'
import { PracticeView } from '../src/practice-view'

vi.mock('obsidian', () => ({
  ItemView: class {}, Modal: class {}, Plugin: class {}, PluginSettingTab: class {}, Menu: class {}, Notice: class {},
  Keymap: { isModEvent: () => false }, debounce: (fn: unknown) => fn, getLanguage: () => 'en', setIcon: () => {}, setTooltip: () => {},
}))

const problems = ['A', 'B', 'C'].map(id => {
  const p = parseProblem(id + '.md', { problem_id: 'custom:' + id, title: id })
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
    pending: () => pending,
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
