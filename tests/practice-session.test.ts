import { describe, expect, it } from 'vitest'
import { RatingLocks } from '../src/practice-session'

describe('rating locks', () => {
  it('excludes a second write for the same problem while one is in progress', async () => {
    const locks = new RatingLocks()
    let busyDuring = false
    const saved = await locks.run('A', async () => {
      busyDuring = locks.busy('A')
      expect(await locks.run('A', async () => { throw Error('duplicate') })).toBe(false)
      expect(await locks.run('B', async () => {})).toBe(true)
    })
    expect([saved, busyDuring, locks.busy('A')]).toEqual([true, true, false])
  })

  it('releases the lock and notifies listeners after a failed write', async () => {
    const locks = new RatingLocks()
    let notified = 0
    const stop = locks.subscribe(() => notified++)
    await expect(locks.run('A', async () => { throw Error('write failed') })).rejects.toThrow()
    stop()
    expect([locks.busy('A'), notified]).toEqual([false, 2])
  })
})
