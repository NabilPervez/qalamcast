import { describe, it, expect } from 'vitest'
import { classify, withAlways, resolveSpeaker, seriesKey } from '../shared/classify'
import { buildCatalog, parseFeed } from '../shared/build'
import { FEEDS } from '../shared/config'

const f = (id: string) => FEEDS.find((x) => x.id === id)!
const d = '2026-01-01T00:00:00Z'

describe('classify', () => {
  it('Heartwork', () => {
    const c = classify('Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 29', f('heartwork'), d)
    expect(c).toMatchObject({ programId: 'heartwork', seriesTitle: 'The Messenger', number: 29, speakerNames: ['Ustadh AbdelRahman Murphy'] })
  })
  it('misfiled Soul Food in Heartwork feed', () => {
    const c = classify('Soul Food for College Students: Beyond the Grave | Class 4', f('heartwork'), d)
    expect(c).toMatchObject({ programId: 'soul-food', seriesTitle: 'Beyond the Grave', number: 4 })
  })
  it('Thirty & Up with guest', () => {
    const c = classify('Thirty &amp; Up | Content of Character | Class 5 | Ustadh AbdelRahman Murphy and Shaykh Ahmed Billoo', f('thirtyup'), d)
    expect(c.seriesTitle).toBe('Content of Character')
    expect(c.number).toBe(5)
    expect(c.speakerNames.map((s) => resolveSpeaker(s).id)).toEqual(['abdelrahman-murphy', 'ahmed-billoo'])
  })
  it('Thirty & Up early sessions', () => {
    expect(classify('Thirty & Up: Spiritual Development for Adults | Ustadh AbdelRahman Murphy', f('thirtyup'), d).seriesTitle).toBe('Early Sessions')
  })
  it('Treasury rename + diacritics', () => {
    expect(classify('Thirty & Up | Treasury of Imam Al-Ghazāli | Class 10 | Ustadh AbdelRahman Murphy', f('thirtyup'), d).seriesTitle).toBe('Treasury of Imam al-Ghazālī')
  })
  it('Soul Food with speaker', () => {
    expect(classify('Soul Food for College Students: Prophetic Prayers | Class 8 | Safi Khan', f('soulfood'), d)).toMatchObject({ seriesTitle: 'Prophetic Prayers', number: 8, speakerNames: ['Safi Khan'] })
  })
  it('Exploring', () => {
    expect(classify("Exploring the Quran for Women: Lessons from the Prophet's ﷺ Life | Ustadha Fatima Lette | Class 51", f('exploring'), d)).toMatchObject({ programId: 'exploring-quran', number: 51 })
  })
  it('Qalam EP', () => {
    expect(classify('The Tafsīr Podcast: EP 101 – Surah Al-Baqarah (Ayah 226-227)', f('qalam'), d)).toMatchObject({ seriesTitle: 'The Tafsīr Podcast', number: 101, title: 'Surah Al-Baqarah (Ayah 226-227)' })
  })
  it('Qalam YT tafsir', () => {
    const c = classify('Not All Charity is Accepted | Tafsir al-Qur\'an | Class 73 | Shaykh AbdulNasir Jangda', f('qalam'), d)
    expect(c.number).toBe(73)
    expect(resolveSpeaker(c.speakerNames[0]).id).toBe('abdulnasir-jangda')
  })
  it('speaker variants', () => {
    expect(resolveSpeaker('Shaykh Abdul Nasir Jangda').id).toBe('abdulnasir-jangda')
    expect(resolveSpeaker('Sh. AbdulNasir Jangda').id).toBe('abdulnasir-jangda')
  })
})

const xml = `<?xml version="1.0"?><rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Heartwork</title><itunes:image href="https://img/h.jpg"/>
<item><title>Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 2</title><guid isPermaLink="false">g2</guid><pubDate>Mon, 07 Dec 2026 19:07:14 -0600</pubDate><enclosure url="https://a/2.mp3" length="1" type="audio/mpeg"/><itunes:duration>4032</itunes:duration></item>
<item><title>Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 1</title><guid isPermaLink="false">g1</guid><pubDate>Mon, 30 Nov 2026 19:07:14 -0600</pubDate><enclosure url="https://a/1.mp3" length="1" type="audio/mpeg"/><itunes:duration>1:05:00</itunes:duration></item>
<item><title>Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class 1</title><guid isPermaLink="false">g1b</guid><pubDate>Mon, 30 Nov 2026 19:07:14 -0600</pubDate><enclosure url="https://a/1b.mp3" length="1" type="audio/mpeg"/></item>
</channel></rss>`

describe('buildCatalog', () => {
  it('parses, dedupes, orders', () => {
    const cat = buildCatalog([parseFeed(xml, f('heartwork'))], [], new Date('2026-12-10'))
    expect(cat.episodes).toHaveLength(2)
    expect(cat.episodes.map((e) => e.number)).toEqual([1, 2])
    expect(cat.episodes[0].durationSec).toBe(3900)
    expect(cat.series[0]).toMatchObject({ title: 'The Messenger', status: 'ongoing', episodeCount: 2 })
    expect(cat.programs.find((p) => p.id === 'heartwork')?.artwork).toBe('https://img/h.jpg')
  })
})

