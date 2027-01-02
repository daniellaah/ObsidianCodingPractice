import { describe, expect, it, vi } from 'vitest'
import { RatingLocks, Stopwatch, durationLabel } from '../src/practice-session'

it('measures active time including partial seconds across pauses', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(0)
  try {
    const clock = new Stopwatch()
    clock.toggle()
    now.mockReturnValue(61500)
    clock.toggle()
    now.mockReturnValue(90100)
    expect(durationLabel(clock.seconds())).toBe('1:01')
    clock.toggle()
    now.mockReturnValue(90600)
    expect(clock.seconds()).toBe(62)
    clock.reset()
    expect(clock.running).toBe(false)
    expect(clock.seconds()).toBe(0)
  } finally { now.mockRestore() }
})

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
