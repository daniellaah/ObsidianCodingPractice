import { afterEach, expect, it, vi } from 'vitest'
import type { App, PluginManifest, TFile } from 'obsidian'
import { parse } from 'yaml'
import CodingPlugin, { type RatingReceipt } from '../src/main'
import { addProblem } from '../src/add'
import { addDays, practiceDay } from '../src/model'
import { defaultSettings, promptTemplate, queueRules } from '../src/config'
import { previewPrompt } from '../src/settings'
import { splitNote } from '../src/storage'
import type { DayQueue } from '../src/queue'

vi.mock('obsidian', async () => ({
  Plugin: class {
    addStatusBarItem() { return { createEl: () => ({ addClass() {}, setText() {}, setAttribute() {} }) } }
    registerDomEvent() {} registerView() {} addSettingTab() {} addRibbonIcon() {} addCommand() {} registerEvent() {} registerInterval() {}
  },
  TFile: class {}, ItemView: class {}, Modal: class {}, PluginSettingTab: class {},
  Notice: class { messageEl = { createEl: () => ({}) }; setMessage() {} hide() {} }, parseYaml: (await import('yaml')).parse,
  debounce: () => Object.assign(() => {}, {cancel() {}}), getLanguage: () => 'en',
}))

const oldBody = '# Practice History\n## 2026-01-04\n- Source: `historical_backfill`\n- Coding rating: `good`\n'
const note = (props: string, body = 'My solution\n') => '---\ntitle: Test\nother: "007" # keep\n' + props + '---\n' + body
const props = (text: string) => parse(splitNote(text)!.yaml)
function fixture(settings: Partial<typeof defaultSettings> = {}) {
  const files = new Map<string, { file: TFile; text: string }>()
  function put(path: string, text: string) {
    const file = files.get(path)?.file ?? { path } as TFile
    files.set(path, { file, text })
  }
  let changed: (file: TFile, text: string) => void
  let failedPath = ''
  let saved = { logMigrated: true, settings: { folder: 'Empty', fields: { practice_log: 'ratings' }, ...settings } }
  const app = {
    vault: {
      on() {},
      getMarkdownFiles: () => [...files.values()].map(x => x.file),
      cachedRead: async (file: TFile) => files.get(file.path)!.text,
      getFileByPath: (path: string) => files.get(path)?.file,
      process: async (file: TFile, edit: (before: string) => string) => {
        if (failedPath === file.path) throw Error('read only')
        const text = edit(files.get(file.path)!.text)
        put(file.path, text)
        return text
      },
      getFolderByPath: () => ({}),
      getAbstractFileByPath: (path: string) => files.get(path)?.file,
      create: async (path: string, text: string) => {
        if (files.has(path)) throw Error('duplicate path')
        put(path, text)
      },
    },
    workspace: { on() {}, onLayoutReady() {}, getLeavesOfType: () => [] },
    metadataCache: { on(event: string, listener: typeof changed) { if (event === 'changed') changed = listener } },
  } as unknown as App
  async function start() {
    vi.stubGlobal('createFragment', () => ({ createDiv: () => ({ createEl: () => ({}) }) }))
    vi.stubGlobal('window', { setTimeout, setInterval: () => 0 })
    const plugin = new CodingPlugin(app, {} as PluginManifest)
    plugin.app = app
    plugin.loadData = async () => saved
    plugin.saveData = async value => { saved = structuredClone(value) }
    await plugin.onload()
    await plugin.settingsChanged(true, false)
    return plugin
  }
  function edit(path: string, text: string) {
    put(path, text)
    changed(files.get(path)!.file, text)
  }
  return { files, put, edit, start, read: (path: string) => files.get(path)!.text, fail: (path: string) => { failedPath = path } }
}
afterEach(() => vi.unstubAllGlobals())

it('keeps a new linked note sparse through restart, rebuild, first rating and undo', async () => {
  const v = fixture(), plugin = await v.start()
  const url = 'https://www.fastprep.io/problems/example'
  await addProblem(plugin, { url, title: 'Example', difficulty: 'Easy', companies: [], queue: false })
  const [path] = v.files.keys()
  const fresh = v.read(path)
  expect(props(fresh)).toEqual({ problem_id: 'fastprep:example', track: 'algorithm', title: 'Example', difficulty: 'Easy', source: url, ratings: [] })
  expect(splitNote(fresh)!.body).toBe('\n# Code\n\n# History\n')

  const restarted = await v.start()
  await restarted.rebuild()
  expect(restarted.pending()).toEqual([])
  expect(restarted.extraProblems(1).map(p => p.path)).toEqual([path])
  expect(v.read(path)).toBe(fresh)

  let receipt!: RatingReceipt
  await restarted.rate(restarted.problems()[0], 'hard', r => { receipt = r })
  expect(props(v.read(path))).toEqual({ ...props(fresh), ratings: [expect.stringContaining(receipt.day)], next_review: addDays(receipt.day, 3) })
  const recap = '\nI missed the empty input.\n'
  v.put(path, v.read(path) + recap)
  await receipt.undo()
  await restarted.settingsChanged(true, true)
  expect(v.read(path)).toBe(fresh + recap)
})

