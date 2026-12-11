import { useState } from 'react'
import { useData } from '../store/catalog'
import { useProgress } from '../store/progress'
import { SerifTitle } from '../components/ui'
import { EpisodeRow } from '../components/player'

type Tab = 'progress' | 'completed' | 'history'

export default function Library() {
  const data = useData()!
  const progress = useProgress((s) => s.progress)
  const [tab, setTab] = useState<Tab>('progress')
  const entries = Object.entries(progress).filter(([id]) => data.episodes.has(id)).sort((a, b) => b[1].at - a[1].at)
  const list = entries
    .filter(([, p]) => (tab === 'progress' ? !p.done && p.pos > 15 : tab === 'completed' ? p.done : true))
    .map(([id]) => data.episodes.get(id)!)
  const empty = { progress: 'Nothing in progress yet. Start a class and it will show up here.', completed: 'Finished classes will collect here.', history: 'Your listening history will appear here.' }[tab]
  return (
    <div className="page">
      <header className="home-head"><div><div className="eyebrow">Your listening</div><SerifTitle text="My library" as="h1" className="brand" /></div></header>
      <div className="seg" role="tablist">
        {([['progress', 'In progress'], ['completed', 'Completed'], ['history', 'History']] as [Tab, string][]).map(([t, l]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{l}</button>
        ))}
      </div>
      {list.length ? <div className="list">{list.map((e) => <EpisodeRow key={e.id} e={e} showSeries />)}</div> : <p className="muted empty">{empty}</p>}
    </div>
  )
}
