import { afterEach, describe, expect, it, vi } from 'vitest'
import type { App, PluginManifest } from 'obsidian'
import CodingPlugin from '../src/main'
import { defaultSettings, legacyFolder, queueRules } from '../src/config'
import { parseProblem, type Limits } from '../src/model'

vi.mock('obsidian', () => ({
  Plugin: class {
    addStatusBarItem() { return { createEl: () => ({ addClass() {}, setText() {}, setAttribute() {} }) } }
    registerDomEvent() {} registerView() {} addSettingTab() {} addRibbonIcon() {} addCommand() {} registerEvent() {} registerInterval() {}
  },
  ItemView: class {}, Modal: class {}, PluginSettingTab: class {}, debounce: (fn: unknown) => fn, getLanguage: () => 'en',
}))

const day = '2026-11-28', tomorrow = '2026-11-29'
const problems = [1, 2, 3, 4].map(n => {
  const p = parseProblem(n + '.md', { problem_id: 'leetcode:' + n, title: String(n), problem_sets: n > 2 ? ['Blind75'] : [] }, '')
  if (typeof p === 'string') throw new Error(p)
  return p
})
const rules: Limits = { ...queueRules(defaultSettings), practiceScope: 'blind75', newLimit: 1 }

async function load(date = day, data: Record<string, unknown> = {}, folders: string[] = []) {
  vi.stubGlobal('window', { setInterval: () => 0 })
  const app = { vault: { on() {}, getFolderByPath: (path: string) => folders.includes(path) ? { path } : null }, metadataCache: { on() {} }, workspace: { on() {}, onLayoutReady() {}, getLeavesOfType: () => [] } } as unknown as App
  const plugin = new CodingPlugin(app, {} as PluginManifest)
  plugin.app = app
  plugin.day = () => date
  plugin.problems = () => problems
  plugin.loadData = async () => data
  plugin.saveData = async value => { data = JSON.parse(JSON.stringify(value)) }
  await plugin.onload()
  plugin.ready = true
  return { plugin, data: () => data, advance: () => { date = tomorrow } }
}

afterEach(() => vi.unstubAllGlobals())

it('uses the generic folder in a new vault and preserves legacy or explicit destinations', async () => {
  expect((await load()).plugin.folder).toBe('Coding/Problems')
  expect((await load(day, {}, [legacyFolder])).plugin.folder).toBe(legacyFolder)
  expect((await load(day, { settings: { folder: 'Custom' } }, [legacyFolder])).plugin.folder).toBe('Custom')
})

describe('requesting extra practice', () => {
  it('only allows adding to an empty queue, revalidates the preview and persists the batch', async () => {
    const { plugin, data } = await load()
    expect(plugin.extraProblems(2)).toEqual([])
    for (const p of plugin.pending()) await plugin.skipToday(p.id)
    await plugin.saveRules({ ...rules, newLimit: 0 }, 'tomorrow', day)
    expect(plugin.extraProblems(0)).toEqual([])
    expect(plugin.extraProblems(1.5)).toEqual([])
    expect(plugin.extraProblems(5)).toEqual(problems.slice(2))
    const expected = problems.slice(2).map(p => p.id)
    expect(await plugin.addExtraProblems(5, tomorrow, expected)).toBe(0)
    expect(await plugin.addExtraProblems(5, day, [...expected].reverse())).toBe(0)
    expect(await Promise.all([plugin.addExtraProblems(5, day, expected), plugin.addExtraProblems(5, day, expected)])).toEqual([2, 0])
    const reopened = (await load(day, data())).plugin
    expect(reopened.pending()).toEqual(problems.slice(2))
    expect(reopened.extraProblems(1)).toEqual([])
  })
})

describe('saving daily rules', () => {
  it('previews only pending changes, preserves manual additions and clears an explicit move on apply', async () => {
    const { plugin, data } = await load()
    await plugin.addToQueue(problems[3].id)
    expect(plugin.previewRules(rules)).toEqual({ day, removed: 2, added: 1, clearsOrder: false })
    await plugin.moveToTop(problems[1].id)
    const preview = plugin.previewRules(rules)
    expect(preview).toEqual({ day, removed: 2, added: 1, clearsOrder: true })
    expect(plugin.pending()).toEqual([problems[1], problems[0], problems[3]])
    expect(await plugin.saveRules(rules, 'now', day, preview)).toBe(true)
    expect(plugin.pending()).toEqual([problems[2], problems[3]])
    expect(data()).not.toHaveProperty('order')
  })

  it('keeps the current queue and order through a same-day restart and activates after midnight or a later cold start', async () => {
    const { plugin, data, advance } = await load()
    await plugin.moveToTop(problems[1].id)
    expect(await plugin.saveRules(rules, 'tomorrow', day)).toBe(true)
    const saved = data()
    const restarted = await load(day, saved)
    expect(restarted.plugin.pending()).toEqual([problems[1], problems[0]])
    expect(restarted.plugin.scheduledRules).toEqual({ from: tomorrow, rules })
    expect(plugin.config.practiceScope).toBe('all')
    advance()
    expect(plugin.pending()).toEqual([problems[2]])
    expect(plugin.scheduledRules).toBeUndefined()
    expect((await load('2026-12-01', saved)).plugin.pending()).toEqual([problems[2]])
  })

  it('replaces a scheduled set and can bring it forward without leaking drafts to active settings', async () => {
    const { plugin, data } = await load()
    await plugin.saveRules(rules, 'tomorrow', day)
    const changed = { ...rules, newLimit: 2 }
    await plugin.saveRules(changed, 'tomorrow', day)
    expect(data().scheduledRules).toEqual({ from: tomorrow, rules: changed })
    expect(plugin.pending()).toEqual(problems.slice(0, 2))
    await plugin.saveRules(changed, 'now', day, plugin.previewRules(changed))
    expect(data()).not.toHaveProperty('scheduledRules')
    expect(plugin.pending()).toEqual(problems.slice(2))
  })

  it('requires a new preview after a manual reorder and never applies unconfirmed counts or a stale date', async () => {
    const { plugin, advance } = await load()
    const preview = plugin.previewRules(rules)
    await plugin.moveToTop(problems[1].id)
    expect(await plugin.saveRules(rules, 'now', day, preview)).toBe(false)
    const next = plugin.previewRules(rules)
    await plugin.skipToday(problems[0].id)
    expect(await plugin.saveRules(rules, 'now', day, next)).toBe(false)
    advance()
    expect(await plugin.saveRules(rules, 'tomorrow', day)).toBe(false)
    expect(plugin.config.practiceScope).toBe('all')
  })

  it('keeps active rules, order and the previous schedule after a failed write and permits retry', async () => {
    const { plugin } = await load()
    await plugin.moveToTop(problems[1].id)
    await plugin.saveRules(rules, 'tomorrow', day)
    const before = plugin.pending(), preview = plugin.previewRules(rules)
    vi.spyOn(plugin, 'saveData').mockRejectedValueOnce(new Error('disk full'))
    await expect(plugin.saveRules(rules, 'now', day, preview)).rejects.toThrow('disk full')
    expect(plugin.pending()).toEqual(before)
    expect(plugin.config.practiceScope).toBe('all')
    expect(plugin.scheduledRules?.from).toBe(tomorrow)
    expect(await plugin.saveRules(rules, 'now', day, preview)).toBe(true)
  })
})