it('counts off-queue ratings in activity and only assigned problems in queue progress', async () => {
  const v = fixture({ newLimit: 2 })
  for (const number of [1, 2, 3]) v.put('Empty/' + number + '.md', note('problem_id: leetcode:' + number + '\n'))
  const [a, b, c] = ['leetcode:1', 'leetcode:2', 'leetcode:3']
  let plugin = await v.start()
  const day = plugin.day()
  function checkQueue(pending: string[], done: string[], attempts: number) {
    const today = plugin.today()
    expect(plugin.pending().map(p => p.id)).toEqual(pending)
    expect(today.plan.done.map(p => p.id)).toEqual(done)
    expect(today.skipped).toEqual([])
    expect(today.activity.perDay[day] ?? 0).toBe(attempts)
  }

  checkQueue([a, b], [], 0)
  const outside = plugin.problems().find(p => p.id === c)!
  await plugin.rate(outside, 'hard', () => {})
  expect(props(v.read(outside.path))).toMatchObject({
    ratings: [expect.stringContaining(day + ' ')], next_review: addDays(day, 3),
  })
  checkQueue([a, b], [], 1)
  expect(await plugin.addToQueue(c)).toBe(0)
  plugin = await v.start()
  checkQueue([a, b], [], 1)
  expect(plugin.problems().find(p => p.id === c)?.attempts).toMatchObject([{ date: day, rating: 'hard', scheduled: true }])

  await plugin.rate(plugin.pending()[0], 'good', () => {})
  checkQueue([b], [a], 2)
  plugin = await v.start()
  checkQueue([b], [a], 2)
})

it('keeps the remaining 19 IDs through rating, library edits, rules, restart and skip/undo', async () => {
  const v = fixture({ reviewLimit: 10, newLimit: 10, mixPolicy: 'interleave' })
  for (let i = 0; i < 30; i++) {
    const history = i < 15 ? 'ratings: ["2026-01-01 again"]' : 'ratings: []'
    v.put('Empty/' + i + '.md', note('problem_id: custom:q' + i + '\npatterns: [P' + (i % 12) + ']\n' + history + '\n'))
  }
  let plugin = await v.start()
  const ids = () => plugin.pending().map(p => p.id)
  const original = ids()
  expect(original).toHaveLength(20)
  let receipt!: RatingReceipt
  await plugin.rate(plugin.pending()[0], 'good', r => { receipt = r })
  expect(ids()).toEqual(original.slice(1))
  await receipt.undo()
  expect(ids()).toEqual(original)
  await plugin.rate(plugin.pending()[0], 'good', () => {})
  const newPath = 'Empty/late.md'
  v.edit(newPath, note('problem_id: custom:late\nratings: ["2025-12-01 again"]\n'))
  v.edit('Empty/unseen.md', note('problem_id: custom:unseen\npatterns: [Never]\n'))
  await plugin.saveRules({ ...queueRules(plugin.config), newLimit: 0, reviewLimit: 0 }, plugin.day())
  expect(ids()).toEqual(original.slice(1))
  plugin = await v.start()
  expect(ids()).toEqual(original.slice(1))
  const removed = original[8]
  await plugin.skipToday(removed)
  expect(ids()).toEqual(original.slice(1).filter(id => id !== removed))
  await plugin.addToQueue('custom:unseen')
  expect(ids()).toEqual(['custom:unseen', ...original.slice(1).filter(id => id !== removed)])
  await plugin.undoSkip(removed, plugin.day(), plugin.folder)
  expect(ids()).toEqual(['custom:unseen', ...original.slice(1)])
})

function gate() {
  let open!: () => void
  const promise = new Promise<void>(resolve => { open = resolve })
  return { open, promise }
}

