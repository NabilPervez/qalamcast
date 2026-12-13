import { describe, expect, it } from 'vitest'
import { applyDone, isComplete } from '../src/store/progress'

describe('progress', () => {
  it('mark unplayed removes the record so the series no longer counts as started', () => {
    const p = { a: { pos: 300, dur: 3600, done: false, at: 1 }, b: { pos: 3600, dur: 3600, done: true, at: 1 } }
    const next = applyDone(p, ['a', 'b', 'c'], false, 5)
    expect(next).toEqual({})
    expect(p.a.pos).toBe(300) // input untouched
  })
  it('mark played keeps duration and sets position to the end', () => {
    const next = applyDone({ a: { pos: 300, dur: 3600, done: false, at: 1 } }, ['a', 'z'], true, 5)
    expect(next.a).toEqual({ pos: 3600, dur: 3600, done: true, at: 5 })
    expect(next.z.done).toBe(true)
  })
  it('complete at 95% or the last minute', () => {
    expect(isComplete(3420, 3600)).toBe(true)
    expect(isComplete(3000, 3600)).toBe(false)
    expect(isComplete(0, 0)).toBe(false)
  })
})
