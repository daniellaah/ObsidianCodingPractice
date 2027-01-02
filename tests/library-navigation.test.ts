import { Window } from 'happy-dom'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { Setting } from 'obsidian'
import type CodingPlugin from '../src/main'
import { defaultSettings } from '../src/config'
import { studySkill } from '../src/interview'
import { parseProblem } from '../src/model'
import { PracticeSettings } from '../src/settings'
import { ProblemLink } from '../src/ui/practice-card'
import { LearningProgress } from '../src/ui/learning-progress'
import { PracticeTabs } from '../src/ui/practice-tabs'

vi.mock('obsidian', () => ({ Modal: class {}, Menu: class {}, Notice: class {}, PluginSettingTab: class {} }))

const labels = ['LeetCode All', 'LeetCode Core', 'LeetCode Hot', 'LeetCode Design', 'LeetCode 75', 'LeetCode 100', 'LeetCode 150',
  'Blind 75', 'NeetCode 150', 'NeetCode 250']

it.each(['core', 'design', 'neetcode250'] as const)('renders the same daily scope choices with %s saved', practiceScope => {
  const plugin = {
    t: (_en: string, zh: string) => zh,
    config: { ...defaultSettings, practiceScope },
  } as unknown as CodingPlugin
  const rows = new PracticeSettings(plugin).getSettingDefinitions().flatMap(section => section.items)
  const dropdown = { addOptions: vi.fn().mockReturnThis(), setValue: vi.fn().mockReturnThis(), onChange: vi.fn() }
  const el = { querySelectorAll: () => [] }
  rows.find(row => row.name === '每日练习范围')!.render({
    settingEl: el, controlEl: el, addDropdown: (draw: (d: typeof dropdown) => void) => draw(dropdown),
  } as unknown as Setting)
  const options = dropdown.addOptions.mock.calls[0][0]
  expect(Object.values(options)).toEqual(labels)
  expect(dropdown.setValue).toHaveBeenCalledWith(practiceScope)
  expect(options.hot100).toBe('LeetCode 100')
  expect(options.top150).toBe('LeetCode 150')
})

it.each(['first-pass','sprint','maintenance','consolidate'] as const)('shows the correct sub-pattern strategy for %s', studyMode => {
  const plugin = {
    t: (_en: string, zh: string) => zh,
    config: { ...defaultSettings, studyMode },
  } as unknown as CodingPlugin
  const tab = new PracticeSettings(plugin)
  const render = () => tab.getSettingDefinitions().flatMap(section => section.items)
    .find(row => row.name === 'Sub-pattern 选择策略')
  if (studyMode === 'maintenance' || studyMode === 'consolidate') {
    expect(render()).toBeUndefined()
    return
  }
  const dropdown = { addOptions: vi.fn().mockReturnThis(), setValue: vi.fn().mockReturnThis(), onChange: vi.fn() }
  const el = { querySelectorAll: () => [] }
  const setting = { settingEl: el, controlEl: el, addDropdown: (draw: (d: typeof dropdown) => void) => draw(dropdown) } as unknown as Setting
  render()!.render(setting)
  expect(Object.keys(dropdown.addOptions.mock.calls[0][0])).toEqual(['heat','least-recent','heat-band'])
  expect(dropdown.setValue).toHaveBeenCalledWith(studyMode === 'first-pass' ? 'least-recent' : 'heat')
  dropdown.onChange.mock.calls[0][0]('heat-band')
  render()!.render(setting)
  expect(dropdown.setValue).toHaveBeenLastCalledWith('heat-band')
  expect(plugin.config.firstPassSkillStrategy).toBe('least-recent')
})

async function withLibrary(test: (root: ReturnType<typeof createRoot>) => Promise<void>) {
  const dom = new Window()
  for (const key of ['window','document','navigator','HTMLElement','Element','Node','ResizeObserver','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'] as const)
    vi.stubGlobal(key, key === 'window' ? dom : dom[key])
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  try {
    await test(root)
  } finally {
    await act(() => root.unmount())
    vi.unstubAllGlobals()
  }
}