it('waits for the selected folder’s index before saving its daily queue', async () => {
  const v = fixture({ folder: 'A' })
  v.put('A/first.md', note('problem_id: custom:first\n'))
  v.put('B/second.md', note('problem_id: custom:second\n'))
  let plugin = await v.start()
  const pendingIds = () => plugin.pending().map(p => p.id)
  expect(pendingIds()).toEqual(['custom:first'])

  const save = plugin.saveData.bind(plugin)
  const writing = gate(), resume = gate()
  const writes = vi.spyOn(plugin, 'saveData').mockImplementationOnce(async data => {
    writing.open()
    await resume.promise
    await save(data)
  })
  plugin.config.folder = 'B'
  const switching = plugin.settingsChanged(true, false)
  await writing.promise
  const duringSwitch = pendingIds()
  resume.open()
  await switching
  expect(duringSwitch).toEqual([])
  expect(pendingIds()).toEqual(['custom:second'])
  for (const [state] of writes.mock.calls) {
    expect(state.queues).not.toContainEqual(expect.objectContaining({
      folder: 'B', rows: expect.arrayContaining([expect.objectContaining({ id: 'custom:first' })]),
    }))
  }

  // A newly generated queue would be empty under these rules.
  await plugin.saveRules({ ...queueRules(plugin.config), newLimit: 0 }, plugin.day())
  plugin = await v.start()
  expect(plugin.folder).toBe('B')
  expect(pendingIds()).toEqual(['custom:second'])
  plugin.config.folder = 'A'
  await plugin.settingsChanged(true, false)
  expect(pendingIds()).toEqual(['custom:first'])
})

it.each([false, true])('keeps the rating and completed problem after restart (mapping save succeeds: %s)', async succeeds => {
  const v = fixture({ folder: 'A' }), path = 'A/first.md'
  v.put(path, note('problem_id: custom:first\nratings: ["2020-01-01 good"]\n'))
  const plugin = await v.start()
  const [problem] = plugin.pending()
  expect(problem.id).toBe('custom:first')

  if (!succeeds) vi.spyOn(plugin, 'saveData').mockRejectedValueOnce(new Error('disk full'))
  const save = plugin.saveFieldMapping('practice_log', 'new_log')
  if (succeeds) await save
  else await expect(save).rejects.toThrow('disk full')

  const recorded = vi.fn()
  await plugin.rate(plugin.pending()[0], 'hard', recorded)
  const day = plugin.day()
  expect(recorded).toHaveBeenCalledWith(expect.objectContaining({ day, rating: 'hard' }))
  const reopened = await v.start()
  expect(reopened.pending()).toEqual([])
  expect(reopened.today().plan.done.map(p => p.id)).toEqual([problem.id])
  const log = succeeds ? 'new_log' : 'ratings'
  expect(reopened.config.fields.practice_log).toBe(log)
  const previous = succeeds ? [] : [{ date: '2020-01-01', rating: 'good' }]
  expect(reopened.problems()[0].attempts).toMatchObject([...previous, { date: day, rating: 'hard' }])
  expect(props(v.read(path))[log].at(-1)).toContain(day)
  if (succeeds) expect(props(v.read(path)).ratings).toEqual(['2020-01-01 good'])
  else expect(props(v.read(path))).not.toHaveProperty('new_log')
})

it('refuses a rating while a mapping write is pending and saves the next edit against the last saved fields', async () => {
  const v = fixture(), path = 'Empty/first.md'
  v.put(path, note('problem_id: custom:first\n'))
  const plugin = await v.start(), [problem] = plugin.pending()
  const writing = gate(), resume = gate()
  vi.spyOn(plugin, 'saveData').mockImplementationOnce(async () => {
    writing.open()
    await resume.promise
    throw new Error('disk full')
  })
  const mapping = plugin.saveFieldMapping('practice_log', 'new_log')
  await writing.promise
  const otherMapping = plugin.saveFieldMapping('next_review', 'due')
  try {
    const recorded = vi.fn()
    await expect(plugin.rate(problem, 'hard', recorded)).rejects.toThrow('Wait for the property mapping update')
    expect(recorded).not.toHaveBeenCalled()
  } finally {
    resume.open()
  }
  await expect(mapping).rejects.toThrow('disk full')
  expect(await otherMapping).toBe(true)
  await plugin.rate(plugin.pending()[0], 'good', () => {})
  expect(props(v.read(path))).toMatchObject({ ratings: [expect.stringContaining('good')], due: expect.any(String) })
  const reopened = await v.start()
  expect(reopened.config.fields).toMatchObject({ practice_log: 'ratings', next_review: 'due' })
  expect(reopened.today().plan.done.map(p => p.id)).toEqual([problem.id])
})

