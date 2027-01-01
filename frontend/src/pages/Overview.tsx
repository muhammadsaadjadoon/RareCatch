import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, fine, num, pct, type Overview as Data, type Sample } from '../api'
import { useSession } from '../session'
import { Days } from '../parts/charts'
import { Masthead } from '../parts/Shell'
import { Card, Loading } from '../parts/ui'
import { ProjectCard } from './Projects'

const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

export default function Overview() {
  const { user } = useSession(), [d, setD] = useState<Data | null>(null), [samples, setSamples] = useState<Sample[]>([]), [error, setError] = useState('')
  const load = useCallback(() => { api.overview().then(setD, (e: Error) => setError(e.message)) }, [])
  useEffect(() => { load(); api.samples().then(setSamples, () => undefined) }, [load])
  const running = d?.projects.some((p) => p.status === 'running')
  useEffect(() => { if (!running) return; const t = setInterval(load, 1500); return () => clearInterval(t) }, [running, load])
  const first = user!.name.split(' ')[0], title = user!.guest ? hello() : `${hello()}, ${first}`
  if (error) return <p className="alert wide" role="alert">{error}</p>
  if (!d) return <Loading />
  const t = d.totals, done = t.caught + t.false
  if (!d.projects.length) return (
    <><Masthead title={title} text="Start with a problem that is ready, or bring your own table." side={<Link to="/app/new" className="btn hot big">Use my own table</Link>} />
      <div className="wide over"><div className="starters">{samples.map((s) => <Link key={s.id} to={`/app/new?sample=${s.id}`} className="card starter"><Rarity base={s.base} /><h2>{s.about}</h2><p className="muted">{num(s.rows)} cases. One in {num(1 / s.base)} is rare.</p><p className="muted">{s.source}</p><span className="go">Open {s.title.toLowerCase()}<ArrowRight size={17} /></span></Link>)}</div>
        <p className="muted centre">New to rare classes? <Link to="/app/playbook">The playbook</Link> explains every strategy with real results.</p></div></>
  )
  return (
    <>
      <Masthead title={title} text={t.waiting ? `${num(t.waiting)} ${t.waiting === 1 ? 'case is' : 'cases are'} waiting for your decision.` : 'Your queue is empty.'} side={t.waiting > 0 && <Link to="/app/queue" className="btn hot big">Start reviewing<ArrowRight size={19} /></Link>}>
        <dl className="figures"><div><dt>Cases watched</dt><dd>{num(t.checked_rows)}</dd></div><div><dt>Flagged</dt><dd>{num(t.flagged)}<small>{t.checked_rows ? fine(t.flagged / t.checked_rows) : ''}</small></dd></div><div className="key"><dt>Caught</dt><dd>{num(t.caught)}</dd></div><div><dt>Flags that were right</dt><dd>{done ? pct(t.caught / done) : 'none yet'}</dd></div><div><dt>Saved by checking</dt><dd>{num(d.saved)}</dd></div></dl>
      </Masthead>
      <div className="wide over columns">
        <Card title="Most urgent" aside={t.waiting > 0 && <Link to="/app/queue" className="more">All {num(t.waiting)}</Link>}><p className="muted">Ordered by expected damage: chance times the cost of a miss.</p>
          {d.urgent.length ? <ul className="urgent">{d.urgent.map((c) => <li key={c.id}><Link to={`/app/queue?case=${c.id}`}><strong className="chance">{fine(c.chance)}</strong><span><b>{c.reasons[0] ? `${c.reasons[0].column.replaceAll('_', ' ')}: ${c.reasons[0].value ?? 'missing'}` : `Case ${c.row}`}</b><small>{c.project}, row {num(c.row)}</small></span><em>{num(c.chance * c.miss, 1)}</em></Link></li>)}</ul>
            : <p className="muted empty">Nothing is waiting. Open a project and send new cases to fill the queue.</p>}
        </Card>
        <Card title="Last 14 days"><Days days={d.days} /><p className="legend"><span className="caught">Caught</span><span className="false">False alarm</span></p></Card>
      </div>
      <div className="wide"><div className="section-head"><h2>Projects</h2><Link to="/app/projects" className="more">See all</Link></div><div className="projects">{d.projects.slice(0, 3).map((p) => <ProjectCard key={p.id} p={p} />)}{d.projects.length < 3 && <Link to="/app/new" className="add"><Plus size={26} />New project</Link>}</div></div>
    </>
  )
}

/** A field of dots in which the coral ones show how rare the class is. */
export function Rarity({ base, n = 240 }: { base: number; n?: number }) {
  const k = Math.max(1, Math.round(base * n)), cols = 30
  return <svg viewBox={`0 0 ${cols * 10} ${(n / cols) * 10}`} className="rarity" role="img" aria-label={`${fine(base)} of the cases are rare`}>{Array.from({ length: n }, (_, i) => { const hit = Array.from({ length: k }, (_, j) => (j * 97 + 133) % n).includes(i); return <circle key={i} cx={5 + (i % cols) * 10} cy={5 + Math.floor(i / cols) * 10} r={hit ? 4.2 : 2.7} className={hit ? 'hit' : ''} /> })}</svg>
}
