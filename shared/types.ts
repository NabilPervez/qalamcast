export type ChannelId = 'roots' | 'qalam'

export interface Speaker {
  id: string
  name: string
  /** Optional headshot URL (set in SPEAKERS.photo). */
  photo?: string
}

export interface Program {
  id: string
  channel: ChannelId
  title: string
  schedule?: string
  artwork?: string
}

export interface Series {
  id: string
  programId: string
  channel: ChannelId
  title: string
  speakerIds: string[]
  status: 'ongoing' | 'complete'
  firstDate: string
  lastDate: string
  episodeCount: number
  hue: number
}

export interface Episode {
  id: string
  seriesId: string
  programId: string
  number?: number
  title: string
  rawTitle: string
  publishedAt: string
  durationSec: number
  speakerIds: string[]
  /** Podcast audio URL. Empty string for video-only episodes. */
  audioUrl: string
  link?: string
  classifiedBy: 'rule' | 'fallback'
  /** Match key `program|seriesKey|number`, used to pair podcast and YouTube versions. */
  key?: string
  /** Defaults to 'audio' when missing (catalogs from v0.2). */
  kind?: 'audio' | 'video' | 'both'
  video?: { id: string; durationSec: number; thumb?: string }
  live?: LiveInfo
}

export interface LiveInfo { state: 'upcoming' | 'live' | 'replay'; startsAt?: string }

export interface YtVideo {
  id: string
  channel: ChannelId
  title: string
  publishedAt: string
  durationSec: number
  thumb?: string
  /** Titles of the (non-excluded) playlists this video is in. */
  playlists: string[]
  live?: LiveInfo
  embeddable?: boolean
}

export interface YtCatalog {
  disabled?: boolean
  generatedAt: string
  videos: YtVideo[]
  errors: string[]
}

export interface Catalog {
  version: string
  generatedAt: string
  speakers: Speaker[]
  programs: Program[]
  series: Series[]
  episodes: Episode[]
  errors: string[]
}
