import { PageHeader, Icon, SerifTitle, useTitle } from '../components/ui'
import { SUPPORT } from '../lib'

const ORGS = [
  { id: 'roots', name: 'Roots Community', eyebrow: 'Roots DFW', blurb: 'Weekly halaqas, youth programs and community spaces in Dallas–Fort Worth. Become a sustaining member to keep the classes going.', cta: 'Sustain Roots', href: SUPPORT.roots },
  { id: 'qalam', name: 'Qalam Institute', eyebrow: 'Qalam', blurb: 'Seminary programs, Quran and Arabic study, and the lectures in this app. Your support funds the teachers and students behind them.', cta: 'Support Qalam', href: SUPPORT.qalam },
] as const

export default function Donate() {
  useTitle('Support the teachers')
  return (
    <div className="page">
      <PageHeader back />
      <div className="donate-hero">
        <span className="donate-mark"><Icon name="heart" size={26} /></span>
        <div className="eyebrow">Sadaqah jariyah</div>
        <SerifTitle text="Support the teachers" as="h1" className="brand" />
        <p className="muted">Every class here is free, streamed straight from Roots and Qalam. If it benefits you, help them keep teaching.</p>
      </div>
      <div className="donate-grid">
        {ORGS.map((o) => (
          <section key={o.id} className={`donate-card ${o.id}`}>
            <div className="eyebrow">{o.eyebrow}</div>
            <h2 className="serif">{o.name}</h2>
            <p className="muted small">{o.blurb}</p>
            <a className="btn-primary" href={o.href} target="_blank" rel="noreferrer">{o.cta} ↗</a>
          </section>
        ))}
      </div>
      <p className="muted small donate-note">Donations go directly to each organization. Qalam Cast is an unofficial personal app and never handles payments.</p>
    </div>
  )
}