it('adds a problem with a labeled plus and preserves unavailable and suspended states', () => withLibrary(async root => {
  const problems = ['Available', 'Queued', 'Completed', 'Paused'].map((title, index) => {
    const p = parseProblem(title + '.md', { problem_id: 'leetcode:' + (index + 1), title, suspended: title === 'Paused' })
    if (typeof p === 'string') throw Error(p)
    return p
  })
  const addToQueue = vi.fn().mockResolvedValue(true)
  const plugin = {
    t: (_en: string, zh: string) => zh, ready: true, problems: () => problems, identities: { conflicts: () => new Map() },
    today: () => ({ day: '2026-12-30', unavailable: new Map([['leetcode:2','queued'], ['leetcode:3','done']]) }),
    run: (action: () => Promise<void>) => action(), addToQueue,
  } as unknown as CodingPlugin
  await act(() => root.render(createElement(PracticeTabs, { plugin, desk: document.createElement('div'), tab: 'leetcode', change: vi.fn() })))
  const buttons = document.querySelectorAll<HTMLButtonElement>('.cp-row-action button')
  expect(buttons).toHaveLength(2)
  expect(buttons[0].title).toBe('加入今日练习队列')
  expect(buttons[0].getAttribute('aria-label')).toContain('Available')
  expect(buttons[0].textContent).toBe('')
  expect(buttons[0].querySelector('svg.lucide-plus')).not.toBeNull()
  await act(() => buttons[0].click())
  expect(addToQueue).toHaveBeenCalledExactlyOnceWith('leetcode:1')
  expect(buttons[1].textContent).toBe('恢复复习')
  expect([...document.querySelectorAll('.cp-row-action span')].map(node => node.textContent)).toEqual(['已在队列', '今天已完成'])
}))

it('shares the study lists across wide and compact navigation without a second all-problems filter', () => withLibrary(async root => {
  const problems = ['leetcode:981', 'leetcode:99999'].map(id => {
    const p = parseProblem(id + '.md', { problem_id: id, title: id, problem_sets: ['NeetCode250', 'NeetCode 250', 'Custom'] })
    if (typeof p === 'string') throw Error(p)
    return p
  })
  const plugin = {
    t: (en: string) => en, ready: true, problems: () => problems, identities: { conflicts: () => new Map(), blockedPaths: () => [] },
    day: () => '2026-12-30', queueStatus: () => undefined,
    today: () => ({ day: '2026-12-30', unavailable: new Map() }),
  } as unknown as CodingPlugin
  await act(() => root.render(createElement(PracticeTabs, { plugin, desk: document.createElement('div'), tab: 'leetcode', change: vi.fn() })))
  const lists = document.querySelectorAll<HTMLSelectElement>('[aria-label="Study list"]')
  expect(lists).toHaveLength(1)
  const list = lists[0]
  expect([...list.options].map(o => o.textContent!.split(' · ')[0])).toEqual(labels)
  expect(list.options[0].textContent).toBe('LeetCode All · 2')
  expect(document.querySelector('.cp-library-summary')!.textContent).not.toContain('Most companies first')
  expect(document.querySelector('.cp-table tbody')!.textContent).not.toContain('Companies')
  // In All, #981 has a different study skill from its Design sub-pattern.
  expect(studySkill(problems[0])).toBe('Lower and Upper Bounds')
  expect(document.querySelector('.cp-table tbody')!.textContent).not.toContain(studySkill(problems[0]))
  expect(document.querySelector('.cp-techniques')?.textContent).toBe('Versioned Queries')
  const choose = (key: string) => act(() => {
    list.value = key
    list.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  const count = () => document.querySelectorAll('.cp-note-link').length
  expect(count()).toBe(2)
  const pattern = document.querySelector<HTMLSelectElement>('select[aria-label="All patterns"]')!
  await act(() => {
    pattern.value = 'Design'
    pattern.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  expect(count()).toBe(1)
  await choose('design')
  const skill = () => document.querySelector('.cp-table td:nth-child(3)')?.textContent
  expect(skill()).toBe('Versioned Queries')
  expect(document.querySelector('.cp-table td .cp-muted')).toBeNull()
  expect(list.value).toBe('design')
  expect(count()).toBe(1)
  await act(() => {
    pattern.value = ''
    pattern.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  await choose('core')
  expect(skill()).toContain('Lower and Upper Bounds')
  expect(document.querySelector('option[value="NeetCode250"]')?.textContent).toBe('NeetCode 250')
  expect(document.querySelector('option[value="NeetCode 250"]')?.textContent).toBe('NeetCode 250 (custom)')
  expect(document.querySelector('option[value="Custom"]')?.textContent).toBe('Custom')
  expect(list.value).toBe('core')
  expect(count()).toBe(1)
  await choose('hot100')
  expect(list.value).toBe('hot100')
  expect([...document.querySelectorAll('[role="tab"]')].map(tab => tab.textContent)).toEqual(['Practice', 'LeetCode', 'Patterns', 'Activity'])
  await act(() => root.render(createElement(PracticeTabs, { plugin, desk: document.createElement('div'), tab: 'patterns', change: vi.fn() })))
  const design = document.querySelector<HTMLButtonElement>('.cp-pattern-layout nav button')!
  await act(() => design.click())
  expect(document.querySelector('.cp-pattern-section')!.textContent).toContain('Versioned Queries')
  const toggle = document.querySelector<HTMLButtonElement>('.cp-pattern-section button')!
  expect(document.querySelector('.cp-pattern-link')?.textContent).toContain('981')
  await act(() => toggle.click())
  expect(document.querySelector('.cp-pattern-link')).toBeNull()
}))

it('keeps Control-click on the source link separate from the row menu', () => withLibrary(async root => {
  const menu = vi.fn()
  await act(() => root.render(createElement('div', { onContextMenu: menu },
    createElement(ProblemLink, { compact: true, label: 'Source', url: 'https://leetcode.com/problems/two-sum/' }))))
  const link = document.querySelector('.cp-source-link')!
  link.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, ctrlKey: true, button: 0 }))
  expect(menu).not.toHaveBeenCalled()
  link.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, button: 2 }))
  expect(menu).toHaveBeenCalledOnce()
}))

