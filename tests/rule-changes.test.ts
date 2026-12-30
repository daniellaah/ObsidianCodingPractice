import { afterEach, describe, expect, it, vi } from 'vitest'
import type { App, PluginManifest, WorkspaceLeaf } from 'obsidian'
import CodingPlugin from '../src/main'
import { defaultSettings, legacyFolder, queueRules } from '../src/config'
import { parseProblem, type Limits } from '../src/model'
import { PracticeView } from '../src/practice-view'

vi.mock('obsidian', () => ({
  Plugin: class {
    addStatusBarItem() { return { createEl: () => ({ addClass() {}, setText() {}, setAttribute() {} }) } }
    registerDomEvent() {} registerView() {} addSettingTab() {} addRibbonIcon() {} addCommand() {} registerEvent() {} registerInterval() {}
  },
  ItemView: class {}, Modal: class {}, PluginSettingTab: class {}, debounce: (fn: unknown) => fn, getLanguage: () => 'en',
}))

const day = '2026-11-28', tomorrow = '2026-11-29'
const problems = [1, 2, 3, 4].map(n => {
  const p = parseProblem(n + '.md', { problem_id: 'leetcode:' + n, title: String(n), problem_sets: n > 2 ? ['Blind75'] : [] })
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
  vi.spyOn(plugin, 'ready', 'get').mockReturnValue(true)
  return { plugin, data: () => data, advance: () => { date = tomorrow } }
}

afterEach(() => vi.unstubAllGlobals())

it('uses the generic folder in a new vault and preserves legacy or explicit destinations', async () => {
  expect((await load()).plugin.folder).toBe('Coding/Problems')
  expect((await load(day, {}, [legacyFolder])).plugin.folder).toBe(legacyFolder)
  expect((await load(day, { settings: { folder: 'Custom' } }, [legacyFolder])).plugin.folder).toBe('Custom')
})

it('clears only pending rows and permits a fresh manual selection after reopening', async () => {
  const { plugin, data } = await load()
  const [done, skipped, manual] = problems
  const rated = { ...done, attempts: [{ date: day, rating: 'good' as const, scheduled: true }] }
  await plugin.skipToday(skipped.id)
  await plugin.addToQueue(manual.id)
  const reopened = await load(day, data())
  const library = [rated, ...problems.slice(1)]
  reopened.plugin.problems = () => library
  expect(reopened.plugin.pending()).toEqual([manual])
  expect(await reopened.plugin.clearQueue(tomorrow, plugin.folder)).toBe(false)
  expect(await reopened.plugin.clearQueue(day, 'Other')).toBe(false)
  expect(await reopened.plugin.clearQueue(day, plugin.folder)).toBe(true)
  const restored = (await load(day, reopened.data())).plugin
  restored.problems = () => library
  expect(restored.pending()).toEqual([])
  expect(restored.today().plan.done).toEqual([rated])
  expect(restored.today().skipped).toEqual([skipped])
  expect(await restored.clearQueue(day, restored.folder)).toBe(false)
  expect(await restored.addToQueue(manual.id)).toBe(1)
  expect(restored.pending()).toEqual([manual])
})

it('reserves pending problems until the clear is saved and releases them after a write failure', async () => {
  const { plugin } = await load()
  const [problem] = plugin.pending()
  await plugin.moveToTop(plugin.pending()[1].id)
  let rejectSave!: (error: Error) => void
  const saving = new Promise<void>((_, reject) => { rejectSave = reject })
  let startSave!: () => void
  const started = new Promise<void>(resolve => { startSave = resolve })
  vi.spyOn(plugin, 'saveData').mockImplementationOnce(() => {
    startSave()
    return saving
  })
  const clear = plugin.clearQueue(day, plugin.folder)
  await started
  expect(await plugin.rate(problem, 'good')).toBe(false)
  rejectSave(new Error('disk full'))
  await expect(clear).rejects.toThrow('disk full')
  expect(plugin.pending()).toContain(problem)
  expect(plugin.locks.busy(problem.id)).toBe(false)
  expect(await plugin.clearQueue(day, plugin.folder)).toBe(true)
  expect(plugin.pending()).toEqual([])
})

describe('requesting extra practice', () => {
  it('only allows adding to an empty queue, revalidates the preview and persists the batch', async () => {
    const { plugin, data } = await load()
    expect(plugin.extraProblems(2)).toEqual([])
    for (const p of plugin.pending()) await plugin.skipToday(p.id)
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
  it('migrates the skill toggle and saves the two mode choices without replanning', async () => {
    const { plugin, data } = await load(day, {
      settings: { studyMode: 'first-pass', rotateSkills: true },
      scheduledRules: { from: tomorrow, rules: { studyMode: 'first-pass', rotateSkills: false } },
    })
    expect(plugin.config.firstPassSkillStrategy).toBe('least-recent')
    expect(plugin.config.sprintSkillStrategy).toBe('heat')
    expect(plugin.scheduledRules?.rules.firstPassSkillStrategy).toBe('heat')
    const before = plugin.pending()
    const next = { ...queueRules(plugin.config), firstPassSkillStrategy: 'heat-band' as const,
      sprintSkillStrategy: 'least-recent' as const }
    expect(await plugin.saveRules(next, day)).toBe(true)
    const reopened = (await load(day, data())).plugin
    expect(queueRules(reopened.config)).toEqual(next)
    expect(reopened.pending()).toEqual(before)
    expect(data().settings).not.toHaveProperty('rotateSkills')
    const invalid = await load(day, { settings: { firstPassSkillStrategy: 'other', sprintSkillStrategy: null } })
    expect(queueRules(invalid.plugin.config)).toEqual(queueRules(defaultSettings))
  })

  it('upgrades active and pending legacy rules and preserves a saved random order across restart', async () => {
    const legacy = { selectionMode: 'pattern', newPolicy: 'difficulty', reviewPolicy: 'weakest', reviewsPerNew: 4 }
    const { plugin, data } = await load(day, {
      settings: { ...legacy, newLimit: 3, mixPolicy: 'interleave' },
      scheduledRules: { from: tomorrow, rules: { ...legacy, ...rules } },
    })
    expect(queueRules(plugin.config)).toEqual({ ...queueRules(defaultSettings), newLimit: 3, mixPolicy: 'interleave' })
    expect(plugin.scheduledRules).toEqual({ from: tomorrow, rules })
    const random = { ...queueRules(plugin.config), mixPolicy: 'random' as const }
    const initial = plugin.pending()
    expect(await plugin.saveRules(random, day)).toBe(true)
    const ordered = plugin.pending()
    expect(ordered).toEqual(initial)
    expect((await load(day, data())).plugin.pending()).toEqual(ordered)
  })

  it('puts specified problems first and preserves manual edits when new rules take effect', async () => {
    const { plugin, data } = await load()
    const initial = plugin.pending()
    expect(await plugin.addToQueue(problems[3].id)).toBe(1)
    expect(plugin.pending()).toEqual([problems[3], ...initial])
    expect(await plugin.addToQueue(problems[3].id)).toBe(0)
    await plugin.moveToTop(problems[1].id)
    const expected = [problems[1], problems[3], problems[0]]
    expect(plugin.pending()).toEqual(expected)
    expect(await plugin.saveRules(rules, day)).toBe(true)
    expect(plugin.pending()).toEqual(expected)
    expect((await load(day, data())).plugin.pending()).toEqual(expected)
  })

  it('keeps the current queue and order through a same-day restart and activates after midnight or a later cold start', async () => {
    const { plugin, data, advance } = await load(day, { scheduledRules: { from: tomorrow, rules } })
    await plugin.moveToTop(problems[1].id)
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

  it('supersedes a legacy schedule and applies saved rules to the next batch and day', async () => {
    const { plugin, data, advance } = await load(day, { scheduledRules: { from: tomorrow, rules } })
    const before = plugin.pending()
    const changed = { ...rules, newLimit: 2 }
    expect(await plugin.saveRules(changed, day)).toBe(true)
    expect(data()).not.toHaveProperty('scheduledRules')
    expect(plugin.pending()).toEqual(before)
    expect(plugin.config.practiceScope).toBe('blind75')
    for (const p of before) await plugin.skipToday(p.id)
    expect(plugin.extraProblems(10)).toEqual(problems.slice(2))
    advance()
    expect(plugin.pending()).toEqual(problems.slice(2))
  })

  it('preserves skips, and retries a failed replan with the saved rules and original queue intact', async () => {
    const { plugin, data } = await load()
    await plugin.skipToday(problems[0].id)
    await plugin.addToQueue(problems[3].id)
    const before = plugin.pending()
    const changed = { ...queueRules(defaultSettings), newLimit: 1 }
    await plugin.saveRules(changed, day)
    vi.spyOn(plugin, 'saveData').mockRejectedValueOnce(new Error('disk full'))
    await expect(plugin.replanToday(day, plugin.folder, changed)).rejects.toThrow('disk full')
    const restored = (await load(day, data())).plugin
    expect(restored.config.newLimit).toBe(1)
    expect(restored.pending()).toEqual(before)
    expect(await plugin.replanToday(day, plugin.folder, changed)).toBe(true)
    expect(plugin.pending()).toEqual([problems[1]])
    expect(plugin.today().skipped).toEqual([problems[0]])
    await plugin.undoSkip(problems[0].id, day, plugin.folder)
    expect(plugin.pending()).toContain(problems[0])
  })

  it('ignores a replan confirmation for a different date, folder or superseded rules', async () => {
    const { plugin, advance } = await load()
    const before = plugin.pending()
    await plugin.saveRules(rules, day)
    expect(await plugin.replanToday(day, 'Other', rules)).toBe(false)
    expect(await plugin.replanToday(day, plugin.folder, queueRules(defaultSettings))).toBe(false)
    expect(plugin.pending()).toEqual(before)
    advance()
    expect(await plugin.replanToday(day, plugin.folder, rules)).toBe(false)
    expect(plugin.pending()).toEqual([problems[2]])
  })

  it('rejects a rule confirmation from a previous day', async () => {
    const { plugin, advance } = await load()
    advance()
    expect(await plugin.saveRules(rules, day)).toBe(false)
    expect(plugin.config.practiceScope).toBe('all')
  })

  it('keeps active rules, order and the previous schedule after a failed write and permits retry', async () => {
    const { plugin } = await load(day, { scheduledRules: { from: tomorrow, rules } })
    await plugin.moveToTop(problems[1].id)
    const before = plugin.pending()
    vi.spyOn(plugin, 'saveData').mockRejectedValueOnce(new Error('disk full'))
    await expect(plugin.saveRules(rules, day)).rejects.toThrow('disk full')
    expect(plugin.pending()).toEqual(before)
    expect(plugin.config.practiceScope).toBe('all')
    expect(plugin.scheduledRules?.from).toBe(tomorrow)
    expect(await plugin.saveRules(rules, day)).toBe(true)
  })
})

it('recovers legacy manual order, skips and additions into a saved queue', async () => {
  const first = problems[0], skipped = problems[1], added = problems[3]
  const { plugin, data } = await load(day, {
    order: { day, ids: [added.id, skipped.id, first.id] },
    skips: [{ id: skipped.id, kind: 'fresh', on: day }],
    added: [{ id: added.id, on: day }],
  })
  expect(plugin.pending()).toEqual([added, first])
  await plugin.undoSkip(skipped.id, day, plugin.folder)
  expect((await load(day, data())).plugin.pending()).toEqual([added, skipped, first])
})

it('retries an unsuccessful queue edit without losing positions or adding duplicates', async () => {
  const { plugin, data } = await load()
  const original = plugin.pending()
  await plugin.persist()
  vi.spyOn(plugin, 'saveData').mockRejectedValueOnce(new Error('disk full'))
  await expect(plugin.addToQueue(problems[3].id)).rejects.toThrow('disk full')
  expect(plugin.pending()).toEqual(original)
  expect(await Promise.all([plugin.addToQueue(problems[3].id), plugin.addToQueue(problems[3].id)])).toEqual([1, 0])
  expect((await load(day, data())).plugin.pending()).toEqual([problems[3], ...original])
})

describe('resuming practice', () => {
  it('clears the current card when the last pending problem is rated outside the view', async () => {
    const { plugin } = await load(day, { settings: { newLimit: 1 } })
    const view = new PracticeView({} as WorkspaceLeaf, plugin)
    const selected = () => view['queueSelection'](day, plugin.folder, plugin.pending())
    expect(selected()).toBe(problems[0])

    const rated = { ...problems[0], attempts: [{ date: day, rating: 'good' as const, scheduled: true }] }
    plugin.problems = () => [rated, ...problems.slice(1)]
    await plugin.settingsChanged(false, false)
    expect(plugin.today().plan.done).toEqual([rated])
    expect(plugin.pending()).toEqual([])
    expect(selected()).toBeUndefined()
    expect(view.currentProblem()).toBeUndefined()
    expect(plugin.resumeId()).toBe('')
  })

  it('restores the displayed default after reordering and remembers its replacement if it leaves the queue', async () => {
    const { plugin, data } = await load()
    const view = new PracticeView({} as WorkspaceLeaf, plugin)
    const selected = () => view['queueSelection'](day, plugin.folder, plugin.pending())
    expect(selected()).toBe(problems[0])
    await plugin.moveToTop(problems[1].id)
    expect(selected()).toBe(problems[0])

    const reopened = (await load(day, data())).plugin
    const reopenedView = new PracticeView({} as WorkspaceLeaf, reopened)
    expect(reopenedView['queueSelection'](day, reopened.folder, reopened.pending())).toBe(problems[0])
    await plugin.skipToday(problems[0].id)
    expect(selected()).toBe(problems[1])
    await plugin.persist()
    expect((await load(day, data())).plugin.resumeId()).toBe(problems[1].id)
  })

  it('scopes legacy and new skips to their folders even when both contain the same problem', async () => {
    const { plugin, data } = await load(day, { settings: { folder: 'A' }, skips: [{ id: problems[0].id, on: day, kind: 'fresh' }] })
    const id = problems[0].id
    expect(plugin.today().skipped).toEqual([problems[0]])
    plugin.config.folder = 'B'
    await plugin.settingsChanged(false, false)
    expect(plugin.today().skipped).toEqual([])
    expect(plugin.pending()).toContain(problems[0])
    await plugin.skipToday(id)
    await plugin.undoSkip(id, day, 'A')
    expect(plugin.today().skipped).toEqual([problems[0]])
    await plugin.undoSkip(id, day, 'B')
    expect(plugin.pending()).toContain(problems[0])
    const reopened = (await load(day, data())).plugin
    reopened.config.folder = 'A'
    await reopened.settingsChanged(false, false)
    expect(reopened.today().skipped).toEqual([problems[0]])
    await reopened.undoSkip(id, day, 'A')
    expect(reopened.pending()).toContain(problems[0])
  })

  it('keeps a same-day selection through a restart, scoped to folder and day', async () => {
    const { plugin, data } = await load()
    plugin.rememberSelection(problems[1].id)
    await plugin.persist()
    const reopened = (await load(day, data())).plugin
    expect(reopened.resumeId()).toBe(problems[1].id)
    reopened.config.folder = 'Another'
    expect(reopened.resumeId()).toBe('')
    expect((await load(tomorrow, data())).plugin.resumeId()).toBe('')
  })

  it('expires daily queue choices and uses the new rules on rollover and cold start', async () => {
    const { plugin, advance, data } = await load()
    const libraryBefore = structuredClone(plugin.problems())
    await plugin.addToQueue(problems[2].id)
    await plugin.addToQueue(problems[3].id)
    await plugin.moveToTop(problems[3].id)
    await plugin.skipToday(problems[2].id)
    await plugin.saveRules(rules, day)
    const savedYesterday = data()

    advance()
    const reopened = (await load(tomorrow, savedYesterday)).plugin
    for (const session of [plugin, reopened]) {
      await session.settingsChanged(false, false)
      expect(session.today().plan.manual).toEqual([])
      expect(session.today().skipped).toEqual([])
      expect(session.today().plan.fresh).toEqual([problems[2]])
      expect(session.pending()).toEqual([problems[2]])
      expect(session.problems()).toEqual(libraryBefore)
    }
    expect(data().queues).toEqual([expect.objectContaining({ day: tomorrow, folder: plugin.folder })])
    expect(data()).not.toHaveProperty('order')
  })

  it('expires unfinished extra practice batches with the previous day’s queue', async () => {
    const { plugin, advance, data } = await load()
    for (const p of plugin.pending()) await plugin.skipToday(p.id)
    const picks = plugin.extraProblems(2)
    expect(await plugin.addExtraProblems(2, day, picks.map(p => p.id))).toBe(2)
    advance()
    await plugin.settingsChanged(false, false)
    expect(data().queues).toEqual([expect.objectContaining({ day: tomorrow, folder: plugin.folder })])
    expect(plugin.pending()).toEqual(problems.slice(0, 2))
  })
})
