export type ChannelId = 'roots' | 'qalam'

export interface Speaker {
  id: string
  name: string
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
  audioUrl: string
  link?: string
  classifiedBy: 'rule' | 'fallback'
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