it('keeps mastery shortcuts, row markers and the review dropdown in sync', () => withLibrary(async root => {
  const problems = [[], ['01 again'], ['01 hard'], ['01 good'], ['01 good','08 easy']].map((log,i) => {
    const p = parseProblem(i + '.md', { problem_id: 'leetcode:' + (i + 1), title: 'Test',
      source: i === 0 ? 'https://leetcode.com/problems/two-sum/' : undefined,
      practice_log: log.map(entry => '2026-01-' + entry) })
    if (typeof p === 'string') throw Error(p)
    return p
  })
  const plugin = {
    t: (en: string) => en, ready: true, problems: () => problems, identities: { conflicts: () => new Map() },
    today: () => ({ day: '2026-01-03', unavailable: new Map() }),
  } as unknown as CodingPlugin
  await act(() => root.render(createElement(PracticeTabs, { plugin, desk: document.createElement('div'), tab: 'leetcode', change: vi.fn() })))
  const scope = document.querySelector<HTMLSelectElement>('[aria-label="Review status"]')!
  const weak = document.querySelector<HTMLButtonElement>('.cp-mastery-filters [data-level="weak"]')!.closest('button')!
  const rows = () => [...document.querySelectorAll('.cp-library-title [role="img"]')].map(el => el.getAttribute('aria-label'))
  expect(rows()).toHaveLength(5)
  const bar = document.querySelector('.cp-distribution')!
  expect(bar.children).toHaveLength(5)
  expect(document.querySelector('.cp-source-link')?.getAttribute('href')).toContain('/two-sum')
  await act(() => weak.click())
  expect(bar.children).toHaveLength(5)
  expect(document.querySelector('.cp-source-link')).toBeNull()
  expect(scope.value).toBe('weak')
  expect(rows()).toEqual(['Weak'])
  for (const [value, expected] of [['struggling',['Weak','Learning']], ['mastered',['Mastered']], ['due',['Weak']]] as const) {
    await act(() => {
      scope.value = value
      scope.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    expect(rows()).toEqual(expected)
    expect(weak.getAttribute('aria-pressed')).toBe('false')
  }
  await act(() => document.querySelector<HTMLButtonElement>('.cp-mastery-filters button')!.click())
  expect(rows()).toHaveLength(5)
}))

it('sorts by weak problems and counts multi-tagged problems once per pattern', () => withLibrary(async root => {
  const problems = ['again','good','easy','hard'].map((rating,i) => {
    const p = parseProblem(i + '.md', { problem_id: 'leetcode:' + (90001 + i), title: 'Sample ' + i,
      patterns: [i === 3 ? 'Alpha' : 'Beta'], subpatterns: ['Main','Extra'],
      practice_log: ['2026-01-01 good', (i === 3 ? '2026-01-08 ' : '2026-01-09 ') + rating] })
    if (typeof p === 'string') throw Error(p)
    return p
  })
  const plugin = { t: (en: string) => en, ready: true, problems: () => problems,
    identities: { blockedPaths: () => [] }, day: () => '2026-12-30', queueStatus: () => undefined } as unknown as CodingPlugin
  await act(() => root.render(createElement(PracticeTabs, { plugin, desk: document.createElement('div'), tab: 'patterns', change: vi.fn() })))
  const summary = () => document.querySelector('.cp-pattern-stats')!.textContent
  expect(summary()).toContain('Too few samples')
  const sort = document.querySelector<HTMLSelectElement>('select[aria-label="Sort groups"]')!
  await act(() => {
    sort.value = 'weak'
    sort.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  expect(summary()).toContain('Practiced 3/3')
  expect(summary()).toContain('Weak 1')
  expect(summary()).toContain('Mastery 67%')
  expect(document.querySelector('.cp-section-stats')!.textContent).toContain('Mastered 2')
  expect(document.querySelector('.cp-pattern-link [aria-label="Weak"]')).not.toBeNull()
  for (const [option, date] of [['oldest','2026-01-08'], ['recent','2026-01-09']]) {
    await act(() => {
      sort.value = option
      sort.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    expect(summary()).toContain(date)
    expect(document.querySelector('.cp-section-stats')!.textContent).toContain(date)
  }
}))

it('targets weak problems first and offers distinct eligible selections across sections', () => withLibrary(async root => {
  const problems = ['good','hard','again','again',''].map((rating,i) => {
    const p = parseProblem(i + '.md', { problem_id: 'leetcode:' + (90001 + i), title: 'Example ' + i,
      patterns: ['Sample'], subpatterns: i < 2 ? ['Main','Extra'] : ['Main'],
      practice_log: rating ? ['2026-01-09 ' + rating] : [] })
    if (typeof p === 'string') throw Error(p)
    return p
  })
  const addBatchToQueue = vi.fn().mockResolvedValue(3)
  const plugin = { t: (en: string) => en, ready: true, problems: () => problems, folder: 'Test',
    day: () => '2026-01-10', queueStatus: (p: { id: string }) => p.id === problems[2].id ? 'queued' : undefined,
    identities: { blockedPaths: () => [] }, run: (action: () => Promise<void>) => action(), addBatchToQueue } as unknown as CodingPlugin
  await act(() => root.render(createElement(PracticeTabs, { plugin, desk: document.createElement('div'), tab: 'patterns', change: vi.fn() })))
  const [add, batch] = document.querySelectorAll<HTMLButtonElement>('.cp-drill-actions button')
  await act(() => add.click())
  expect(addBatchToQueue).toHaveBeenCalledWith([problems[3].id, problems[1].id, problems[4].id], '2026-01-10', 'Test')
  await act(() => batch.click())
  expect(document.querySelectorAll('.cp-drill-options input')).toHaveLength(4)
  await act(() => document.querySelector<HTMLInputElement>('.cp-pattern-practice input')!.click())
  expect(add.textContent).toContain('4')
  await act(() => add.click())
  expect(addBatchToQueue.mock.calls[1][0]).toEqual([3,1,4,0].map(i => problems[i].id))
}))

it('lets Activity target current weak questions even outside the selected trend period', () => withLibrary(async root => {
  const p = parseProblem('x.md', { problem_id: 'leetcode:99999', title: 'Example',
    patterns: ['Graph'], subpatterns: ['DFS'], practice_log: ['2026-01-01 again'] })
  if (typeof p === 'string') throw Error(p)
  const addBatchToQueue = vi.fn().mockResolvedValue(1)
  const day = '2026-01-31'
  const plugin = { t: (en: string) => en, config: defaultSettings, folder: 'Test', day: () => day,
    problems: () => [p], queueStatus: () => undefined, identities: { blockedPaths: () => [] },
    run: (action: () => Promise<void>) => action(), addBatchToQueue } as unknown as CodingPlugin
  await act(() => root.render(createElement(LearningProgress, { plugin, day })))
  await act(() => document.querySelector<HTMLButtonElement>('.cp-trends [aria-pressed=false]')!.click())
  expect(document.querySelector('.cp-trend-dates')?.textContent).toContain('2026-01-25')
  expect(document.querySelector('.cp-topic summary')?.textContent).toContain('Graph / DFS')
  await act(() => document.querySelector<HTMLButtonElement>('.cp-topic .cp-drill-actions button')!.click())
  expect(addBatchToQueue).toHaveBeenCalledExactlyOnceWith([p.id], day, 'Test')
}))