it('keeps an in-flight index scoped to its folder across repeated switches and a metadata change', async () => {
  const v = fixture({ folder: 'A' })
  const first = note('problem_id: custom:first\n')
  v.put('A/first.md', first)
  v.put('B/second.md', note('problem_id: custom:second\n'))
  const plugin = await v.start()
  const vault = plugin.app.vault
  const read = vault.cachedRead.bind(vault), save = plugin.saveData.bind(plugin)
  const readingB = gate(), finishRead = gate(), writingA = gate(), finishWrite = gate()
  vi.spyOn(vault, 'cachedRead').mockImplementationOnce(async file => {
    readingB.open()
    await finishRead.promise
    return read(file)
  })
  plugin.config.folder = 'B'
  const firstSwitch = plugin.settingsChanged(true, false)
  await readingB.promise
  vi.spyOn(plugin, 'saveData').mockImplementationOnce(async data => {
    writingA.open()
    await finishWrite.promise
    await save(data)
  })
  plugin.config.folder = 'A'
  const switchBack = plugin.settingsChanged(true, false)
  await writingA.promise
  v.edit('A/first.md', first + 'An edit during indexing.\n')
  plugin.config.folder = 'B'
  const finalSwitch = plugin.settingsChanged(true, false)

  // Let the original index finish its batch while the settings write is still held.
  vi.useFakeTimers()
  try {
    window.setTimeout = setTimeout
    finishRead.open()
    await vi.runAllTimersAsync()
  } finally {
    vi.useRealTimers()
    window.setTimeout = setTimeout
    finishWrite.open()
  }
  await Promise.all([firstSwitch, switchBack, finalSwitch])
  expect(plugin.pending().map(p => p.id)).toEqual(['custom:second'])
  const saved: DayQueue[] = (await plugin.loadData()).queues
  expect(saved.filter(q => q.folder === 'B')).toEqual([
    { day: plugin.day(), folder: 'B', rows: [{ id: 'custom:second', kind: 'fresh' }] },
  ])
})

it('replans to 17 remaining reviews after three ratings and drops pending manual additions and ordering', async () => {
  const v = fixture({ reviewLimit: 10, newLimit: 10 })
  for (let n = 1; n <= 35; n++) {
    const history = n <= 24 ? '2026-01-01 again' : ''
    v.put('Empty/' + n + '.md', note('problem_id: leetcode:' + n + '\nratings: ' + JSON.stringify(history ? [history] : []) + '\n'))
  }
  const plugin = await v.start()
  const initial = plugin.pending()
  for (const p of initial.slice(0, 3)) await plugin.rate(p, 'good', () => {})
  await plugin.addToQueue('leetcode:35')
  await plugin.moveToTop('leetcode:9')
  const ids = () => plugin.pending().map(p => p.id)
  const before = ids()
  const rules = { ...queueRules(plugin.config), reviewLimit: 20, newLimit: 0 }
  expect(await plugin.saveRules(rules, plugin.day())).toBe(true)
  expect(ids()).toEqual(before)
  const expected = Array.from({ length: 17 }, (_, i) => 'leetcode:' + (i + 4))
  expect(await plugin.replanToday(plugin.day(), plugin.folder, rules)).toBe(true)
  expect(ids()).toEqual(expected)
  const reopened = await v.start()
  expect(reopened.pending().map(p => p.id)).toEqual(expected)
  expect(reopened.today().plan.done.map(p => p.id)).toEqual(initial.slice(0, 3).map(p => p.id))
})

it('generates a fixed extra batch with current rules only when the saved queue is empty', async () => {
  const v = fixture({ reviewLimit: 10, newLimit: 10, mixPolicy: 'reviews-first' })
  for (let i = 0; i < 40; i++) {
    const history = i < 20 ? 'ratings: ["2026-01-01 again"]' : 'ratings: []'
    v.put('Empty/' + i + '.md', note('problem_id: custom:q' + i + '\n' + history + '\n'))
  }
  let plugin = await v.start()
  const initial = plugin.pending()
  expect(initial).toHaveLength(20)
  expect(plugin.extraProblems(10)).toEqual([])
  for (const p of initial) await plugin.rate(p, 'good', () => {})
  expect(plugin.pending()).toEqual([])
  await plugin.saveRules({ ...queueRules(plugin.config), mixPolicy: 'interleave' }, plugin.day())
  v.edit('Empty/earliest.md', note('problem_id: custom:earliest\nratings: ["2025-12-01 again"]\n'))
  const batch = plugin.extraProblems(10)
  expect(batch[0].id).toBe('custom:earliest')
  expect(batch.map(p => p.attempts.length)).toEqual([1, 0, 1, 0, 1, 0, 1, 0, 1, 0])
  const ids = batch.map(p => p.id)
  expect(await plugin.addExtraProblems(10, plugin.day(), ids)).toBe(10)
  await plugin.rate(plugin.pending()[0], 'good', () => {})
  v.edit('Empty/later.md', note('problem_id: custom:later\nratings: ["2025-09-01 again"]\n'))
  plugin = await v.start()
  expect(plugin.pending().map(p => p.id)).toEqual(ids.slice(1))
  expect(plugin.extraProblems(10)).toEqual([])
})

it('appends to a mapped scalar rating, rebuilds two entries after restart and undoes to the exact previous note', async () => {
  const v = fixture(), path = 'Empty/scalar.md'
  v.put(path, note('problem_id: custom:x\nratings: "2026-11-20 10:00 good"\n'))
  const plugin = await v.start(), before = v.read(path)
  let receipt!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'hard', r => { receipt = r })
  expect(props(v.read(path)).ratings).toHaveLength(2)
  expect(props(v.read(path)).ratings[0]).toBe('2026-11-20 10:00 good')
  expect((await v.start()).problems()[0].attempts).toHaveLength(2)
  await receipt.undo()
  expect(v.read(path)).toBe(before)
})

