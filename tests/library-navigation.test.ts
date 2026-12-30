import { Window } from 'happy-dom'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { Setting } from 'obsidian'
import type CodingPlugin from '../src/main'
import { defaultSettings } from '../src/config'
import { parseProblem } from '../src/model'
import { PracticeSettings } from '../src/settings'
import { PracticeTabs } from '../src/ui/practice-tabs'

vi.mock('obsidian', () => ({ Modal: class {}, Menu: class {}, Notice: class {}, PluginSettingTab: class {} }))

const labels = ['LeetCode All', 'LeetCode Core', 'LeetCode Hot', 'LeetCode Design', 'LeetCode 75', 'LeetCode 100', 'LeetCode 150',
  'Blind 75', 'NeetCode 150', 'NeetCode 250']

it.each(['core', 'design', 'neetcode250', 'catalog'] as const)('renders the same daily scope choices with %s saved', practiceScope => {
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
  expect(Object.values(options)).toEqual([...labels, '全部 DSA',
    ...(practiceScope === 'catalog' ? ['LeetCode All（原始 600 题）'] : [])])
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

it('reflects draft ML pause changes in the ML section without changing the saved limits', () => {
  const plugin = {
    t: (_en: string, zh: string) => zh,
    config: { ...defaultSettings, studyMode: 'first-pass', pauseMl: true },
  } as unknown as CodingPlugin
  const rows = new PracticeSettings(plugin).getSettingDefinitions().flatMap(section => section.items)
  const ml = rows.find(row => row.name === 'ML 题单')!
  expect(ml.desc).toContain('首轮期间已暂停 ML')
  const control = { addOptions: vi.fn().mockReturnThis(), setValue: vi.fn().mockReturnThis(), onChange: vi.fn() }
  const el = { querySelectorAll: () => [] }
  const draw = (render: (d: typeof control) => void) => render(control)
  const setting = { settingEl: el, controlEl: el, addDropdown: draw, addToggle: draw, setDesc: vi.fn() }
  ml.render(setting as unknown as Setting)
  expect(control.addOptions.mock.calls[0][0].all).toBe('全部 ML 题目')
  rows.find(row => row.name === '首轮期间暂停 ML 每日出题和追加练习')!.render(setting as unknown as Setting)
  control.onChange.mock.calls.at(-1)![0](false)
  expect(setting.setDesc).toHaveBeenCalledWith(expect.stringContaining('只从已导入的 ML 题中选题'))
  expect(plugin.config).toMatchObject({ pauseMl: true, mlNewLimit: 1, mlReviewLimit: 2 })
})

it('shares the study lists across wide and compact navigation and keeps other DSA notes reachable', async () => {
  const dom = new Window()
  for (const key of ['window','document','navigator','HTMLElement','Element','Node','ResizeObserver','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'] as const)
    vi.stubGlobal(key, key === 'window' ? dom : dom[key])
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const problems = ['leetcode:981', 'leetcode:99999', 'custom:mine'].map(id => {
    const p = parseProblem(id + '.md', { problem_id: id, title: id, problem_sets: ['NeetCode250', 'NeetCode 250', 'Custom'] })
    if (typeof p === 'string') throw Error(p)
    return p
  })
  const plugin = {
    t: (en: string) => en, ready: true, problems: () => problems, identities: { conflicts: () => new Map() },
    today: () => ({ day: '2026-12-30', unavailable: new Map() }),
  } as unknown as CodingPlugin
  try {
    await act(() => root.render(createElement(PracticeTabs, { plugin, desk: document.createElement('div'), tab: 'dsa', change: vi.fn() })))
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.cp-list-switch button')]
    const compact = document.querySelector<HTMLSelectElement>('.cp-compact-pool')!
    expect(buttons.map(b => b.textContent)).toEqual(labels)
    expect([...compact.options].map(o => o.textContent!.split(' · ')[0])).toEqual(labels)
    const count = () => document.querySelectorAll('.cp-note-link').length
    expect(count()).toBe(2)
    const pattern = document.querySelector<HTMLSelectElement>('select[aria-label="All patterns"]')!
    await act(() => {
      pattern.value = 'Design'
      pattern.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    expect(count()).toBe(1)
    await act(() => buttons[labels.indexOf('LeetCode Design')].click())
    const hint = () => document.querySelector('.cp-muted[title]')?.getAttribute('title')
    expect(hint()).toBe('Design · 版本化查询')
    expect(compact.value).toBe('design')
    expect(count()).toBe(1)
    await act(() => {
      pattern.value = ''
      pattern.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    await act(() => buttons[1].click())
    expect(hint()).toBe('Binary Search · 左右边界')
    expect(document.querySelector('option[value="NeetCode250"]')?.textContent).toBe('NeetCode 250')
    expect(document.querySelector('option[value="NeetCode 250"]')?.textContent).toBe('NeetCode 250 (custom)')
    expect(document.querySelector('option[value="Custom"]')?.textContent).toBe('Custom')
    expect(compact.value).toBe('core')
    expect(count()).toBe(1)
    await act(() => {
      compact.value = 'hot100'
      compact.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    expect(buttons[labels.indexOf('LeetCode 100')].getAttribute('aria-pressed')).toBe('true')
    await act(() => document.querySelector<HTMLButtonElement>('.cp-page-heading button[aria-pressed]')!.click())
    expect(count()).toBe(3)
    expect(compact.value).toBe('algorithm')
    await act(() => root.render(createElement(PracticeTabs, { plugin, desk: document.createElement('div'), tab: 'ml', change: vi.fn() })))
    const ml = document.querySelector('[aria-label="ML library"]')!
    expect(ml.querySelector('.cp-compact-pool option')?.textContent).toBe('All ML problems · 0')
    expect(ml.querySelector('.cp-library-progress strong')?.textContent).toBe('Coverage for All ML problems')
  } finally {
    await act(() => root.unmount())
    vi.unstubAllGlobals()
  }
})
