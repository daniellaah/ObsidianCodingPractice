import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { parseLog, type Attempt, type Rating } from '../src/model'
import { forecastBeforeRating, shadowReport } from '../src/shadow'
import { defaultSettings } from '../src/config'
import { splitNote, updateNote } from '../src/storage'

const one = '2026-03-07', two = '2026-03-09'
const attempt = (date: string, rating: Rating, scheduled = true): Attempt => ({ date, rating, scheduled })
const history = [attempt(one, 'good')]
const report = (attempts: Attempt[], today = two, suspended = false) => shadowReport([{ attempts, suspended }], today)

describe('FSRS offline trial', () => {
  it('starts from earlier calendar days and excludes backfill, future and same-day learning', () => {
    expect(forecastBeforeRating([], one)).toBeUndefined()
    const probability = forecastBeforeRating(history, two)!
    expect(probability).toBeGreaterThan(0.9)
    expect(forecastBeforeRating([...history, attempt('2026-03-08', 'again', false), attempt('2026-03-10', 'easy')], two)).toBe(probability)
    expect(forecastBeforeRating(history, '2026-03-20')!).toBeLessThan(probability)
    expect(report([...history, attempt(two, 'again'), attempt(two, 'hard')]).historical).toMatchObject({ count: 1, successes: 1, probabilitySum: probability })
  })

  it('compares the next due dates before quotas and groups overdue reviews into today', () => {
    const workload = report(history, '2026-03-08').workload
    expect(workload.filter(d => d.live)).toEqual([{ date: '2026-03-14', live: 1, shadow: 0 }])
    expect(workload.filter(d => d.shadow)).toEqual([{ date: two, live: 0, shadow: 1 }])
    expect(report(history, '2026-04-01').workload[0]).toMatchObject({ live: 1, shadow: 1 })
    expect(report(history, two, true).workload.every(d => d.live + d.shadow === 0)).toBe(true)
  })

  it('records the forecast independently of the new grade, keeps it on correction and restores the prior sample on undo', () => {
    const original = '---\nproblem_id: leetcode:9201\ntitle: X\npractice_log:\n  - ' + one + ' good\n---\n# Notes\n'
    const rate = (text: string, rating: Rating) => updateNote(text, 'X.md', 'leetcode:9201', defaultSettings,
      { kind: 'rate', day: two, time: '13:00', rating })
    const attempts = (text: string) => parseLog(parse(splitNote(text)!.yaml).practice_log)
    const again = rate(original, 'again'), good = rate(original, 'good')
    const prediction = attempts(again).at(-1)!.fsrsRecall!
    expect(prediction).toBeCloseTo(forecastBeforeRating(history, two)!, 6)
    expect(attempts(good).at(-1)!.fsrsRecall).toBe(prediction)
    expect(report(attempts(again)).recorded).toMatchObject({ count: 1, successes: 0 })
    expect(report(attempts(rate(again, 'hard'))).recorded).toEqual({ count: 1, successes: 1, probabilitySum: prediction })
    expect(report(attempts(original)).recorded.count).toBe(0)
    expect(report(attempts(good)).historical.count).toBe(0)
  })
})
