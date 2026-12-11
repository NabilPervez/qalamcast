import type { ChannelId } from './types'

export interface FeedConfig {
  id: string
  url: string
  channel: ChannelId
  /** Program this feed belongs to when a title has no recognizable program prefix. */
  defaultProgram: string
}

export const FEEDS: FeedConfig[] = [
  { id: 'heartwork', url: 'https://feed.podbean.com/heartwork/feed.xml', channel: 'roots', defaultProgram: 'heartwork' },
  { id: 'thirtyup', url: 'https://feed.podbean.com/thirtyup/feed.xml', channel: 'roots', defaultProgram: 'thirty-up' },
  { id: 'soulfood', url: 'https://feed.podbean.com/soulfoodcollege/feed.xml', channel: 'roots', defaultProgram: 'soul-food' },
  { id: 'exploring', url: 'https://feed.podbean.com/exploringthequran/feed.xml', channel: 'roots', defaultProgram: 'exploring-quran' },
  { id: 'qalam', url: 'https://feeds.feedburner.com/qalaminstitute/podcast', channel: 'qalam', defaultProgram: 'qalam' },
]

export interface ProgramDef {
  id: string
  channel: ChannelId
  title: string
  /** Title prefixes (lowercase, normalized) that identify this program. */
  prefixes: string[]
  defaultSpeaker?: string
  /** Every class in this program includes this speaker (other speakers are kept as guests). */
  alwaysSpeaker?: string
  schedule?: string
}

export const PROGRAMS: ProgramDef[] = [
  { id: 'heartwork', channel: 'roots', title: 'Heartwork', prefixes: ['heartwork'], defaultSpeaker: 'abdelrahman-murphy', schedule: 'Mondays' },
  { id: 'thirty-up', channel: 'roots', title: 'Thirty & Up', prefixes: ['thirty & up', 'thirty and up', 'thirty &amp; up'], defaultSpeaker: 'abdelrahman-murphy', alwaysSpeaker: 'abdelrahman-murphy', schedule: 'Tuesdays' },
  { id: 'soul-food', channel: 'roots', title: 'Soul Food', prefixes: ['soul food for college students', 'soul food'], defaultSpeaker: 'safi-khan', schedule: 'Thursdays' },
  { id: 'exploring-quran', channel: 'roots', title: 'Exploring the Quran', prefixes: ['exploring the quran for women', "exploring the qur'an for women", 'exploring the quran'], defaultSpeaker: 'fatima-lette', schedule: 'Sundays' },
  { id: 'qalam', channel: 'qalam', title: 'Qalam Podcast', prefixes: [] },
]

/** Canonical speakers. `photo`: optional headshot URL or /speakers/<id>.jpg in public/ (initials show when unset).
 *  Canonical speakers. Aliases are matched after normalize() and honorific stripping. */
