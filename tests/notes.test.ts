import { describe, expect, it } from 'vitest'
import { filterNotes, groupNotes, isEmptyNote, type Note } from '../src/store/notes'

const n = (p: Partial<Note>): Note => ({ id: Math.random().toString(), episodeId: 'e1', seriesId: 's1', t: 0, text: 'x', tags: [], episodeTitle: 'Ep 1', seriesTitle: 'Qaf', createdAt: 1, updatedAt: 1, ...p })

describe('notes', () => {
  it('empty = no text and no tags', () => {
    expect(isEmptyNote({ text: '  ', tags: [] })).toBe(true)
    expect(isEmptyNote({ text: '', tags: ['action'] })).toBe(false)
  })
  it('filters by tag and query across text and titles', () => {
    const all = [n({ text: 'patience', tags: ['reminder'] }), n({ text: 'call mom', tags: ['action'], seriesTitle: 'Heartwork' })]
    expect(filterNotes(all, { tag: 'action' })).toHaveLength(1)
    expect(filterNotes(all, { query: 'heart' })[0].text).toBe('call mom')
  })
  it('groups series → class, recent first, notes in time order', () => {
    const g = groupNotes([n({ t: 90, updatedAt: 5 }), n({ t: 10, updatedAt: 2 }), n({ seriesId: 's2', episodeId: 'e9', updatedAt: 9 })])
    expect(g.map((x) => x.seriesId)).toEqual(['s2', 's1'])
    expect(g[1].episodes[0].notes.map((x) => x.t)).toEqual([10, 90])
  })
})

import { activity, byTime, groupByDay, noteStats, tagCounts, toMarkdown, dayKey } from '../src/store/notes'
describe('journal helpers', () => {
  const now = new Date('2026-12-11T15:00:00').getTime()
  const D = 864e5
  it('streak counts back from today (or yesterday)', () => {
    const all = [n({ createdAt: now }), n({ createdAt: now - D }), n({ createdAt: now - 2 * D }), n({ createdAt: now - 5 * D })]
    expect(noteStats(all, now).streak).toBe(3)
    expect(noteStats(all.slice(1), now).streak).toBe(2)
    expect(noteStats(all, now).week).toBe(4)
  })
  it('open actions, tags, takeaway first', () => {
    const all = [n({ tags: ['action'], t: 50 }), n({ tags: ['action'], done: true }), n({ kind: 'summary', t: 0, tags: ['reminder'] })]
    expect(noteStats(all, now).openActions).toBe(1)
    expect(tagCounts(all)[0]).toEqual(['action', 2])
    expect([...all].sort(byTime)[0].kind).toBe('summary')
  })
  it('activity ends this week and counts per day', () => {
    const a = activity([n({ createdAt: now }), n({ createdAt: now })], 2, now)
    expect(a).toHaveLength(14)
    expect(a.find((d) => d.key === dayKey(now))!.count).toBe(2)
  })
  it('timeline and markdown', () => {
    expect(groupByDay([n({ createdAt: now - D }), n({ createdAt: now })])[0].day).toBe(dayKey(now))
    const md = toMarkdown(groupNotes([n({ t: 75, text: 'hi', tags: ['action'] })]))
    expect(md).toContain('- [ ] `1:15` hi #action')
  })
})
