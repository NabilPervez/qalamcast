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
