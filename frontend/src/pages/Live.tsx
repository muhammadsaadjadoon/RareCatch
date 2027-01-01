import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { FileUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ago, api, fine, num, pct, pickOf, type Batch, type Field, type FullProject, type Reason } from '../api'
import { useSession } from '../session'
import { Card, Seg } from '../parts/ui'

const SOURCE = { file: 'File', example: 'Example', form: 'Form', api: 'API' }
/** 95% range for a share of a small count (Wilson). */
function range(k: number, n: number): [number, number] {
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), s = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))
  return [(c - s) / d, (c + s) / d]
}

export function Why({ reasons }: { reasons: Reason[] }) {
  return reasons.length ? <ul className="why">{reasons.map((r) => <li key={r.column}><span>{r.column.replaceAll('_', ' ')}</span><b>{r.value ?? 'missing'}</b><em>{r.lift >= 10 ? num(r.lift) : num(r.lift, 1)} times the odds</em></li>)}</ul> : <p className="muted">No single column stands out. The mix of values makes this case unusual.</p>
}

export default function LiveTab({ p, onChange }: { p: FullProject; onChange: () => void }) {
  const { toast } = useSession(), [list, setList] = useState<Batch[]>([]), [busy, setBusy] = useState(''), [way, setWay] = useState<'file' | 'form' | 'api'>('file'), [over, setOver] = useState(false)
  const load = useCallback(() => { api.batches(p.id).then(setList, () => undefined) }, [p.id])
  useEffect(load, [load])
  const send = async (work: () => Promise<Batch>, what: string) => {
    setBusy(what)
    try { const b = await work(); toast(b.flagged ? `${num(b.flagged)} of ${num(b.rows)} cases are in the queue.` : `${num(b.rows)} cases checked. None needs a look.`); load(); onChange() } catch (e) { toast((e as Error).message, true) }
    setBusy('')
  }
  const file = (f?: File) => f && send(() => api.score(p.id, f), `Scoring ${f.name}`), l = p.live, done = l.caught + l.false, k = pickOf(p.result!), exp = done ? l.promised / done : 0, [a, b] = done ? range(l.caught, done) : [0, 1], same = exp >= a && exp <= b
  return (
    <div className="stack"><div className="columns live-row">
      <Card title="Send new cases" aside={<Seg value={way} options={[['file', 'File'], ['form', 'One case'], ['api', 'API']]} onPick={setWay} name="Way" />}>
        {way === 'file' ? <><label className={`drop low ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); file(e.dataTransfer.files[0]) }}><input type="file" accept=".csv,.tsv,.txt,.xlsx,.xlsm,.parquet,.pq" disabled={!!busy} onChange={(e) => { file(e.target.files?.[0]); e.target.value = '' }} /><FileUp size={30} /><strong>{busy || 'Choose a file or drop it here'}</strong><span>Same columns as the training table. The outcome is not needed.</span></label>
          <div className="row between"><p className="muted">No new cases at hand? Use rows of the test part, in the order in which they arrived.</p><button type="button" className="btn line" disabled={!!busy} onClick={() => send(() => api.example(p.id), 'Scoring examples')}>Send example cases</button></div></>
          : way === 'form' ? <OneCase id={p.id} onDone={() => { load(); onChange() }} /> : <ApiHelp id={p.id} />}</Card>
      <Card title="Is the rule still right?">{done < 5 ? <p className="muted empty">{done ? `${done} ${done === 1 ? 'decision' : 'decisions'} so far.` : 'No decisions yet.'} After five decisions, this compares the promised chances with what you found.</p> : <><div className="expect" role="img" aria-label={`Flags that are right: ${pct(l.caught / done)}, range ${pct(a)} to ${pct(b)}. Expected ${pct(exp)}`}><i style={{ left: pct(a, 1), width: pct(b - a, 1) }} /><b style={{ left: pct(l.caught / done, 1) }} /><em style={{ left: pct(exp, 1) }} /></div>
        <p className="big-text"><b>{num(l.caught)} of {num(done)}</b> checked flags were right ({pct(l.caught / done)}). Their chances promised {pct(exp)}.</p><p className="muted">{same ? `This fits. The promise lies inside the range of your decisions, ${pct(a)} to ${pct(b)}.` : l.caught / done < exp ? 'This is clearly lower than promised. Check if the new cases differ from the old ones, and run the comparison again with newer data.' : 'This is clearly better than promised. The model is too careful with these cases.'}</p></>}
        {l.waiting > 0 && <Link to={`/app/queue?project=${p.id}`} className="btn hot">Review {num(l.waiting)} waiting</Link>}</Card></div>
      <Card title="Deliveries" aside={done > 0 && <a className="more" href={`/api/projects/${p.id}/decisions.csv`} download>Download decisions</a>}>{list.length ? <div className="table-box"><table className="numbers"><thead><tr><th scope="col">What</th><th scope="col">Way</th><th scope="col">Cases</th><th scope="col">Flagged</th><th scope="col">Share</th><th scope="col">When</th></tr></thead><tbody>{list.map((x) => <tr key={x.id}><th scope="row">{x.name}</th><td>{SOURCE[x.source]}</td><td>{num(x.rows)}</td><td>{num(x.flagged)}</td><td>{fine(x.flagged / x.rows)}</td><td>{ago(x.created)}</td></tr>)}</tbody></table></div> : <p className="muted empty">Nothing was sent yet. In the test, {fine(k.tuned.flagged)} of the cases were flagged.</p>}</Card></div>
  )
}

function OneCase({ id, onDone }: { id: string; onDone: () => void }) {
  const { toast } = useSession(), [fields, setFields] = useState<Field[] | null>(null), [v, setV] = useState<Record<string, string>>({}), [out, setOut] = useState<Awaited<ReturnType<typeof api.one>> | null>(null), [all, setAll] = useState(false)
  useEffect(() => { api.form(id).then((f) => { setFields(f); setV(Object.fromEntries(f.map((x) => [x.name, String(x.value)]))) }, (e: Error) => toast(e.message, true)) }, [id, toast])
  const send = async (e: FormEvent) => { e.preventDefault(); try { const r = await api.one(id, Object.fromEntries(fields!.map((f) => [f.name, v[f.name] === '' ? null : f.kind === 'number' ? Number(v[f.name]) : v[f.name]]))); setOut(r); if (r.flagged) onDone() } catch (x) { toast((x as Error).message, true) } }
  if (!fields) return <p className="muted">Loading…</p>
  return (
    <form onSubmit={send} className="one"><div className="fields three">{fields.slice(0, all ? 99 : 6).map((f) => <label key={f.name} className="field"><span>{f.name.replaceAll('_', ' ')}</span>{f.kind === 'number' ? <input type="number" step="any" value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} /> : <><input list={`o-${f.name}`} value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} /><datalist id={`o-${f.name}`}>{f.options.map((o) => <option key={o} value={o} />)}</datalist></>}</label>)}</div>
      <div className="row"><button className="btn hot">Score this case</button>{fields.length > 6 && <button type="button" className="btn line" onClick={() => setAll(!all)}>{all ? 'Fewer fields' : `All ${fields.length} fields`}</button>}</div>
      {out && <div className={`answer ${out.flagged ? 'flag' : ''}`} role="status"><strong>{fine(out.chance)}</strong><div><b>{out.flagged ? 'Flagged. It is in the queue now.' : 'Not flagged.'}</b><p>The line is at {fine(out.threshold)}.</p>{out.flagged && <Why reasons={out.reasons} />}</div></div>}</form>
  )
}

function ApiHelp({ id }: { id: string }) {
  const url = `${location.origin}/api/v1/projects/${id}/score`, code = `import requests\n\nr = requests.post(\n    "${url}",\n    headers={"Authorization": "Bearer YOUR_KEY"},\n    json={"cases": [{"column": "value"}]},\n)\nprint(r.json()["results"])   # [{"chance": 0.012, "flagged": false}]`
  const { toast } = useSession()
  return <div className="stack tight"><p>Other programs can send cases and get the chance back at once. Flagged cases also enter the queue.</p><pre tabIndex={0}>{code}</pre><div className="row"><button type="button" className="btn line" onClick={() => { navigator.clipboard?.writeText(code).then(() => toast('Copied.'), () => toast('Copying is blocked. Select the text instead.', true)) }}>Copy</button><Link to="/app/account" className="btn line">Get a key</Link></div></div>
}
