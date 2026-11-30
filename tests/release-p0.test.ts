import { afterEach, expect, it, vi } from 'vitest'
import type { App, PluginManifest, TFile } from 'obsidian'
import { parse } from 'yaml'
import CodingPlugin, { type RatingReceipt } from '../src/main'
import { addProblem } from '../src/add'
import { splitNote } from '../src/storage'

vi.mock('obsidian', async () => ({
  Plugin: class {
    addStatusBarItem() { return { createEl: () => ({ addClass() {}, setText() {}, setAttribute() {} }) } }
    registerDomEvent() {} registerView() {} addSettingTab() {} addRibbonIcon() {} addCommand() {} registerEvent() {} registerInterval() {}
  },
  TFile: class {}, ItemView: class {}, Modal: class {}, PluginSettingTab: class {},
  Notice: class { setMessage() {} hide() {} }, parseYaml: (await import('yaml')).parse,
  debounce: () => Object.assign(() => {}, {cancel() {}}), getLanguage: () => 'en',
}))

const oldBody = '# Practice History\n## 2026-01-04\n- Source: `historical_backfill`\n- Coding rating: `good`\n'
const note = (props: string, body = 'My solution\n') => '---\ntitle: Test\nother: "007" # keep\n' + props + '---\n' + body
const props = (text: string) => parse(splitNote(text)!.yaml)
function fixture() {
  const files = new Map<string, { file: TFile; text: string }>()
  function put(path: string, text: string) {
    const file = files.get(path)?.file ?? { path } as TFile
    files.set(path, { file, text })
  }
  let failedPath = ''
  let saved = { logMigrated: true, settings: { folder: 'Empty', fields: { practice_log: 'ratings' } } }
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
    metadataCache: { on() {} },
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
  return { files, put, start, read: (path: string) => files.get(path)!.text, fail: (path: string) => { failedPath = path } }
}
afterEach(() => vi.unstubAllGlobals())