describe('fetchCatalog', () => {
  it('survives a failing feed and reports it', async () => {
    const { fetchCatalog } = await import('../shared/build')
    const fake = (async (url: string) => (url.includes('heartwork') ? new Response(xml) : new Response('nope', { status: 500 }))) as typeof fetch
    const cat = await fetchCatalog(fake)
    expect(cat.episodes).toHaveLength(2)
    expect(cat.errors).toHaveLength(4)
  })
})

describe('older Heartwork titles (number inside series name)', () => {
  const item = (title: string, i: number) => ({ guid: `o${i}`, title, pubDate: new Date(2023, 0, i + 1).toISOString(), audioUrl: `https://a/${i}.mp3`, durationSec: 3000 })
  const titles = [
    'Heartwork: Surah Yusuf 17 | Ustadh AbdelRahman Murphy',
    'Heartwork: Surah Yusuf 18 | Ustadh AbdelRahman Murphy',
    'Heartwork: Surah Yusuf 20 - Conclusion | Ustadh AbdelRahman Murphy',
    'Heartwork: Becoming a Friend of Allah: Lessons from the Life of Ibrahim 1',
    'Heartwork: Becoming a Friend of Allah 2 - A Conversation with Sheikh Yasir Qadhi',
    'Heartwork: Becoming a Friend of Allah 3',
    'Heartwork: Finding Meaning in Trials 3',
    'Heartwork: Finding meaning in Trials 8 with guest Sami Hamdi',
    'Heartwork: Finding Meaning in Trails 9 - Patience',
    'Heartwork: Arafah Session',
    'Heartwork: Advice on Time Through Surah Asr',
  ]
  const cat = buildCatalog([{ feed: f('heartwork'), items: titles.map(item) }], [], new Date('2026-12-10'))
  const byTitle = (t: string) => cat.series.find((s) => s.title === t)!
  it('groups numbered parts into one series', () => {
    expect(byTitle('Surah Yusuf').episodeCount).toBe(3)
    expect(byTitle('Becoming a Friend of Allah').episodeCount).toBe(3)
    expect(byTitle('Finding Meaning in Trials').episodeCount).toBe(3)
  })
  it('keeps part subtitles and numbers', () => {
    const eps = cat.episodes.filter((e) => e.seriesId === byTitle('Finding Meaning in Trials').id)
    expect(eps.map((e) => e.title)).toEqual(['Class 3', 'Class 8 · with guest Sami Hamdi', 'Class 9 · Patience'])
  })
  it('bundles one-offs', () => {
    const s = byTitle('Standalone Sessions')
    expect(s.episodeCount).toBe(2)
    expect(cat.episodes.filter((e) => e.seriesId === s.id).map((e) => e.title).sort()).toEqual(['Advice on Time Through Surah Asr', 'Arafah Session'])
  })
})

describe('older Heartwork title formats (live feed, Dec 2026)', () => {
  const hw = (t: string) => classify(t, f('heartwork'), d)
  it('Messenger with ﷺ and a topic', () => {
    expect(hw('Heartwork: The Messenger ﷺ - The final smile of the Prophet ﷺ')).toMatchObject({ seriesTitle: 'The Messenger', title: 'The final smile of the Prophet ﷺ' })
    expect(hw('Heartwork, the Messenger ﷺ - Adiy ibn Hatim, the story of the leader who accepted the Prophet ﷺ').seriesTitle).toBe('the Messenger')
    expect(hw('Heartwork, The Messenger ﷺ: The last tribe to accept, and the death of Abdullah b. Ubayy').seriesTitle).toBe('The Messenger')
  })
  it('for Young Professionals variants', () => {
    for (const t of ['Heartwork for Young Professionals - the Messenger ﷺ, a study of the life of the Prophet Muhammad ﷺ.', 'Heartwork: The Messenger, a lesson for Young Professionals', 'Heartwork: The Messenger, for Young Professionals (Ages 22+)', 'Heartwork for Young Professionals: The Messenger', 'Heartwork: The Messenger for Young Professionals']) {
      expect(seriesKey(hw(t).seriesTitle), t).toBe('the messenger')
    }
  })
  it('Surah Taha variants group together', () => {
    const cases: [string, number | undefined][] = [
      ['Heartwork: Quran for Young Professionals - Surah Taha 1', 1],
      ['Heartwork: Quran for Young Professionals - Study of Surah Taha 3', 3],
      ['Heartwork: Quran Study for Young Professionals - Surah Taha 5', 5],
      ['Heartwork - Quran Study: Surah Taha 8', 8],
      ['Heartwork: Quran Study of Surah Taha - Musa’s engagement with Pharoah', undefined],
      ['Heartwork - Community Quran Study of Surah Taha: Parting the sea or drowning in arrogance', undefined],
      ['Heartwork for Young Professionals: Surah Taha', undefined],
      ['Heartwork - Community Quran Study of Surah Taha 20:111-127', undefined],
      ['Heartwork - Community Quran Study of Surah Taha: Conclusion, verses 129 - 135', undefined],
    ]
    for (const [t, n] of cases) {
      const c = hw(t)
      expect(seriesKey(c.seriesTitle), t).toBe('surah taha')
      expect(c.number, t).toBe(n)
    }
  })
  it('Purification topics and Surah al- variants', () => {
    expect(hw('Heartwork: Purification of The Heart - Arrogance')).toMatchObject({ seriesTitle: 'Purification of The Heart', title: 'Arrogance' })
    expect(hw('Heartwork - Purification of The Heart 1: The Essentials')).toMatchObject({ seriesTitle: 'Purification of The Heart', number: 1 })
    expect(seriesKey(hw('Heartwork - Surah Al Baqarah 1 - Knowing that we don’t know').seriesTitle)).toBe(seriesKey(hw('Heartwork - Surah Baqarah 2').seriesTitle))
    expect(seriesKey('Surah al Kahf')).toBe(seriesKey('Surah Kahf'))
  })
  it('Session words', () => {
    expect(hw('Heartwork: The Virtues of Good Friendship, Session Two')).toMatchObject({ seriesTitle: 'The Virtues of Good Friendship', number: 2 })
  })
})

