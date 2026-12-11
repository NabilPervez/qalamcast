import { PROGRAMS, SPEAKERS, SERIES_RENAMES, type FeedConfig } from './config'

export interface Classified {
  programId: string
  seriesTitle: string
  number?: number
  title: string
  speakerNames: string[]
  byRule: boolean
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' }

export function decode(s: string): string {
  return s
    .replace(/&(amp|quot|#39|apos|lt|gt|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim()
}

/** Common typos in feed titles, applied when grouping series. */
const TYPOS: [RegExp, string][] = [[/\btrails\b/g, 'trials']]

/**
 * Grouping key for a series title: normalized, typos fixed, and cut at the first colon so
 * "Becoming a Friend of Allah: Lessons from the Life of Ibrahim" groups with "Becoming a Friend of Allah".
 */
export function fixTypos(title: string): string {
  return title.replace(/\bTrails\b/g, 'Trials').replace(/\btrails\b/g, 'trials')
}

export function seriesKey(title: string): string {
  let k = normalize(title).replace(/ﷺ/g, '').split(':')[0]
  for (const [re, to] of TYPOS) k = k.replace(re, to)
  k = k.replace(/\bsurah[\s-]+(?:al|an|ar|as|at|ash|ad|az)[\s-]+/g, 'surah ')
  return k.replace(/[^a-z0-9]+/g, ' ').trim()
}

/** Lowercase, strip diacritics, unify dashes/quotes. Used for matching only. */
export function normalize(s: string): string {
  return decode(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/[’‘`]/g, "'")
    .toLowerCase()
    .trim()
}

const HONORIFIC = /^(ustadh(a|ah)?|ust\.?|shaykh|sheikh|shaikh|sh\.?|imam|mufti|dr\.?|sr\.?|br\.?|sister|brother|hafiz|sidi)\s+/i
const CLASS_PART = /^(?:class|session|lesson|part|ep\.?|episode)\s*#?\s*(\d+)$/i
const GENERIC_SUBS = new Set(['spiritual development for adults', 'spiritual development for adults (ages 30+)'])

export function slugify(s: string): string {
  return normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function stripHonorific(name: string): string {
  let n = name.trim()
  while (HONORIFIC.test(n)) n = n.replace(HONORIFIC, '')
  return n
}

export function knownSpeaker(part: string) {
  const n = normalize(stripHonorific(part))
  return SPEAKERS.find((s) => s.aliases.some((a) => n === a || (a.includes(' ') && n.includes(a))))
}

/** True when a title segment is a speaker credit ("Ustadh X", "X and Shaykh Y", or a known name). */
export function isSpeakerPart(part: string): boolean {
  const pieces = splitSpeakers(part)
  return pieces.length > 0 && pieces.every((p) => HONORIFIC.test(p) || !!knownSpeaker(p))
}

export function splitSpeakers(part: string): string[] {
  return part
    .split(/\s*(?:,|&|\band\b|\bwith\b|\bw\/)\s*/i)
    .map((p) => p.trim())
    .filter((p) => p.length > 1)
}

export interface ResolvedSpeaker { id: string; name: string; photo?: string }

export function resolveSpeaker(raw: string): ResolvedSpeaker {
  const known = knownSpeaker(raw)
  if (known) return { id: known.id, name: known.name, ...(known.photo ? { photo: known.photo } : {}) }
  const bare = stripHonorific(raw)
  return { id: slugify(bare), name: raw.trim() }
}

const WORD_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }

function cleanSeries(s: string): string {
  const t = s
    .replace(/\s*ﷺ\s*/g, ' ')
    .replace(/,\s*a study of .*$/i, '')
    .replace(/\s*,?\s*(?:a lesson\s+)?for young professionals.*$/i, '')
    .replace(/(?:,\s*session(?:\s+(?:one|two|three|four|five|six|seven|eight|nine|ten))?|\s+session\s+(?:one|two|three|four|five|six|seven|eight|nine|ten))$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:|,\-–—]+|[\s:|,\-–—]+$/g, '')
    .trim()
  return SERIES_RENAMES[normalize(t)] ?? t
}

export function classify(rawTitle: string, feed: FeedConfig, publishedAt: string): Classified {
  const title = decode(rawTitle).replace(/[–—]/g, '–')
  const norm = normalize(title)
  const year = publishedAt.slice(0, 4)

  // 1. Roots-style programs: "Program: Sub | Speaker | Class N" (separators vary).
  for (const p of PROGRAMS) {
    const prefix = p.prefixes.find((x) => norm.startsWith(x))
    if (!prefix) continue
    const rest = title.slice(prefix.length)
      .replace(/^[\s:|,\-–]+/, '')
      .replace(/^for young professionals\b\s*[-–:|,]?\s*/i, '')
      // "Quran for Young Professionals - Surah Taha 1", "Community Quran Study of Surah Taha: …" → "Surah Taha …"
      .replace(/^(?:community\s+)?quran(?:\s+study)?(?:\s+for young professionals)?(?:\s+of)?\s*[-–:]?\s*(?:study of\s+)?(?=\S)/i, '')
      // verse references ("20:111-127", "verses 129 - 135") are not class numbers
      .replace(/\s*\b\d{1,3}:\d{1,3}(?:\s*-\s*\d{1,3})?\b/g, '')
      .replace(/,?\s*verses?\s+\d{1,3}(?:\s*-\s*\d{1,3})?/gi, '')
    const parts = rest.split('|').map((x) => x.trim()).filter(Boolean)
    let number: number | undefined
    const speakers: string[] = []
    const others: string[] = []
    for (const part of parts) {
      const word = part.match(/^(.*?),?\s*session\s+(one|two|three|four|five|six|seven|eight|nine|ten)$/i)
      if (word) { number = WORD_NUM[word[2].toLowerCase()]; others.push(word[1]); continue }
      const cls = part.match(CLASS_PART)
      const tail = part.match(/^(.*?)\s*[-–:]?\s*(?:class|session|part)\s*#?\s*(\d+)$/i) ?? part.match(/^(.*?)\s*#(\d+)$/)
      if (cls) number = Number(cls[1])
      else if (isSpeakerPart(part)) speakers.push(...splitSpeakers(part))
      else if (tail && tail[1]) { number = Number(tail[2]); others.push(tail[1]) }
      else others.push(part)
    }
    let sub = others[0] ? cleanSeries(others[0]) : ''
    let subTitle = ''
    // Older titles put the class number inside the series name:
    // "Surah Yusuf 18", "Surah Yusuf 20 - Conclusion", "Finding meaning in Trials 8 with guest Sami Hamdi",
    // "Becoming a Friend of Allah: Lessons from the Life of Ibrahim 1".
    if (number === undefined && sub) {
      const m = sub.match(/^(.*?\D)\s*(\d{1,3})(?:\s*([-–:]|\bwith\b)\s*(.+))?$/i)
      if (m && m[1].trim().length > 2 && !/\b(juz|surah|ayah|ayat|verse)$/i.test(m[1].trim())) {
        number = Number(m[2])
        subTitle = m[4] ? (/^with$/i.test(m[3]) ? `with ${m[4]}` : m[4]) : ''
        sub = cleanSeries(m[1])
      }
    }
    // "The Messenger ﷺ - The final smile", "Purification of the Heart: Backbiting" → series + topic.
    if (number === undefined && sub) {
      const raw = others[0] ?? ''
      const sp = raw.match(/^(.{3,60}?)\s*ﷺ?(?:\s+[-–]\s+|:\s+|,\s+(?=[a-z]))(.+)$/i)
      if (sp && !/^\s*$/.test(sp[2])) {
        const head = cleanSeries(sp[1])
        if (head && !GENERIC_SUBS.has(normalize(head)) && !/^(surah|ayah)$/i.test(head)) { sub = head; subTitle = sp[2].trim() }
      }
    }
    if (!sub || GENERIC_SUBS.has(normalize(sub))) sub = 'Early Sessions'
    withAlways(speakers, p.id)
    if (!speakers.length && p.defaultSpeaker) speakers.push(SPEAKERS.find((s) => s.id === p.defaultSpeaker)!.name)
    return {
      programId: p.id,
      seriesTitle: sub,
      number,
      title: number !== undefined ? `Class ${number}${subTitle ? ` · ${subTitle}` : ''}` : subTitle || others.slice(1).join(' · ') || sub,
      speakerNames: speakers,
      byRule: sub !== 'Early Sessions' || number !== undefined,
    }
  }

  // 2. Qalam feed: "{Series}: EP {N} – {Title}"
  const ep = title.match(/^(.+?):\s*EP\.?\s*(\d+)\s*[-–:]?\s*(.*)$/i)
  if (ep) {
    const { text, speakers } = pullSpeakers(ep[3] || `Episode ${ep[2]}`)
    return { programId: feed.defaultProgram, seriesTitle: cleanSeries(ep[1]), number: Number(ep[2]), title: text, speakerNames: speakers, byRule: true }
  }

  // 3. YouTube-style Tafsir: "{Title} | Tafsir al-Qur'an | Class {N} | {Speaker}"
  const tafsir = title.match(/^(.+?)\s*\|\s*Tafs[iī]r al-Qur['’]?an\s*\|?\s*Class\s*(\d+)\s*(?:\|\s*(.+))?$/i)
  if (tafsir) {
    return { programId: feed.defaultProgram, seriesTitle: 'Tafsīr al-Qurʾān', number: Number(tafsir[2]), title: tafsir[1], speakerNames: tafsir[3] ? splitSpeakers(tafsir[3]) : [], byRule: true }
  }

  // 4. "{Series}: {Title}" or "{Series} | {Title}" with a short series name.
  const { text, speakers } = pullSpeakers(title)
  const named = text.match(/^([^:|]{3,48}?)\s*[:|]\s*(.+)$/)
  if (named && !/^(surah|ayah)\b/i.test(named[1])) {
    const num = named[2].match(/(?:EP|Class|Part|Episode|#)\s*\.?\s*(\d+)/i)
    return { programId: feed.defaultProgram, seriesTitle: cleanSeries(named[1]), number: num ? Number(num[1]) : undefined, title: named[2], speakerNames: speakers, byRule: true }
  }

  // 5. Dash-separated: "Khutbah – Staying sincere" → Khutbah; "The Sound Heart – Episode 3",
  //    "A Glimpse Into the Afterlife – Night 2", "Isra wal Miraj – Part 1 – The Journey" → numbered series.
  const dash = text.match(/^(.{3,60}?)\s*[–—]\s*(.+)$/) ?? text.match(/^(.{3,60}?)\s+-\s*(.+)$/)
  if (dash) {
    const head = cleanSeries(dash[1])
    if (/^khutbah$/i.test(head)) return { programId: feed.defaultProgram, seriesTitle: 'Khutbah', title: dash[2], speakerNames: speakers, byRule: true }
    const n = dash[2].match(/^(?:Part|Episode|EP|Night|Session)\s*\.?\s*(\d+)\s*(?:[-–:]\s*(.+))?$/i)
    if (n) return { programId: feed.defaultProgram, seriesTitle: head, number: Number(n[1]), title: n[2] ?? dash[2], speakerNames: speakers, byRule: true }
  }

  // 6. Fallback: bucket by year.
  return { programId: feed.defaultProgram, seriesTitle: `Talks & Khutbahs ${year}`, title: text, speakerNames: speakers, byRule: false }
}

/** Remove "| Speaker" segments from a free-form title and return them. */
function pullSpeakers(t: string): { text: string; speakers: string[] } {
  const parts = t.split('|').map((x) => x.trim()).filter(Boolean)
  const speakers: string[] = []
  const keep: string[] = []
  parts.forEach((p, i) => (i > 0 && isSpeakerPart(p) ? speakers.push(...splitSpeakers(p)) : keep.push(p)))
  // "Title - Shaykh X" suffix
  let text = keep.join(' | ')
  const dash = text.match(/^(.+?)\s+[-–]\s+((?:ustadh|ustadha|shaykh|sheikh|mufti|imam|dr\.?)\s.+)$/i)
  if (dash) { text = dash[1]; speakers.push(...splitSpeakers(dash[2])) }
  return { text, speakers }
}

/** Programs with a fixed main teacher (e.g. Thirty & Up → Ustadh Murphy): make sure that speaker is listed first. */
export function withAlways(names: string[], programId: string): string[] {
  const id = PROGRAMS.find((p) => p.id === programId)?.alwaysSpeaker
  const sp = id && SPEAKERS.find((s) => s.id === id)
  if (sp && !names.some((n) => resolveSpeaker(n).id === sp.id)) names.unshift(sp.name)
  return names
}
