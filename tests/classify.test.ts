import { describe, it, expect } from 'vitest'
import { classify, resolveSpeaker } from '../shared/classify'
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