it.each(['missing', 'empty', 'rated'])('counts only the mapped %s log through edits, restart, rating and undo', async state => {
  const v = fixture(), path = 'Empty/example.md'
  const day = practiceDay(new Date()), yesterday = addDays(day, -1)
  const history = '# Practice History\n## ' + day + '\n- Rating: `hard`\n'
  const rated = state === 'rated'
  const log = rated ? 'ratings: ["' + yesterday + ' easy"]\n' : state === 'empty' ? 'ratings: []\n' : ''
  v.put(path, note('problem_id: custom:example\n' + log, history))
  let plugin = await v.start()
  const checkHistory = () => {
    expect(plugin.problems()[0].attempts).toHaveLength(rated ? 1 : 0)
    expect(plugin.today().plan.done).toHaveLength(0)
    expect(plugin.today().activity.perDay).toEqual(rated ? { [yesterday]: 1 } : {})
    expect(props(v.read(path)).next_review).toBe(rated ? addDays(yesterday, 14) : undefined)
  }
  checkHistory()
  v.edit(path, v.read(path) + history)
  checkHistory()
  await plugin.suspend(plugin.problems()[0])
  await plugin.suspend(plugin.problems()[0])
  await plugin.settingsChanged(true, true)
  plugin = await v.start()
  await plugin.rebuild()
  checkHistory()

  const before = v.read(path)
  let receipt!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'hard', r => { receipt = r })
  expect(props(v.read(path)).ratings).toHaveLength(rated ? 2 : 1)
  expect(props(v.read(path)).next_review).toBe(addDays(day, rated ? 7 : 3))
  // Yesterday's easy rating puts the next review outside today's queue.
  expect(plugin.today().plan.done).toHaveLength(rated ? 0 : 1)
  expect(plugin.today().activity.perDay[day]).toBe(1)
  v.edit(path, v.read(path) + history)
  await receipt.undo()
  expect(v.read(path)).toBe(before + history)
  checkHistory()
})

it('imports one reviewed note on request and retries a failed write without duplicating history', async () => {
  const v = fixture(), path = 'Empty/old.md'
  v.put(path, note('problem_id: custom:old\n', oldBody))
  const mixed = 'Empty/mixed.md', empty = 'Empty/empty.md'
  v.put(mixed, note('problem_id: custom:mixed\nratings: ["2026-04-15 easy", "keep unknown"]\n', oldBody))
  v.put(empty, note('problem_id: custom:empty\nratings: []\n', oldBody))
  const plugin = await v.start()
  const problem = plugin.problems().find(p => p.path === path)!
  expect(problem.attempts).toHaveLength(0)
  const original = v.read(path)
  v.fail(path)
  await expect(plugin.importLegacyRatings(problem)).rejects.toThrow('read only')
  expect(v.read(path)).toBe(original)
  v.fail('')
  await plugin.importLegacyRatings(problem)
  const imported = v.read(path)
  expect(props(imported).ratings).toEqual(['2026-01-04 good backfill'])
  expect(splitNote(imported)!.body).toBe(oldBody)
  expect(plugin.problems().find(p => p.path === path)!.attempts).toHaveLength(1)
  for (const p of plugin.problems()) {
    const before = v.read(p.path)
    await plugin.importLegacyRatings(p)
    expect(v.read(p.path)).toBe(before)
  }
  expect(props(v.read(mixed)).ratings).toEqual(['2026-04-15 easy', 'keep unknown'])
  expect(props(v.read(empty)).ratings).toEqual([])
  expect(v.read(path)).toContain('other: "007" # keep')
})

const customRatingLine = 'I choose and submit my own rating in Coding Practice. Leave the rating controls, practice log and review properties to me.'

it.each([
  ['en', '', 'Practice 1. Two Sum with me.\nNote: Empty/Two Sum.md'],
  ['zh', '', '请和我一起练习 1. Two Sum.\n笔记: Empty/Two Sum.md'],
  ['zh', '陪我练习 {{title}}。说「收工」时，写入 {{path}} 的「我的复盘」。', '陪我练习 1. Two Sum。说「收工」时，写入 Empty/Two Sum.md 的「我的复盘」。'],
  ['en', '  {{title}}\r\n\r\n' + customRatingLine + '\t\n', '  1. Two Sum\r\n\r\n' + customRatingLine + '\t\n'],
] as const)('previews and copies the %s prompt using the active template', async (language, practiceOverride, expanded) => {
  const v = fixture({ language, practiceOverride })
  v.put('Empty/Two Sum.md', note('problem_id: leetcode:1\nsource: https://leetcode.com/problems/two-sum/\n').replace('title: Test', 'title: Two Sum'))
  const plugin = await v.start()
  const preview = previewPrompt(plugin.folder, plugin.day(), promptTemplate(plugin.config, plugin.t))
  const writeText = vi.fn()
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  await plugin.copy(plugin.problems()[0])
  expect(writeText).toHaveBeenCalledWith(expanded)
  expect(preview).toBe(expanded)
  expect(plugin.config.practiceOverride).toBe(practiceOverride)
})

