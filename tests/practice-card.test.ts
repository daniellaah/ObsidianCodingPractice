import { Window } from 'happy-dom'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type CodingPlugin from '../src/main'
import { defaultSettings } from '../src/config'
import { parseProblem } from '../src/model'
import { PracticeCard } from '../src/ui/practice-card'

vi.mock('obsidian', () => ({
  Notice: class {},
  Keymap: { isModEvent: () => false },
  setTooltip: (element: HTMLElement, text: string) => element.setAttribute('aria-label', text),
}))

// Chinese interface text, to show that difficulty stays in English.
const chinese = (_english: string, chineseText: string) => chineseText
const plugin = {
  t: chinese, day: () => '2026-03-01',
  locks: { subscribe: () => () => {}, busy: () => false },
} as unknown as CodingPlugin
let root: Root

async function show(properties: Record<string, unknown>) {
  const problem = parseProblem('Insert Interval.md', properties)
  if (typeof problem === 'string') throw Error(problem)
  await act(() => root.render(createElement(PracticeCard, { key: problem.path, plugin, problem, openNote: vi.fn(), rate: vi.fn() })))
}
const leetcode = { problem_id: 'leetcode:57', title: 'Insert Interval', source: 'https://leetcode.com/problems/insert-interval/', difficulty: 'Medium' }
const rates = () => [...document.querySelectorAll<HTMLButtonElement>('.cp-rate')]

beforeEach(() => {
  plugin.config = { ...defaultSettings }
  const dom = new Window()
  vi.stubGlobal('window', dom)
  vi.stubGlobal('document', dom.document)
  vi.stubGlobal('navigator', dom.navigator)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  root = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(async () => {
  await act(() => root.unmount())
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})

it('keeps the title static, places copy beside it, and opens the problem from the platform name', async () => {
  await show(leetcode)
  const title = document.querySelector<HTMLElement>('h2.cp-title')!
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  expect(title.textContent).toBe('57. Insert Interval')
  title.click()
  expect(open).not.toHaveBeenCalled()
  expect(title.children).toHaveLength(0)
  expect(title.nextElementSibling?.matches('button.cp-card-copy')).toBe(true)
  const link = document.querySelector<HTMLAnchorElement>('.cp-card-tags a')!
  expect(link.textContent).toBe('LeetCode')
  expect(link.firstChild?.textContent).toBe('LeetCode')
  expect(link.children).toHaveLength(1)
  expect(link.lastElementChild?.matches('svg.lucide-arrow-up-right')).toBe(true)
  expect(link.href).toBe(leetcode.source)
  link.click()
  expect(open.mock.calls).toEqual([[leetcode.source, '_blank', 'noopener,noreferrer']])
  expect(document.querySelector('.cp-card-title-group + .cp-difficulty-medium')?.textContent).toBe('Medium')
  expect(document.querySelector('.cp-card-tags .cp-difficulty')).toBeNull()
  const actions = [...document.querySelectorAll<HTMLButtonElement>('.cp-title-actions .cp-card-icon')]
  expect(actions.map(button => button.getAttribute('aria-label'))).toEqual(['打开笔记', '复制练习提示词'])
  expect(actions.every(button => !button.textContent?.trim())).toBe(true)
})

it('keeps first-pass hints collapsed and hides review predictions until review mode', async () => {
  plugin.config.studyMode = 'first-pass'
  await show(leetcode)
  expect(document.querySelector('details')?.open).toBe(false)
  expect(document.querySelector('details')?.textContent).toContain('Interval')
  expect(document.querySelector('.cp-rate-next')).toBeNull()
  expect(rates()).toHaveLength(4)
  plugin.config.studyMode = 'sprint'
  plugin.config.hideHints = true
  await show(leetcode)
  expect(document.querySelector('details')).toBeNull()
  expect(document.querySelector('.cp-difficulty')).toBeNull()
  expect(document.querySelector('[role="timer"]')?.textContent).toBe('0:00')
  plugin.config.hideHints = false
  await show(leetcode)
  expect(document.querySelector('details')?.open).toBe(false)
  expect(document.querySelectorAll('[role="timer"]')).toHaveLength(1)
})

it('collapses earlier ratings, keeps same-day entries and shows backfills newest first', async () => {
  const practice_log = ['2026-01-01 again backfill', '2026-01-02 09:30 hard', '2026-01-02 11:00 good']
  await show({ ...leetcode, practice_log })
  const history = document.querySelector<HTMLDetailsElement>('.cp-timeline')!
  expect(history.open).toBe(false)
  expect(history.querySelectorAll('li')).toHaveLength(3)
  expect(history.querySelector('li')?.textContent).toContain('11:00')
  expect(history.querySelector('li:last-child')?.textContent).toContain('补录')
  history.open = true
  await show(leetcode)
  expect(document.querySelector('.cp-timeline')).toBeNull()
})

it('leaves out an unknown difficulty', async () => {
  await show({ ...leetcode, difficulty: undefined })
  expect(document.querySelector('.cp-card-face .cp-difficulty')).toBeNull()
})

it('keeps a plain source badge for a LeetCode note without a URL', async () => {
  await show({ ...leetcode, source: undefined })
  expect(document.querySelector('.cp-card-tags .cp-badge')?.textContent).toBe('LeetCode')
  expect(document.querySelector('.cp-card-face a')).toBeNull()
})

it('shows when each rating would bring a new problem back, without shortcut numbers', async () => {
  await show(leetcode)
  expect(rates().map(button => button.querySelector('.cp-rate-label')?.textContent)).toEqual(['重来', '吃力', '良好', '轻松'])
  expect(rates().map(button => button.querySelector('.cp-rate-next')?.textContent)).toEqual(['明天', '3 天后', '7 天后', '14 天后'])
  expect(document.querySelector('.cp-rate kbd')).toBeNull()
  expect(rates().map(button => button.getAttribute('aria-keyshortcuts'))).toEqual(['1', '2', '3', '4'])
})

it('bases the review preview on earlier practice', async () => {
  // Rated good 10 days ago and due after 7: a review 3 days late counts 7 + 1 remembered days,
  // which good doubles to 16 and easy triples to 24.
  await show({ ...leetcode, practice_log: ['2026-02-19 good'] })
  expect(rates().map(button => button.querySelector('.cp-rate-next')?.textContent)).toEqual(['明天', '3 天后', '16 天后', '24 天后'])
})

it('previews the protected interval and the shorter Hard interval during early practice', async () => {
  await show({ ...leetcode, practice_log: ['2026-01-01 good', '2026-01-08 good', '2026-01-22 good', '2026-02-19 good'] })
  expect(rates().map(button => button.querySelector('.cp-rate-next')?.textContent)).toEqual(['明天', '28 天后', '56 天后', '56 天后'])
})