describe('qalam catch-all fixes', () => {
  const q = FEEDS.find((x) => x.id === 'qalam')!
  const d = '2026-01-01T00:00:00.000Z'
  it('routes "Khutbah – X" into Khutbah', () => {
    const c = classify('Khutbah – Staying sincere', q, d)
    expect(c.seriesTitle).toBe('Khutbah'); expect(c.title).toBe('Staying sincere')
  })
  it('splits numbered dash series', () => {
    expect(classify('The Sound Heart – Episode 3', q, d)).toMatchObject({ seriesTitle: 'The Sound Heart', number: 3 })
    expect(classify('A Glimpse Into the Afterlife – Night 2', q, d)).toMatchObject({ seriesTitle: 'A Glimpse Into the Afterlife', number: 2 })
    expect(classify('Isra wal Miraj – Part 2 – The Journey', q, d)).toMatchObject({ seriesTitle: 'Isra wal Miraj', number: 2, title: 'The Journey' })
    expect(classify('Dhul Hijjah -The Journey of Devotion – Part 1', q, d).byRule).toBe(true)
  })
  it('leaves one-off talks in the yearly bucket', () => {
    expect(classify('Virtues of Arafah', q, d).seriesTitle).toBe('Talks & Khutbahs 2026')
  })
  it('bare AbdelRahman and Ust prefix resolve to canonical speakers', () => {
    expect(resolveSpeaker('Ustadh AbdelRahman').id).toBe('abdelrahman-murphy')
    expect(resolveSpeaker('Ust Khadeejah Bari').name).toBe('Ustadha Khadeejah Bari')
  })
  it('reads speakers from RSS category/keyword tags', () => {
    const xml = `<rss><channel><item><title>The Tafsīr Podcast: EP 90 – Surah Al-Baqarah</title><guid>g1</guid><pubDate>${d}</pubDate><enclosure url="a.mp3"/><category>Qalam Institute</category><category>Abdul Nasir Jangda</category><itunes:keywords>tafsir, imam adam anwar</itunes:keywords></item></channel></rss>`
    const cat = buildCatalog([parseFeed(xml, q)])
    expect(cat.episodes[0].speakerIds).toEqual(['abdulnasir-jangda', 'adam-anwar'])
  })
})

describe('qalam overrides', () => {
  it('files topic-titled Beloved talks under The Beloved', () => {
    const q = FEEDS.find((x) => x.id === 'qalam')!
    const xml = `<rss><channel><item><title>The Beloved – The Prophet PBUH as a guide</title><guid>b1</guid><pubDate>2026-01-01T00:00:00Z</pubDate><enclosure url="b.mp3"/></item><item><title>The Beloved – Part 1</title><guid>b2</guid><pubDate>2026-01-02T00:00:00Z</pubDate><enclosure url="c.mp3"/></item></channel></rss>`
    expect(buildCatalog([parseFeed(xml, q)]).series[0].title).toBe('The Beloved')
  })
})

describe('speaker fixes (11 Dec 2026)', () => {
  it('bare Mikaeel and Safii resolve to canonical speakers', () => {
    expect(resolveSpeaker('Mikaeel').id).toBe('mikaeel-smith')
    expect(resolveSpeaker('Safii').id).toBe('safi-khan')
    expect(resolveSpeaker('Safii Khan').id).toBe('safi-khan')
  })
  it('Thirty & Up always includes Ustadh Murphy', () => {
    expect(withAlways(['Ustadh Naeem Baig'], 'thirty-up').map((n) => resolveSpeaker(n).id)).toEqual(['abdelrahman-murphy', 'naeem-baig'])
    expect(withAlways(['Ustadh AbdelRahman Murphy'], 'thirty-up')).toHaveLength(1)
    expect(withAlways([], 'heartwork')).toEqual([])
  })
})