it('keeps a new linked note sparse through restart, rebuild, first rating and undo', async () => {
  const v = fixture(), plugin = await v.start()
  const url = 'https://www.fastprep.io/problems/example'
  await addProblem(plugin, { url, title: 'Example', difficulty: 'Easy', companies: [], queue: false })
  const [path] = v.files.keys()
  const fresh = v.read(path)
  expect(props(fresh)).toEqual({ problem_id: 'fastprep:example', title: 'Example', difficulty: 'Easy', source: url, ratings: [] })
  expect(splitNote(fresh)!.body).toBe('\n# Code\n\n# History\n')

  const restarted = await v.start()
  await restarted.rebuild()
  expect(restarted.today().plan.fresh.map(p => p.path)).toContain(path)
  expect(v.read(path)).toBe(fresh)

  let receipt!: RatingReceipt
  await restarted.rate(restarted.problems()[0], 'hard', r => { receipt = r })
  expect(props(v.read(path))).toMatchObject({ practice_count: 1, practice_status: 'learning',
    last_practiced: receipt.day, review_interval: 3, next_review: expect.any(String) })
  const recap = '\nI missed the empty input.\n'
  v.put(path, v.read(path) + recap)
  await receipt.undo()
  await restarted.settingsChanged(true, true)
  expect(v.read(path)).toBe(fresh + recap)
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

it('migrates individual notes after an empty start, retries failed writes, and preserves a mixed note', async () => {
  const v = fixture()
  const a = 'Old/a.md', b = 'Old/b.md', c = 'Old/c.md'
  v.put(a, note('problem_id: custom:a\n', oldBody))
  v.put(b, note('problem_id: custom:b\n', oldBody))
  v.put(c, note('problem_id: custom:c\nratings: ["2026-04-15 easy", "keep unknown"]\n', oldBody))
  const plugin = await v.start()
  plugin.config.folder = 'Old'
  v.fail(b)
  await plugin.settingsChanged(true, false)
  expect(props(v.read(a)).ratings).toEqual(['2026-01-04 good backfill'])
  expect(v.read(a)).toContain('other: "007" # keep')
  expect(props(v.read(b)).ratings).toBeUndefined()
  const first = v.read(a)
  v.fail('')
  await v.start()
  await v.start()
  expect(v.read(a)).toBe(first)
  expect(props(v.read(b)).ratings).toEqual(['2026-01-04 good backfill'])
  expect(props(v.read(c)).ratings).toEqual(['2026-04-15 easy', 'keep unknown'])
  expect(splitNote(v.read(b))!.body).toBe(oldBody)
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
    next_review: '2026-11-15', practice_count: 2, title: 'My title' })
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

it.each(['practice_count', 'last_practiced', 'next_review', 'review_interval', 'practice_status'] as const)(
  'restores the complete first-rating note after remapping %s, rebuilding and retrying undo', async field => {
    const v = fixture(), path = 'Empty/remapped.md'
    v.put(path, note('problem_id: custom:x\nratings: []\n'))
    const plugin = await v.start()
    const initial = props(v.read(path))
    let receipt!: RatingReceipt
    await plugin.rate(plugin.problems()[0], 'good', r => { receipt = r })
    plugin.config.fields[field] = 'renamed_' + field
    await plugin.settingsChanged(true, true)
    const remapped = v.read(path)
    expect(props(remapped)['renamed_' + field]).toEqual(props(remapped)[field])
    await expect(receipt.undo()).rejects.toThrow('property mappings')
    expect(v.read(path)).toBe(remapped)
    expect(receipt.canUndo()).toBe(true)
    plugin.config.fields[field] = field
    await plugin.settingsChanged(true, true)
    v.put(path, v.read(path) + 'Retrospective after restoring mappings.\n')
    await receipt.undo()
    expect(props(v.read(path))).toEqual(initial)
    await plugin.rebuild()
    expect(props(v.read(path))).toEqual(initial)
    expect(v.read(path)).toContain('Retrospective after restoring mappings.')
  },
)

it('cleans up successive aliases while keeping existing properties and independent edits', async () => {
  const v = fixture(), path = 'Empty/multiple.md'
  v.put(path, note('problem_id: custom:x\nratings: []\n'))
  const plugin = await v.start(), initial = props(v.read(path))
  let receipt!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { receipt = r })
  // The user adds a property before choosing it as the count mapping.
  v.put(path, v.read(path).replace('title: Test', 'title: Test\nmanual_count: 1'))
  for (const alias of ['manual_count', 'times_practiced', 'edited_count', 'practice_count']) {
    plugin.config.fields.practice_count = alias
    await plugin.settingsChanged(true, true)
  }
  v.put(path, v.read(path).replace('edited_count: 1', 'edited_count: 17'))
  await receipt.undo()
  await plugin.rebuild()
  expect(props(v.read(path))).toEqual({ ...initial, manual_count: 1, edited_count: 17 })
})

it('removes a temporary count created after two ratings when undo leaves one rating', async () => {
  const v = fixture(), path = 'Empty/later-alias.md'
  v.put(path, note('problem_id: custom:x\nratings: []\n'))
  const plugin = await v.start(), initial = props(v.read(path))
  let first!: RatingReceipt, second!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { first = r })
  const afterFirst = props(v.read(path))
  await plugin.rate(plugin.problems()[0], 'easy', r => { second = r })

  plugin.config.fields.practice_count = 'times_practiced'
  await plugin.settingsChanged(true, true)
  expect(props(v.read(path)).times_practiced).toBe(2)
  await expect(second.undo()).rejects.toThrow('property mappings')
  plugin.config.fields.practice_count = 'practice_count'
  await plugin.settingsChanged(true, true)
  await second.undo()
  expect(props(v.read(path))).toEqual(afterFirst)
  await plugin.rebuild()
  expect(props(v.read(path))).toEqual(afterFirst)

  // Reusing the former name for a personal property must survive the earlier undo.
  v.put(path, v.read(path).replace('title: Test', 'title: Test\ntimes_practiced: 2'))
  await first.undo()
  expect(props(v.read(path))).toEqual({ ...initial, times_practiced: 2 })
})

it('tracks writes to the temporary count mapping across a second rating and its undo', async () => {
  const v = fixture(), path = 'Empty/stacked.md'
  v.put(path, note('problem_id: custom:x\nratings: []\n'))
  const plugin = await v.start(), initial = props(v.read(path))
  let first!: RatingReceipt, second!: RatingReceipt
  await plugin.rate(plugin.problems()[0], 'good', r => { first = r })
  plugin.config.fields.practice_count = 'times_practiced'
  await plugin.settingsChanged(true, true)
  await plugin.rate(plugin.problems()[0], 'easy', r => { second = r })
  expect(props(v.read(path)).times_practiced).toBe(2)
  await second.undo()
  expect(props(v.read(path)).times_practiced).toBe(1)
  plugin.config.fields.practice_count = 'practice_count'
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
