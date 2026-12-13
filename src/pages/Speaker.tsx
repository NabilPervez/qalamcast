import { useParams } from 'react-router-dom'
import { useData } from '../store/catalog'
import { Avatar, PageHeader, Section, SeriesCard, SerifTitle, useTitle } from '../components/ui'
import { EpisodeRow } from '../components/player'

export default function SpeakerPage() {
  const { id = '' } = useParams()
  const data = useData()!
  const speaker = data.speakers.get(id)
  useTitle(speaker?.name)
  if (!speaker) return <div className="page"><PageHeader back /><p className="muted empty">Speaker not found.</p></div>
  const series = data.catalog.series.filter((s) => s.speakerIds.includes(id))
  // A series is "theirs" when they speak in most classes; otherwise list just their guest classes.
  const own = series.filter((s) => {
    const eps = data.bySeries.get(s.id) ?? []
    return eps.filter((e) => e.speakerIds.includes(id)).length >= eps.length / 2
  })
  const guest = data.catalog.episodes.filter((e) => e.speakerIds.includes(id) && !own.some((s) => s.id === e.seriesId))
  const total = data.catalog.episodes.filter((e) => e.speakerIds.includes(id)).length
  return (
    <div className="page">
      <PageHeader back />
      <div className="speaker-hero">
        <Avatar name={speaker.name} photo={speaker.photo} size={88} />
        <SerifTitle text={speaker.name} as="h1" className="series-h1" />
        <div className="muted small">{own.length} series · {total} classes</div>
      </div>
      {own.length > 0 && <Section title="Series"><div className="grid">{own.map((s) => <SeriesCard key={s.id} series={s} />)}</div></Section>}
      {guest.length > 0 && <Section title="Guest appearances"><div className="list">{guest.map((e) => <EpisodeRow key={e.id} e={e} showSeries />)}</div></Section>}
    </div>
  )
}
