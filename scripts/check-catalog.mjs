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
console.log('Verified 250 algorithm and 75 ML problems, list memberships and release versions.')
