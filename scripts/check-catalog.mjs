import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const catalog = read('catalog/problems.json')
const fields = ['difficulty', 'patterns', 'problem_id', 'problem_sets', 'source', 'subpatterns', 'title']
const lists = new Map([
  ['Blind75', [75, '11b22da592025f52933f3007d2203b1cc2de9746e82baf13dd65d7ac62078bb3']],
  ['NeetCode150', [150, '01cfa67742f49f0a80e02de56418fd6d480caffca1ea19106cd0f58cd4507653']],
  ['NeetCode250', [250, '48da8fcb78fbe97325ddc495d5ca30a1a6f3f9300a1387fd03332895ab94901b']],
])
assert.equal(catalog.length, 250)
for (const p of catalog) {
  assert.deepEqual(Object.keys(p).sort(), fields, p.problem_id)
  assert.match(p.problem_id, /^leetcode:[1-9]\d*$/)
  assert.match(p.source, /^https:\/\/leetcode\.com\/problems\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/)
  assert.ok(['Easy', 'Medium', 'Hard'].includes(p.difficulty), p.source)
  assert.ok(typeof p.title === 'string' && p.title.trim(), p.source)
  assert.ok(p.problem_sets.length && p.patterns.length, p.source)
  for (const values of [p.problem_sets, p.patterns, p.subpatterns]) {
    assert.ok(Array.isArray(values) && values.every(s => typeof s === 'string' && s.trim()), p.source)
    assert.equal(new Set(values).size, values.length, p.source)
  }
  assert.ok(p.problem_sets.every(s => lists.has(s)), p.source)
}
for (const k of ['problem_id', 'source']) assert.equal(new Set(catalog.map(p => p[k])).size, catalog.length, k)
for (const [list, [size, digest]] of lists) {
  const urls = catalog.filter(p => p.problem_sets.includes(list)).map(p => p.source).sort()
  assert.equal(urls.length, size, list)
  assert.equal(createHash('sha256').update(urls.join('\n')).digest('hex'), digest, list + ' membership changed')
}

const interview = read('catalog/interview.json')
assert.equal(interview.length, 600)
const { additional, related } = read('catalog/design.json')
const algorithms = [...interview, ...additional]
assert.equal(additional.length, 7)
assert.ok(additional.every(row => row.pattern === 'Design' && !row.lists.length && row.companies.length < 5))
const cross = new Set(interview.filter(row => row.pattern !== 'Design').map(row => row.number))
assert.ok(related.every(row => cross.has(row.number) && row.skill.trim()))
const design = [...algorithms.filter(row => row.pattern === 'Design'), ...related]
assert.equal(design.length, 40)
assert.equal(new Set(design.map(row => row.number)).size, 40)
const original = new Map(catalog.map(row => [Number(row.problem_id.slice(9)), row]))
const urls = new Set()
for (const row of algorithms) {
  assert.ok(Number.isSafeInteger(row.number) && row.number > 0)
  assert.deepEqual(Object.keys(row).sort(), ['number','pattern','skill','lists','companies',
    ...(original.has(row.number) ? [] : ['title','slug','difficulty'])].sort())
  assert.ok(row.pattern && row.skill)
  assert.equal(new Set(row.lists).size, row.lists.length)
  assert.ok(row.lists.every(s => ['LeetCode75', 'TopInterview150', 'Hot100', 'NeetCode250'].includes(s)))
  assert.equal(new Set(row.companies).size, row.companies.length)
  assert.ok(row.companies.every(c => c && c.toLowerCase() === c))
  assert.equal(row.lists.includes('NeetCode250'), original.has(row.number))
  if (!original.has(row.number)) {
    assert.ok(row.title && ['Easy','Medium','Hard'].includes(row.difficulty))
    assert.match(row.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  }
  urls.add(original.get(row.number)?.source ?? 'https://leetcode.com/problems/' + row.slug + '/')
}
assert.equal(urls.size, 607)
assert.equal(new Set(interview.map(row => row.pattern)).size, 17)
assert.equal(new Set(interview.map(row => JSON.stringify([row.pattern,row.skill]))).size, 155)
assert.equal(new Set(algorithms.map(row => row.number)).size, 607)
assert.equal(interview.filter(row => row.companies.length >= 5).length, 240)
assert.equal(interview.filter(row => row.companies.length >= 5 || row.lists.length).length, 412)
for (const [set, size] of Object.entries({ LeetCode75: 75, TopInterview150: 150, Hot100: 100, NeetCode250: 250 }))
  assert.equal(interview.filter(row => row.lists.includes(set)).length, size)

const ml = read('catalog/deep-ml.json')
const mlLists = { MLCore30: 30, MLCoding60: 60, LLMCoding20: 20 }
assert.equal(ml.length, 75)
assert.equal(new Set(ml.map(p => p.number)).size, 75)
for (const p of ml) {
  assert.ok(Number.isSafeInteger(p.number) && p.number > 0)
  assert.ok(['Easy', 'Medium', 'Hard'].includes(p.difficulty))
  for (const label of [p.title, p.pattern, p.subpattern]) assert.ok(typeof label === 'string' && label.trim())
  assert.ok(p.sets.length && p.sets.every(s => Object.hasOwn(mlLists, s)))
  assert.equal(new Set(p.sets).size, p.sets.length)
  if (p.sets.includes('MLCore30')) assert.ok(p.sets.includes('MLCoding60'))
}
for (const [name, count] of Object.entries(mlLists)) assert.equal(ml.filter(p => p.sets.includes(name)).length, count, name)

const manifest = read('manifest.json')
const pkg = read('package.json')
const lock = read('package-lock.json')
for (const version of [pkg.version, lock.version, lock.packages[''].version]) assert.equal(version, manifest.version)
assert.equal(read('versions.json')[manifest.version], manifest.minAppVersion)
console.log('Verified 607 algorithm (40 Design) and 75 ML problems, list memberships and release versions.')