it('holds duplicate, missing and mismatched identities out of queues, ratings and the starter import', async () => {
  const v = fixture()
  const a = 'Empty/One.md', b = 'Empty/Copy.md'
  const url = 'source: https://leetcode.cn/problems/two-sum/\n'
  v.put(a, note('problem_id: leetcode:1\n' + url))
  v.put('Empty/Other.md', note('problem_id: custom:ok\n'))
  const plugin = await v.start(), original = plugin.problems().find(p => p.id === 'leetcode:1')!
  v.put(b, v.read(a))
  await plugin.settingsChanged(true, false)
  expect(plugin.problems().map(p => p.id)).toEqual(['custom:ok'])
  await expect(plugin.rate(original,'hard')).rejects.toThrow()
  expect(await plugin.addToQueue(original.id)).toBe(0)
  await expect(addProblem(plugin, {
    url: 'https://leetcode.com/problems/two-sum/', title: '', difficulty: '', companies: [], queue: true,
  })).rejects.toThrow('Check problem identity')
  v.files.delete(b)
  for (const id of ['', 'problem_id: leetcode:2\n']) {
    v.put(a, note(id + url + 'ratings: ["2026-03-01 easy"]\n'))
    await plugin.settingsChanged(true, false)
    expect(plugin.problems().map(p => p.id)).not.toContain('leetcode:1')
    expect(plugin.identities.conflicts().get(a)?.repair).toBe(true)
    await plugin.importBuiltIn()
    expect([...v.files.values()].filter(x => props(x.text).problem_id === 'leetcode:1')).toHaveLength(0)
  }
  const issue = plugin.identities.conflicts().get(a)!
  await plugin.repairIdentity(issue)
  const repaired = plugin.problems().find(p => p.id === 'leetcode:1')!
  expect(repaired.path).toBe(a)
  expect(repaired.attempts).toHaveLength(1)
  expect(props(v.read(a)).ratings).toEqual(['2026-03-01 easy'])
  expect(v.read(a)).toContain('other: "007" # keep')
  const moved = 'Empty/subfolder/renamed.md'
  v.put(moved, v.read(a))
  v.files.delete(a)
  await plugin.settingsChanged(true, false)
  expect(plugin.problems().find(p => p.id === 'leetcode:1')?.path).toBe(moved)
  expect(plugin.identities.conflicts().size).toBe(0)
})

it('rejects a stale confirmation if the source changed on disk or another note has claimed the suggested ID', async () => {
  const v = fixture()
  const path = 'Empty/question.md'
  const original = note('source: https://leetcode.com/problems/two-sum/\n')
  v.put(path, original)
  const plugin = await v.start()
  const issue = plugin.identities.conflicts().get(path)!
  v.put(path, original.replace('two-sum', 'add-two-numbers'))
  await expect(plugin.repairIdentity(issue)).rejects.toThrow('Problem identity changed')
  expect(props(v.read(path)).problem_id).toBeUndefined()
  v.put(path, original)
  v.put('Empty/another.md', note('problem_id: leetcode:1\n'))
  await plugin.settingsChanged(true, false)
  expect(plugin.identities.conflicts().get(path)?.repair).toBe(false)
  await expect(plugin.repairIdentity(issue)).rejects.toThrow()
  expect(v.read(path)).toBe(original)
})

it('stops an in-flight import at the original folder when the destination changes', async () => {
  const v = fixture(), plugin = await v.start()
  const create = plugin.app.vault.create.bind(plugin.app.vault)
  let started!: () => void, resume!: () => void
  const writing = new Promise<void>(resolve => { started = resolve })
  const gate = new Promise<void>(resolve => { resume = resolve })
  plugin.app.vault.create = async (...args) => {
    started()
    await gate
    return create(...args)
  }
  const importing = plugin.importBuiltIn()
  await writing
  plugin.config.folder = 'Alternate'
  await plugin.settingsChanged(true, false)
  resume()
  await importing
  expect([...v.files.keys()]).toEqual(['Empty/LeetCode/LeetCode_0001_Two_Sum.md'])
  expect(plugin.problems()).toEqual([])
})

