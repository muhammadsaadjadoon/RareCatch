import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Undo2, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { ago, api, fine, num, type Case, type Project, type Status } from '../api'
import { useSession } from '../session'
import { Masthead } from '../parts/Shell'
import { Loading, Seg } from '../parts/ui'
import { Why } from './Live'

export default function Queue() {
  const { toast, refresh } = useSession(), [query, setQuery] = useSearchParams(), project = query.get('project') ?? '', wanted = useRef(Number(query.get('case')))
  const [show, setShow] = useState<'waiting' | 'decided'>('waiting'), [d, setD] = useState<{ total: number; cases: Case[] } | null>(null), [id, setId] = useState(0), [projects, setProjects] = useState<Project[]>([]), [note, setNote] = useState(''), [last, setLast] = useState<Case | null>(null), busy = useRef(false)
  const load = useCallback(async (keep?: number) => {
    try { const r = await api.cases({ status: show, project }); setD(r); setId(r.cases.find((c) => c.id === (keep || wanted.current))?.id ?? r.cases[0]?.id ?? 0); wanted.current = 0 } catch (e) { toast((e as Error).message, true) }
  }, [show, project, toast])
  useEffect(() => { load() }, [load])
  useEffect(() => { api.projects().then(setProjects, () => undefined) }, [])
  const c = d?.cases.find((x) => x.id === id)
  useEffect(() => { setNote(c?.note ?? '') }, [c?.id, c?.note])
  const decide = useCallback(async (x: Case, answer: Status, text?: string) => {
    if (busy.current) return
    busy.current = true
    try {
      const r = await api.decide(x.id, answer, text), i = d!.cases.findIndex((q) => q.id === x.id), next = d!.cases[i + 1] ?? d!.cases[i - 1]
      setLast(answer === 'waiting' ? null : r)
      if (answer !== 'waiting' && r.truth !== null) toast(r.truth === (answer === 'caught') ? 'Right. The table agrees.' : `The table says: ${r.truth ? 'this was a rare case' : 'this was a normal case'}.`, r.truth !== (answer === 'caught'))
      const left = d!.cases.filter((q) => q.id !== x.id)
      if (left.length < 5 && d!.total > d!.cases.length) await load(next?.id); else { setD({ total: d!.total - 1, cases: left }); setId(next?.id ?? 0) }
      refresh()
    } catch (e) { toast((e as Error).message, true) } finally { busy.current = false }
  }, [d, load, refresh, toast])
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!d || !c || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input,textarea,select,[role=slider]')) return
      const i = d.cases.findIndex((x) => x.id === id), k = e.key.toLowerCase()
      if (k === 'j' || k === 'arrowdown') { e.preventDefault(); setId(d.cases[Math.min(d.cases.length - 1, i + 1)].id) } else if (k === 'k' || k === 'arrowup') { e.preventDefault(); setId(d.cases[Math.max(0, i - 1)].id) }
       else if (show === 'waiting' && k === 'c') decide(c, 'caught', note); else if (show === 'waiting' && k === 'f') decide(c, 'false', note)
    }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [d, c, id, decide, note, show])
  useEffect(() => { document.getElementById(`case-${id}`)?.scrollIntoView?.({ block: 'nearest' }) }, [id])
  const rest = c ? Object.entries(c.values).filter(([k]) => !c.reasons.some((r) => r.column === k)) : []
  return (
    <>
      <Masthead title="Review queue" text={show === 'waiting' ? 'The most expensive risks come first: chance times damage.' : 'Your past decisions, newest first.'} side={<><Seg value={show} options={[['waiting', 'Waiting'], ['decided', 'Decided']]} onPick={(v) => { setShow(v); setD(null) }} name="Show" />
        {projects.length > 1 && <select aria-label="Project" value={project} onChange={(e) => { setD(null); setQuery(e.target.value ? { project: e.target.value } : {}) }}><option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</>} />
      <div className="wide over">{!d ? <Loading /> : !d.cases.length ? <div className="card empty-card"><h2>{show === 'waiting' ? 'Nothing is waiting' : 'No decisions yet'}</h2><p className="muted">{show === 'waiting' ? 'Send new cases to a project. Everything above its line lands here.' : 'Cases that you mark as caught or false appear here.'}</p>{show === 'waiting' && <Link to={projects.find((p) => p.status === 'done') ? `/app/projects/${project || projects.find((p) => p.status === 'done')!.id}/live` : '/app/new'} className="btn hot">{projects.length ? 'Send new cases' : 'Create a project'}</Link>}</div>
        : <div className="card queue"><ol className="queue-list" aria-label="Cases">{d.cases.map((x) => <li key={x.id} id={`case-${x.id}`}><button type="button" aria-current={x.id === id} onClick={() => setId(x.id)}><strong>{fine(x.chance)}</strong><span><b>{x.reasons[0] ? String(x.reasons[0].value ?? 'missing') : `Row ${x.row}`}</b><small>{x.reasons[0]?.column.replaceAll('_', ' ') ?? x.project}</small></span>{x.status !== 'waiting' && <em className={x.status}>{x.status === 'caught' ? 'Caught' : 'False'}</em>}</button></li>)}{d.total > d.cases.length && <li className="muted more-row">{num(d.total - d.cases.length)} more</li>}</ol>
          {c && <article className="queue-case"><header><div><p className="muted">{c.project}, row {num(c.row)}, {ago(c.created)}</p><h2><span>{fine(c.chance)}</span> chance</h2></div><p className="worth">Missing it would cost {num(c.miss)}.<br />Expected damage: <b>{num(c.chance * c.miss, 1)}</b>, a check costs {num(c.check, c.check % 1 ? 1 : 0)}.</p></header>
            <h3>Why it was flagged</h3><Why reasons={c.reasons} /><h3>All values</h3><dl className="values-list">{rest.map(([k, v]) => <div key={k}><dt>{k.replaceAll('_', ' ')}</dt><dd>{v ?? 'missing'}</dd></div>)}</dl>
            <footer><label className="field"><span>Note</span><input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></label>{show === 'waiting' ? <div className="row"><button type="button" className="btn good" onClick={() => decide(c, 'caught', note)}><Check size={19} />Caught<kbd>C</kbd></button><button type="button" className="btn line" onClick={() => decide(c, 'false', note)}><X size={19} />False alarm<kbd>F</kbd></button></div> : <div className="row">{c.truth !== null && <p className="muted">The table says: {c.truth ? 'rare case' : 'normal case'}</p>}<button type="button" className="btn line" onClick={() => decide(c, 'waiting')}><Undo2 size={18} />Back to waiting</button></div>}</footer></article>}</div>}
        {last && show === 'waiting' && <p className="undo">Row {num(last.row)} marked as {last.status === 'caught' ? 'caught' : 'false alarm'}.<button type="button" onClick={async () => { await api.decide(last.id, 'waiting'); setLast(null); load(last.id); refresh() }}>Undo</button></p>}</div>
    </>
  )
}
