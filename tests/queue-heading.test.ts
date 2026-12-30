import { Window } from 'happy-dom'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { defaultSettings } from '../src/config'
import type CodingPlugin from '../src/main'
import { parseProblem } from '../src/model'
import { InterviewProgress } from '../src/ui/interview-progress'
import { PickProblems } from '../src/ui/queue-picker'
import { QueueHeading, SessionEnd, StarterLibrary } from '../src/ui/queue-heading'

it.each([
  { done: 11, skipped: 3 },
  { done: 0, skipped: 3 },
  { done: 11, skipped: 0 },
  { done: 0, skipped: 0 },
])('offers only Add practice problems when the queue ends ($done done, $skipped skipped)', async ({ done, skipped }) => {
  const dom = new Window()
  vi.stubGlobal('window', dom)
  vi.stubGlobal('document', dom.document)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const pick = vi.fn()
  const counts = { done, skipped, t: (_en: string, zh: string) => zh }
  try {
    await act(() => root.render(createElement('div', null,
      createElement(QueueHeading, { ...counts, pending: 0, queueId: 'today' }),
      createElement(SessionEnd, { ...counts, pick, emptyLibrary: false, folder: 'Problems', add: vi.fn(), settings: vi.fn() }),
    )))
    const buttons = document.querySelectorAll('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0].textContent).toBe('追加练习')
    expect(buttons[0].getAttribute('aria-haspopup')).toBe('dialog')
    buttons[0].click()
    expect(pick).toHaveBeenCalledOnce()
  } finally {
    await act(() => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('shows the catalog totals and describes the active first-pass rules for extra picks and progress', async () => {
  const dom = new Window()
  vi.stubGlobal('window', dom)
  vi.stubGlobal('document', dom.document)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const t = (_en: string, zh: string) => zh
  const config = { ...defaultSettings, studyMode: 'first-pass', practiceScope: 'core', pauseMl: true, passFrom: '2026-12-30' }
  const snapshot = { day: config.passFrom }
  const problem = parseProblem('time.md', { problem_id: 'leetcode:981', title: 'Time Map', practice_log: ['2026-12-01 good'] })
  if (typeof problem === 'string') throw Error(problem)
  const plugin = {
    t, config, today: () => snapshot, subscribeQueue: () => () => {}, pending: () => [],
    problems: () => [{ track: 'ml' }], extraProblems: () => [],
  } as unknown as CodingPlugin
  const picker = () => createElement(PickProblems, { plugin, close: vi.fn(), save: vi.fn() })
  try {
    await act(() => root.render(createElement(StarterLibrary, { t, folder: 'Coding', add: vi.fn(), settings: vi.fn() })))
    for (const label of ['LeetCode All · 607', 'LeetCode Core · 412', 'LeetCode Hot · 240', 'LeetCode Design · 40'])
      expect(document.body.textContent).toContain(label)
    await act(() => root.render(picker()))
    expect(document.body.textContent).toContain('全部 ML 题目')
    expect(document.querySelector('[role="status"]')?.textContent).toContain('首轮期间已暂停 ML')
    config.pauseMl = false
    plugin.problems = () => [problem]
    plugin.extraProblems = () => [problem]
    await act(() => root.render(createElement(InterviewProgress, { plugin })))
    expect(document.body.textContent).toContain('首轮覆盖 · Sub-pattern · B · 最久未练优先')
    expect(document.body.textContent).toContain('本轮覆盖（不含暂停题） · 0 / 1')
    expect(document.body.textContent).toContain('LeetCode Core 1 / 1')
    await act(() => root.render(picker()))
    expect(document.querySelector('[role="status"]')?.textContent).toContain('未正式评级 0 · 本轮重练 1')
  } finally {
    await act(() => root.unmount())
    vi.unstubAllGlobals()
  }
})