it('undoes a rating after body and property edits, preserving independent history and recalculating mirrors', async () => {
  const v = fixture(), path = 'Empty/edited.md'
  v.put(path, note('problem_id: custom:x\nratings:\n  - 2026-01-01 hard backfill\n'))
  const plugin = await v.start()
  let receipt!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { receipt = r })
  const edited = v.read(path).replace('title: Test','title: My title')
    .replace('  - 2026-01-01 hard backfill','  - 2026-01-01 hard backfill\n  - 2026-11-01 easy')
    + 'My retrospective\n'
  v.put(path, edited)
  await receipt.undo()
  expect(props(v.read(path))).toMatchObject({ ratings: ['2026-01-01 hard backfill', '2026-11-01 easy'],
    next_review: '2026-11-15', title: 'My title' })
  expect(v.read(path)).toContain('other: "007" # keep')
  expect(v.read(path)).toContain('My solution\nMy retrospective\n')
})

it('refuses to undo against a remapped log, even after rebuilding the note', async () => {
  const v = fixture(), path = 'Empty/remapped.md'
  v.put(path, note('problem_id: custom:x\nratings: ["2026-01-01 hard backfill"]\npractice_log: []\n'))
  const plugin = await v.start()
  plugin.config.fields.practice_log = 'practice_log'
  await plugin.settingsChanged(true, true)
  let receipt!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { receipt = r })
  plugin.config.fields.practice_log = 'ratings'
  await plugin.settingsChanged(true, true)
  const remapped = v.read(path)
  await expect(receipt.undo()).rejects.toThrow('property mappings')
  expect(v.read(path)).toBe(remapped)
  plugin.config.fields.practice_log = 'practice_log'
  await plugin.settingsChanged(true, true)
  await receipt.undo()
  expect(props(v.read(path))).toMatchObject({ practice_log: [], ratings: ['2026-01-01 hard backfill'] })
})

it('restores the complete first-rating note after remapping the due date, rebuilding and retrying undo', async () => {
  const v = fixture(), path = 'Empty/remapped.md'
  v.put(path, note('problem_id: custom:x\nratings: []\n'))
  const plugin = await v.start()
  const initial = props(v.read(path))
  let receipt!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { receipt = r })
  plugin.config.fields.next_review = 'due'
  await plugin.settingsChanged(true, true)
  const remapped = v.read(path)
  expect(props(remapped).due).toEqual(props(remapped).next_review)
  await expect(receipt.undo()).rejects.toThrow('property mappings')
  expect(v.read(path)).toBe(remapped)
  expect(receipt.canUndo()).toBe(true)
  plugin.config.fields.next_review = 'next_review'
  await plugin.settingsChanged(true, true)
  v.put(path, v.read(path) + 'Retrospective after restoring mappings.\n')
  await receipt.undo()
  expect(props(v.read(path))).toEqual(initial)
  await plugin.rebuild()
  expect(props(v.read(path))).toEqual(initial)
  expect(v.read(path)).toContain('Retrospective after restoring mappings.')
})

it('cleans up successive aliases while keeping existing properties and independent edits', async () => {
  const v = fixture(), path = 'Empty/multiple.md'
  v.put(path, note('problem_id: custom:x\nratings: []\n'))
  const plugin = await v.start(), initial = props(v.read(path))
  let receipt!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { receipt = r })
  // The user adds a property before choosing it as the date mapping.
  v.put(path, v.read(path).replace('title: Test', 'title: Test\nmanual_due: 1'))
  for (const alias of ['manual_due', 'temporary_due', 'edited_due', 'next_review']) {
    plugin.config.fields.next_review = alias
    await plugin.settingsChanged(true, true)
  }
  v.put(path, v.read(path).replace(/^edited_due: .*$/m, 'edited_due: 17'))
  await receipt.undo()
  await plugin.rebuild()
  expect(props(v.read(path))).toEqual({ ...initial, manual_due: addDays(plugin.day(), 7), edited_due: 17 })
})

it('removes a temporary due date created after two ratings when undo leaves one rating', async () => {
  const v = fixture(), path = 'Empty/later-alias.md'
  v.put(path, note('problem_id: custom:x\nratings: []\n'))
  const plugin = await v.start(), initial = props(v.read(path))
  let first!: RatingReceipt, second!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { first = r })
  const afterFirst = props(v.read(path))
  await plugin.rate(plugin.problems()[0], 'easy', r => { second = r })

  plugin.config.fields.next_review = 'temporary_due'
  await plugin.settingsChanged(true, true)
  expect(props(v.read(path)).temporary_due).toBe(props(v.read(path)).next_review)
  await expect(second.undo()).rejects.toThrow('property mappings')
  plugin.config.fields.next_review = 'next_review'
  await plugin.settingsChanged(true, true)
  await second.undo()
  expect(props(v.read(path))).toEqual(afterFirst)
  await plugin.rebuild()
  expect(props(v.read(path))).toEqual(afterFirst)

  // Reusing the former name for a personal property must survive the earlier undo.
  v.put(path, v.read(path).replace('title: Test', 'title: Test\ntemporary_due: 2'))
  await first.undo()
  expect(props(v.read(path))).toEqual({ ...initial, temporary_due: 2 })
})

