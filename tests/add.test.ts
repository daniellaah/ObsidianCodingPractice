import { describe, expect, it, vi } from 'vitest'
const { requestUrl } = vi.hoisted(() => ({ requestUrl: vi.fn() }))
vi.mock('obsidian', () => ({ Modal: class {}, Notice: class {}, requestUrl }))
import { lookup } from '../src/add'
import { findProblemByUrl } from '../src/identity'
import { parseProblem } from '../src/model'
import { parseLink } from '../src/leetcode'
import { errorText } from '../src/strings'

describe('LeetCode lookup feedback', () => {
  it('identifies the missing slug in the chosen language', async () => {
    requestUrl.mockResolvedValueOnce({ status: 200, json: { data: { question: null } } })
    const error = await lookup('unknown-example').catch(e => e)
    expect(errorText(error, (_, zh) => zh)).toContain('未找到 LeetCode 题目 unknown-example')
    expect(errorText(error, en => en)).toContain('Check the link')
  })

  it('allows retry after a network or service error', async () => {
    requestUrl.mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ status: 200, json: { errors: [{}] } })
      .mockResolvedValueOnce({ status: 200, json: { data: { question: { questionFrontendId: '1', title: 'Two Sum', difficulty: 'Easy' } } } })
    expect(await lookup('two-sum')).toBeNull()
    expect(await lookup('two-sum')).toBeNull()
    expect(await lookup('two-sum')).toEqual({ number: 1, title: 'Two Sum', difficulty: 'Easy' })
  })
})

describe('existing note lookup by URL', () => {
  it('matches a stored leetcode.cn source to the same .com problem only', () => {
    const twoSum = parseProblem('Coding/Problems/My Two Sum.md', {
      problem_id: 'leetcode:1', title: 'Two Sum', source: 'https://leetcode.cn/problems/two-sum/',
    })
    if (typeof twoSum === 'string') throw new Error(twoSum)
    expect(findProblemByUrl([twoSum], parseLink('https://leetcode.com/problems/two-sum/'))).toBe(twoSum)
    expect(findProblemByUrl([twoSum], parseLink('https://leetcode.com/problems/add-two-numbers/'))).toBeUndefined()
  })
})
