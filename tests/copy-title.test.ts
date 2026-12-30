import { Window } from 'happy-dom'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type CodingPlugin from '../src/main'
import { defaultSettings } from '../src/config'
import { parseProblem } from '../src/model'
import { PracticeCard } from '../src/ui/practice-card'

const notice = vi.hoisted(() => vi.fn())
vi.mock('obsidian', () => ({
  Notice: class { constructor(message: string) { notice(message) } },
  setTooltip: (element: HTMLElement, text: string) => element.setAttribute('aria-label', text),
}))

const writeText = vi.fn<(text: string) => Promise<void>>()
const plugin = {
  config: defaultSettings,
  t: (english: string) => english, day: () => '2026-03-01',
  locks: { subscribe: () => () => {}, busy: () => false },
} as unknown as CodingPlugin
let root: Root
const button = () => document.querySelector<HTMLButtonElement>('.cp-card-face .cp-card-copy')!
const status = () => document.querySelector<HTMLElement>('[role="status"]')!

async function show(title: string) {
  const problem = parseProblem(title + '.md', { title, problem_id: 'custom:' + title.replaceAll(' ', '-'), source: 'https://example.org' })
  if (typeof problem === 'string') throw Error(problem)
  await act(() => root.render(createElement(PracticeCard, { key: problem.path, plugin, problem, openNote: vi.fn(), rate: vi.fn() })))
}
const copy = () => act(async () => { button().click() })

beforeEach(async () => {
  const dom = new Window()
  vi.stubGlobal('window', dom)
  vi.stubGlobal('document', dom.document)
  vi.stubGlobal('navigator', dom.navigator)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  window.setTimeout = globalThis.setTimeout
  window.clearTimeout = globalThis.clearTimeout
  notice.mockClear()
  writeText.mockReset().mockResolvedValue(undefined)
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText)
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await show('Maximum Subarray')
})
afterEach(async () => {
  await act(() => root.unmount())
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('shows success only after writing and restarts feedback on each successful copy', async () => {
  let complete!: () => void
  writeText.mockReturnValueOnce(new Promise(resolve => { complete = resolve }))
  button().focus()
  await copy()
  expect(writeText).toHaveBeenCalledWith('Maximum Subarray')
  expect(status().textContent).toBe('')
  expect(button().querySelector('.lucide-copy')).toBeTruthy()
  await act(async () => { complete() })
  const firstAnnouncement = status().firstChild
  expect(status().textContent).toBe('Title copied')
  expect(button().querySelector('.lucide-check')).toBeTruthy()
  expect(button().getAttribute('aria-label')).toBe('Title copied')
  expect(document.getElementById(button().getAttribute('aria-labelledby')!)?.textContent).toBe('Copy title')
  await act(() => { vi.advanceTimersByTime(1000) })
  await copy()
  expect(status().firstChild).not.toBe(firstAnnouncement)
  await act(() => { vi.advanceTimersByTime(1499) })
  expect(status().textContent).toBe('Title copied')
  await act(() => { vi.advanceTimersByTime(1) })
  expect(status().textContent).toBe('')
  expect(button().getAttribute('aria-label')).toBe('Copy title')
  expect(document.activeElement).toBe(button())
})

it('shows one failure notice, clears prior success and allows an immediate retry', async () => {
  await copy()
  writeText.mockRejectedValueOnce(new Error('denied'))
  await copy()
  expect(notice.mock.calls).toEqual([['Could not copy title. Try again.']])
  expect(button().querySelector('.lucide-copy')).toBeTruthy()
  expect(status().textContent).toBe('')
  await copy()
  expect(status().textContent).toBe('Title copied')
  expect(notice).toHaveBeenCalledTimes(1)
})

it('resets on a card switch and ignores an earlier write that settles afterward', async () => {
  await copy()
  let complete!: () => void
  writeText.mockReturnValueOnce(new Promise(resolve => { complete = resolve }))
  await copy()
  await show('Two Sum')
  await act(async () => { complete() })
  expect(button().querySelector('.lucide-copy')).toBeTruthy()
  expect(status().textContent).toBe('')
  expect(notice).not.toHaveBeenCalled()
})