it('tracks writes to the temporary date mapping across a second rating and its undo', async () => {
  const v = fixture(), path = 'Empty/stacked.md'
  v.put(path, note('problem_id: custom:x\nratings: []\n'))
  const plugin = await v.start(), initial = props(v.read(path))
  let first!: RatingReceipt, second!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { first = r })
  plugin.config.fields.next_review = 'temporary_due'
  await plugin.settingsChanged(true, true)
  await plugin.rate(plugin.problems()[0], 'easy', r => { second = r })
  expect(props(v.read(path)).temporary_due).toBe(addDays(plugin.day(), 14))
  await second.undo()
  expect(props(v.read(path)).temporary_due).toBe(addDays(plugin.day(), 7))
  plugin.config.fields.next_review = 'next_review'
  await plugin.settingsChanged(true, true)
  await first.undo()
  expect(props(v.read(path))).toEqual(initial)
})

it('keeps a changed or ambiguous rating intact, and allows retry after the conflict is resolved', async () => {
  const v = fixture(), path = 'Empty/conflict.md'
  v.put(path, note('problem_id: custom:x\nratings: []\n'))
  const plugin = await v.start()
  let receipt!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'easy', r => { receipt = r })
  const after = v.read(path)
  const entry = props(after).ratings[0] as string
  for (const changed of [after.replace(entry, entry.replace('easy', 'hard')),
    after.replace('ratings:', 'ratingsCopy:'), after.replace(entry, entry + ', ' + entry)]) {
    v.put(path, changed)
    await expect(receipt.undo()).rejects.toThrow()
    expect(v.read(path)).toBe(changed)
  }
  v.put(path, after + 'Keep this edit.\n')
  await receipt.undo()
  expect(props(v.read(path))).toEqual({ problem_id: 'custom:x', title: 'Test', other: '007', ratings: [] })
  expect(v.read(path)).toContain('Keep this edit.')
})

it('imports Deep-ML offline, reuses a linked problem, and keeps ML ratings on restart', async () => {
  const v = fixture(), plugin = await v.start()
  const add = (number: number, title = '') => addProblem(plugin, {
    url: 'https://deep-ml.com/problems/' + number + '?from=list', title, difficulty: '', companies: [], queue: false,
  })
  await add(17)
  await plugin.settingsChanged(true, false)
  const problem = plugin.problems()[0]
  expect(problem).toMatchObject({ id: 'deepml:17', track: 'ml', source: 'deepml', number: 17,
    title: 'K-Means Clustering', url: 'https://www.deep-ml.com/problems/17', difficulty: 'Medium' })
  await plugin.rate(problem, 'good')
  const rated = v.read(problem.path)
  await plugin.importBuiltIn('ml')
  await plugin.importBuiltIn('ml')
  expect(v.files.size).toBe(75)
  expect(v.read(problem.path)).toBe(rated)
  expect((await add(17)).created).toBe(false)
  await expect(add(99999)).rejects.toThrow('title')
  await add(99999, 'My ML task')
  const reopened = await v.start()
  expect(reopened.problems()).toHaveLength(76)
  expect(reopened.problems().filter(p => p.track === 'ml')).toHaveLength(76)
  expect(reopened.problems().find(p => p.id === problem.id)?.attempts).toHaveLength(1)
  expect(reopened.extraProblems(3, 'algorithm')).toEqual([])
  const ids = reopened.extraProblems(3, 'ml').map(p => p.id)
  expect(ids).toHaveLength(3)
  expect(await reopened.addExtraProblems(3, reopened.day(), ids, 'ml')).toBe(3)
  expect(reopened.pending().map(p => p.id)).toEqual(ids)
})

it('keeps a pre-existing custom Deep-ML link usable without duplicating its history', async () => {
  const v = fixture()
  const path = 'Empty/legacy.md'
  v.put(path, note('problem_id: custom:kmeans\nsource: https://deep-ml.com/problems/17?from=old\nratings: ["2026-01-02 good"]\nnext_review: 2026-01-09\n'))
  const plugin = await v.start()
  const before = v.read(path)
  await plugin.importBuiltIn('ml')
  expect(v.files.size).toBe(75)
  expect(v.read(path)).toBe(before)
  expect(plugin.problems().find(p => p.id === 'custom:kmeans')?.attempts).toHaveLength(1)
  expect(plugin.problems().some(p => p.id === 'deepml:17')).toBe(false)
})