export const SPEAKERS: { id: string; name: string; aliases: string[]; photo?: string }[] = [
  { id: 'abdelrahman-murphy', name: 'Ustadh AbdelRahman Murphy', aliases: ['abdelrahman murphy', 'abdel rahman murphy', 'abdulrahman murphy', 'murphy', 'abdelrahman', 'abdel rahman'] },
  { id: 'abdulnasir-jangda', name: 'Shaykh AbdulNasir Jangda', aliases: ['abdulnasir jangda', 'abdul nasir jangda', 'jangda'] },
  { id: 'hussain-kamani', name: 'Mufti Hussain Kamani', aliases: ['hussain kamani', 'kamani'] },
  { id: 'fatima-lette', name: 'Ustadha Fatima Lette', aliases: ['fatima lette', 'lette'] },
  { id: 'mikaeel-smith', name: 'Shaykh Mikaeel Ahmed Smith', aliases: ['mikaeel ahmed smith', 'mikaeel smith', 'mikaeel'] },
  { id: 'safi-khan', name: 'Safi Khan', aliases: ['safi khan', 'safii khan', 'safii', 'safi'] },
  { id: 'ahmed-billoo', name: 'Shaykh Ahmed Billoo', aliases: ['ahmed billoo', 'billoo'] },
  { id: 'naeem-baig', name: 'Ustadh Naeem Baig', aliases: ['naeem baig'] },
  { id: 'suhaib-webb', name: 'Imam Suhaib Webb', aliases: ['suhaib webb'] },
  { id: 'adam-anwar', name: 'Imam Adam Anwar', aliases: ['adam anwar'] },
  { id: 'muntasir-zaman', name: 'Mufti Muntasir Zaman', aliases: ['muntasir zaman'] },
  { id: 'omar-hedroug', name: 'Shaykh Omar Hedroug', aliases: ['omar hedroug'] },
  { id: 'noman-hussain', name: 'Noman Hussain', aliases: ['noman hussain'] },
  { id: 'khadeejah-bari', name: 'Ustadha Khadeejah Bari', aliases: ['khadeejah bari', 'khadijah bari'] },
  { id: 'samrina-qureshi', name: 'Ustadha Samrina Qureshi', aliases: ['samrina qureshi'] },
  { id: 'rabbia-razzaque', name: 'Ustadha Rabbia Razzaque', aliases: ['rabbia razzaque', 'rabia razzaque'] },
  { id: 'zara-huda', name: 'Ustadha Zara Huda', aliases: ['zara huda'] },
  { id: 'ameen-almallah', name: 'Ustadh Ameen Almallah', aliases: ['ameen almallah', 'ameen al mallah'] },
]

/** Manual fixes, keyed by normalized raw title. */
export const OVERRIDES: Record<string, { hide?: boolean; series?: string; program?: string }> = {
  'the beloved - the prophet pbuh as a community member': { series: 'The Beloved' },
  'the beloved - the prophet pbuh as a family member': { series: 'The Beloved' },
  'the beloved - the prophet pbuh as a guide': { series: 'The Beloved' },
}

export const SERIES_RENAMES: Record<string, string> = {
  'reflecting on reality - lessons from surah qaf': 'Reflecting on Reality: Surah Qaf',
  'dhul hijjah -the journey of devotion': 'Dhul Hijjah: The Journey of Devotion',
  'treasury of imam al-ghazali': 'Treasury of Imam al-Ghazālī',
}

/** A series with no new class in this many days is treated as complete. */
export const ONGOING_DAYS = 21

/** YouTube channels. Handles/usernames are resolved to channel ids at runtime; set `id` to skip the lookup. */
export const YT_CHANNELS: { channel: ChannelId; id?: string; handles: string[]; usernames: string[] }[] = [
  { channel: 'roots', handles: ['@RootsDFW', '@RootsCommunity', '@rootscommunitydfw'], usernames: ['rootsdfw'] },
  { channel: 'qalam', handles: ['@QalamInstitute', '@qalaminstitute'], usernames: ['qalaminstitute'] },
]

/** Non-lecture playlists to skip: kids/teen programs, promos, trailers, fundraisers, announcements. */
export const YT_EXCLUDE = {
  keywords: ['bloom', 'legacy', 'heroes of islam', 'teen talk', 'goat', 'kids', 'children', 'youth', 'promo', 'trailer', 'fundrais', 'announcement', 'shorts', 'clips', 'highlights', 'ramadan appeal', 'launchgood', 'sustain'],
  playlistIds: [] as string[],
}

/** Playlists that only repeat other playlists (ignored for series naming, videos still count). */
export const YT_AGGREGATE_PLAYLISTS = ['all uploads', 'uploads', 'all videos', 'full lectures', 'livestreams', 'live streams', 'popular']

/** Videos shorter than this are treated as Shorts/clips and hidden unless "Show Shorts" is on. */
export const MIN_VIDEO_SEC = 180

/** Default program for YouTube videos whose title has no program prefix. */
export const YT_DEFAULT_PROGRAM: Record<ChannelId, string> = { roots: 'roots-talks', qalam: 'qalam' }

/** Programs that only exist on YouTube (added to the catalog when they have videos). */
export const YT_PROGRAMS: ProgramDef[] = [
  { id: 'roots-talks', channel: 'roots', title: 'Roots Talks', prefixes: [] },
]
