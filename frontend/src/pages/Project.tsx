import { useCallback, useEffect, useRef, useState } from 'react'
import { MoreHorizontal, Printer } from 'lucide-react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { api, fine, num, rareWord, type FullProject } from '../api'
import { useSession } from '../session'
import { Masthead } from '../parts/Shell'
import { Dialog, Loading } from '../parts/ui'
import Recommendation from './Recommendation'
import Strategies from './Strategies'
import Rule from './Rule'
import Trust from './Trust'
import LiveTab from './Live'

const TABS = [['', 'Recommendation'], ['strategies', 'Strategies'], ['rule', 'Threshold'], ['trust', 'Trust'], ['live', 'New cases']] as const

export default function ProjectPage() {
  const { id = '', tab = '' } = useParams(), { toast, refresh } = useSession(), go = useNavigate()
  const [p, setP] = useState<FullProject | null>(null), [error, setError] = useState(''), [menu, setMenu] = useState(false), [ask, setAsk] = useState<'' | 'rename' | 'delete'>(''), [name, setName] = useState(''), box = useRef<HTMLDivElement>(null)
  const load = useCallback(() => api.project(id).then((x) => { setP(x); document.title = `${x.name} | RareCatch` }, (e: Error) => setError(e.message)), [id])
  useEffect(() => { load() }, [load])
  const running = p?.status === 'running'
  useEffect(() => { if (!running) return; const t = setInterval(load, 900); return () => clearInterval(t) }, [running, load])
  useEffect(() => { if (!menu) return; const f = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setMenu(false) }; window.addEventListener('pointerdown', f); return () => window.removeEventListener('pointerdown', f) }, [menu])
  if (error) return <div className="wide"><p className="alert" role="alert">{error}</p><Link to="/app/projects" className="btn line">All projects</Link></div>
  if (!p) return <Loading />
  const run = async (work: () => Promise<unknown>, after?: () => void) => { try { await work(); after?.() } catch (e) { toast((e as Error).message, true) } }
  const again = () => run(() => api.rerun(id), () => { setMenu(false); load() })
  const r = p.result
  return (
    <>
      <Masthead title={p.name} text={r ? `${num(r.parts.reduce((a, b) => a + b.rows, 0))} cases. One in ${num(1 / r.base)} is rare: ${rareWord(r.target, r.rare)}. Flag from ${fine(p.policy!.threshold)}.` : p.file} side={<>
        {r && <Link to={`/app/projects/${id}/memo`} className="btn quiet"><Printer size={17} />Decision memo</Link>}
        <div ref={box} className="account"><button type="button" className="icon" aria-label="Project menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreHorizontal size={22} /></button>{menu && <div className="menu">
          <button type="button" onClick={() => { setName(p.name); setAsk('rename'); setMenu(false) }}>Rename</button>{r && <a href={`/api/projects/${id}/train.py`} download>Download Python script</a>}<a href={`/api/projects/${id}/data.csv`} download>Download the table</a>
          {!running && <button type="button" onClick={again}>Run again</button>}<button type="button" className="bad-text" onClick={() => { setAsk('delete'); setMenu(false) }}>Delete</button></div>}</div></>}>
        {r && <nav className="tabs" aria-label="Project">{TABS.map(([k, s]) => <NavLink key={k} to={`/app/projects/${id}${k ? `/${k}` : ''}`} end>{s}{k === 'live' && p.live.waiting > 0 && <b>{num(p.live.waiting)}</b>}</NavLink>)}</nav>}
      </Masthead>
      <div className="wide over">
        {running ? <Running p={p} /> : p.status === 'failed' ? <div className="card empty-card"><h2>The comparison stopped</h2><p className="muted">{p.step}</p><button type="button" className="btn hot" onClick={again}>Run again</button></div>
          : r && (tab === 'strategies' ? <Strategies r={r} /> : tab === 'rule' ? <Rule p={p} onSaved={load} /> : tab === 'trust' ? <Trust r={r} /> : tab === 'live' ? <LiveTab p={p} onChange={() => { load(); refresh() }} /> : <Recommendation p={p} />)}
      </div>
      {ask === 'rename' && <Dialog title="Rename project" onClose={() => setAsk('')}><form onSubmit={(e) => { e.preventDefault(); run(() => api.rename(id, name), () => { setAsk(''); load() }) }}><label className="field"><span>Name</span><input value={name} maxLength={120} required onChange={(e) => setName(e.target.value)} /></label><button className="btn hot">Save</button></form></Dialog>}
      {ask === 'delete' && <Dialog title="Delete this project?" onClose={() => setAsk('')}><p>The comparison, the model, {num(p.live.flagged)} flagged cases and your decisions will be gone. This cannot be undone.</p><div className="row"><button type="button" className="btn danger" onClick={() => run(() => api.deleteProject(id), () => { refresh(); go('/app/projects'); toast('Project deleted.') })}>Delete</button><button type="button" className="btn line" onClick={() => setAsk('')}>Keep it</button></div></Dialog>}
    </>
  )
}

/** While the strategies are trained: twenty dots fill up, one pair per training. */
function Running({ p }: { p: FullProject }) {
  const done = Math.max(0, Math.round(((p.progress - 5) / 87) * 20))
  return (
    <div className="card running"><svg viewBox="0 0 420 110" aria-hidden>{Array.from({ length: 20 }, (_, i) => <circle key={i} cx={30 + (i % 10) * 40} cy={30 + Math.floor(i / 10) * 50} r={13} className={i < done ? 'full' : i === done ? 'now' : ''} />)}</svg>
      <h2>Training and testing twenty strategies</h2><p className="muted" role="status">{p.step}</p><progress max={100} value={p.progress} aria-label="Progress" /><p className="muted">A large table takes about a minute. You can leave this page.</p></div>
  )
}
