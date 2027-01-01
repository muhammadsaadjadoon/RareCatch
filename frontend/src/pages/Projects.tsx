import { useCallback, useEffect, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ago, api, fine, MODELS, num, pct, rareWord, TRAININGS, type ModelId, type Project, type Training } from '../api'
import { Masthead } from '../parts/Shell'
import { Loading } from '../parts/ui'

export function ProjectCard({ p }: { p: Project }) {
  const s = p.summary, [m, t] = (s?.pick.split('-') ?? []) as [ModelId, Training]
  return (
    <Link to={`/app/projects/${p.id}`} className={`card project ${p.status}`}>
      <header><h3>{p.name}</h3>{p.live.waiting > 0 && <b className="badge">{num(p.live.waiting)} waiting</b>}</header>
      {p.status === 'done' && s ? <>
        <p className="muted">{TRAININGS[t].name}, {MODELS[m].toLowerCase()}, flag from {fine(p.policy!.threshold)}</p>
        <dl><div><dt>Rare</dt><dd>{fine(s.base)}</dd></div><div><dt>Caught</dt><dd>{pct(s.recall)}</dd></div><div><dt>Saved</dt><dd>{pct(s.saved)}</dd></div></dl>
        <div className="gain" role="img" aria-label={`Cost saved: ${pct(s.before)} before, ${pct(s.saved)} now`}><i style={{ width: pct(Math.max(0, s.saved), 1) }} /><em style={{ left: pct(Math.max(0, s.before), 1) }} /></div>
        <footer>{rareWord(s.target, s.rare)}<span>{ago(p.created)}</span></footer></>
        : p.status === 'running' ? <><p className="muted">{p.step}</p><progress max={100} value={p.progress} aria-label="Progress" /></> : <p className="bad-text">{p.step}</p>}
    </Link>
  )
}

export default function Projects() {
  const [list, setList] = useState<Project[] | null>(null), [q, setQ] = useState(''), [error, setError] = useState('')
  const load = useCallback(() => { api.projects().then(setList, (e: Error) => setError(e.message)) }, [])
  useEffect(load, [load])
  const running = list?.some((p) => p.status === 'running')
  useEffect(() => { if (!running) return; const t = setInterval(load, 1500); return () => clearInterval(t) }, [running, load])
  const found = list?.filter((p) => `${p.name} ${p.file}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <><Masthead title="Projects" text="Each project is one rare event, its best strategy, and the rule in use." side={<Link to="/app/new" className="btn hot big"><Plus size={19} />New project</Link>} />
      <div className="wide over">{error && <p className="alert" role="alert">{error}</p>}{!found ? <Loading /> : <>
        {list!.length > 3 && <label className="search"><Search size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a project" aria-label="Find a project" /></label>}
        {found.length ? <div className="projects">{found.map((p) => <ProjectCard key={p.id} p={p} />)}</div> : <div className="card empty-card"><h2>{q ? 'No project has this name' : 'No projects yet'}</h2><p className="muted">{q ? 'Try another word.' : 'Bring a table with a rare yes, or start with one of the examples.'}</p>{!q && <Link to="/app/new" className="btn hot">Create the first project</Link>}</div>}</>}</div></>
  )
}
