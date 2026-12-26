import { Window } from 'happy-dom'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { QueueHeading, SessionEnd } from '../src/ui/queue-heading'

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
