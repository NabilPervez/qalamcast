// DEV-only sample catalog so the UI can be built without network access to the feeds.
import { buildCatalog, type ParsedFeed } from '../../shared/build'
import { FEEDS } from '../../shared/config'
import type { Catalog } from '../../shared/types'

const AUDIO = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3'

function items(feedId: string, titles: string[], startDaysAgo: number): ParsedFeed {
  const feed = FEEDS.find((f) => f.id === feedId)!
  return {
    feed,
    items: titles.map((title, i) => ({
      guid: `${feedId}-${i}`,
      title,
      pubDate: new Date(Date.now() - (startDaysAgo + (titles.length - i) * 7) * 864e5).toISOString(),
      audioUrl: AUDIO,
      durationSec: 3000 + ((i * 377) % 1500),
    })),
  }
}

const range = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i + 1))

export function fixture(): Catalog {
  return buildCatalog([
    items('heartwork', [
      ...range(13, (i) => `Heartwork: Finding Felicity | Ustadh AbdelRahman Murphy | Class ${i}`),
      ...range(23, (i) => `Heartwork: From Heaven to Earth | Ustadh AbdelRahman Murphy | Class ${i}`),
      'Soul Food for College Students: Beyond the Grave | Class 4',
      ...range(29, (i) => `Heartwork: The Messenger | Ustadh AbdelRahman Murphy | Class ${i}`),
    ], -6),
    items('thirtyup', [
      ...range(6, () => 'Thirty & Up: Spiritual Development for Adults | Ustadh AbdelRahman Murphy'),
      ...range(35, (i) => `Thirty & Up | Treasury of Imam Al-Ghazāli | Class ${i} | Ustadh AbdelRahman Murphy`),
      ...range(40, (i) => `Thirty & Up | Content of Character | Class ${i} | ${i === 5 ? 'Ustadh AbdelRahman Murphy and Shaykh Ahmed Billoo' : i === 40 ? 'Ustadh Naeem Baig' : 'Ustadh AbdelRahman Murphy'}`),
      ...range(18, (i) => `Thirty & Up | The Secrets of Prayer | Class ${i} | Ustadh AbdelRahman Murphy`),
    ], -2),
    items('soulfood', [
      ...range(8, (i) => `Soul Food for College Students: Prophetic Prayers | Class ${i} | Safi Khan`),
      ...range(6, (i) => `Soul Food for College Students: Pathways to Guidance | Class ${i} | Imam Suhaib Webb`),
    ], 3),
    items('exploring', range(51, (i) => `Exploring the Quran for Women: Lessons from the Prophet's ﷺ Life | Ustadha Fatima Lette | Class ${i}`), 1),
    items('qalam', [
      ...range(12, (i) => `The Tafsīr Podcast: EP ${90 + i} – Surah Al-Baqarah (Ayah ${200 + i * 2}-${201 + i * 2})`),
      ...range(10, (i) => `Stories of the Companions: EP ${i} – Companion ${i} | Mufti Hussain Kamani`),
      ...range(6, (i) => `The Names: EP ${30 + i} – Name ${i} | Shaykh AbdulNasir Jangda`),
    ], 0),
  ])
}
