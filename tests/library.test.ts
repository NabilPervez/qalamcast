import { describe, expect, it } from 'vitest'
import { inProgress, shelfIds, sortShelf, splitFavorites, timeLeft, type ShelfEp } from '../src/store/library'
import type { Progress } from '../src/store/progress'

const ep = (id: string, p: Partial<ShelfEp> = {}): [string, ShelfEp] => [id, { id, seriesId: 's1', programId: 'p', publishedAt: '2026-01-01', durationSec: 3600, title: id, ...p }]
const eps = new Map([ep('a'), ep('b', { seriesId: 's2', publishedAt: '2025-01-01' }), ep('c'), ep('d')])
const pr = (pos: number, at: number, done = false): Progress => ({ pos, dur: 3600, done, at })

describe('library', () => {
  it('removed from In progress until played again', () => {
    expect(inProgress(pr(100, 10), { dismissed: 20, at: 20 })).toBe(false)
    expect(inProgress(pr(100, 30), { dismissed: 20, at: 20 })).toBe(true)
    expect(inProgress(pr(10, 30), undefined)).toBe(false)
  })
  it('builds each shelf from progress + marks, ignoring unknown ids', () => {
    const progress = { a: pr(600, 5), b: pr(3600, 6, true), zz: pr(5, 1) }
    const marks = { c: { later: 3, at: 3 }, a: { fav: 9, at: 9 }, b: { later: 4, at: 4 } }
    expect(shelfIds('progress', eps, progress, marks)).toEqual(['a'])
    expect(shelfIds('later', eps, progress, marks).sort()).toEqual(['b', 'c'])
    expect(shelfIds('completed', eps, progress, marks)).toEqual(['b'])
    expect(shelfIds('favorites', eps, progress, marks)).toEqual(['a'])
  })
  it('sorts and pins favorites first', () => {
    const progress = { a: pr(600, 5), c: pr(3000, 9), d: pr(100, 1) }
    const marks = { d: { fav: 2, at: 2 } }
    const ids = sortShelf(['a', 'c', 'd'], 'recent', 'progress', eps, progress, marks, () => '')
    expect(ids).toEqual(['c', 'a', 'd'])
    expect(sortShelf(['a', 'c', 'd'], 'left', 'progress', eps, progress, marks, () => '')[0]).toBe('c')
    expect(splitFavorites(ids, marks)).toEqual({ favs: ['d'], rest: ['c', 'a'] })
    expect(timeLeft(['a', 'c'], eps, progress)).toBe(3000 + 600)
  })
})
