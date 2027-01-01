import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, FileUp } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, fine, num, rareWord, type Dataset, type Sample } from '../api'
import { useSession } from '../session'
import { Masthead } from '../parts/Shell'
import { Amount, Card } from '../parts/ui'
import { Rarity } from './Overview'

export default function NewProject() {
  const { toast } = useSession(), go = useNavigate(), [query] = useSearchParams(), asked = useRef('')
  const [samples, setSamples] = useState<Sample[]>([]), [d, setD] = useState<Dataset | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState(''), [over, setOver] = useState(false)
  const [name, setName] = useState(''), [target, setTarget] = useState(''), [rare, setRare] = useState(''), [time, setTime] = useState(''), [leave, setLeave] = useState<string[]>([])
  const [miss, setMiss] = useState(100), [check, setCheck] = useState(2), [limit, setLimit] = useState(false), [most, setMost] = useState(20)
  const take = useCallback((x: Dataset, title: string) => { setD(x); setName(title); setTarget(x.suggested.target ?? ''); setRare(x.suggested.rare ?? ''); setTime(x.suggested.time ?? ''); setLeave([]); setError('') }, [])
  const open = useCallback(async (work: () => Promise<Dataset>, what: string, title: string) => {
    setBusy(what); setError('')
    try { take(await work(), title) } catch (e) { setError((e as Error).message) } finally { setBusy('') }
  }, [take])
  const openSample = useCallback((s: Sample) => { setMiss(s.miss); setCheck(s.check); open(() => api.sample(s.id), `Opening ${s.title.toLowerCase()}`, s.title) }, [open])
  useEffect(() => { api.samples().then((all) => { setSamples(all); const w = query.get('sample'); const s = all.find((x) => x.id === w); if (s && asked.current !== s.id) { asked.current = s.id; openSample(s) } }, () => undefined) }, [query, openSample])
  const file = (f?: File) => f && open(() => api.upload(f), `Reading ${f.name}`, f.name.replace(/\.[^.]+$/, '').replaceAll(/[_-]+/g, ' '))
  const col = d?.columns.find((c) => c.name === target), share = col?.values.find((v) => v.value === rare)?.share ?? 0
  const start = async () => {
    setBusy('Checking your choices'); setError('')
    try { const p = await api.create({ dataset_id: d!.id, name: name.trim() || d!.name, target, rare, time: time || null, leave, miss, check, most: limit ? most / 1000 : null }); go(`/app/projects/${p.id}`) }
    catch (e) { setError((e as Error).message); setBusy('') }
  }
  return (
    <>
      <Masthead title="New project" text={d ? 'Tell us what is rare, and what mistakes cost.' : 'Everything starts with a table of past cases whose outcome is known.'} />
      <div className="wide over">
        {error && <p className="alert" role="alert">{error}</p>}
        {!d ? <div className="columns even">
          <Card title="Your own table"><label className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); file(e.dataTransfer.files[0]) }}>
            <input type="file" accept=".csv,.tsv,.txt,.xlsx,.xlsm,.parquet,.pq" disabled={!!busy} onChange={(e) => { file(e.target.files?.[0]); e.target.value = '' }} /><FileUp size={34} /><strong>{busy || 'Choose a file or drop it here'}</strong><span>CSV, Excel or Parquet, up to 100 MB</span></label>
            <ul className="needs"><li>One row per case, and one column with the outcome</li><li>At least 50 rare cases</li><li>Only columns that are known before the outcome</li></ul></Card>
          <Card title="Or an example"><ul className="examples">{samples.map((s) => <li key={s.id}><button type="button" disabled={!!busy} onClick={() => openSample(s)}><Rarity base={s.base} n={90} /><span><strong>{s.about}</strong><small>{num(s.rows)} cases, {fine(s.base)} rare. {s.source}</small></span><ArrowRight size={18} /></button></li>)}</ul></Card>
        </div> : <div className="setup">
          <div className="setup-main">
            <Card title="What is rare?" aside={<button type="button" className="btn line small" onClick={() => setD(null)}>Other table</button>}>
              <div className="fields"><label className="field"><span>Column with the outcome</span><select value={target} onChange={(e) => { const c = d.columns.find((x) => x.name === e.target.value); setTarget(e.target.value); setRare([...(c?.values ?? [])].sort((a, b) => a.share - b.share)[0]?.value ?? '') }}><option value="" disabled>Choose a column</option>{d.columns.filter((c) => c.values.length).map((c) => <option key={c.name}>{c.name}</option>)}</select></label>
                <label className="field"><span>Order of time</span><select value={time} onChange={(e) => setTime(e.target.value)}><option value="">No time column</option>{d.columns.filter((c) => c.name !== target && (c.kind === 'date' || c.name === d.suggested.time)).map((c) => <option key={c.name}>{c.name}</option>)}</select><small>With time, the test uses the newest cases, like in real life.</small></label></div>
              {col && <fieldset className="values"><legend>The value you want to catch</legend>{col.values.map((v) => <label key={v.value} className={v.value === rare ? 'on' : ''}><input type="radio" name="rare" checked={v.value === rare} onChange={() => setRare(v.value)} /><strong>{v.value}</strong><span>{num(v.count)} cases, {fine(v.share)}</span></label>)}</fieldset>}
              {share > 0.2 && <p className="alert">This value is not rare. Choose the smaller one.</p>}</Card>
            <Card title="What do mistakes cost?"><p className="muted">In any currency. Only the relation matters: it decides how many false alarms a catch is worth.</p>
              <div className="fields"><Amount label="One missed case" hint="Damage when nobody notices" value={miss} onChange={setMiss} /><Amount label="One check" hint="Time of the person who looks at a flag" value={check} onChange={setCheck} /></div>
              <label className="tick"><input type="checkbox" checked={limit} onChange={(e) => setLimit(e.target.checked)} />We can only check a limited number</label>{limit && <div className="fields"><Amount label="Checks per 1,000 cases" value={most} onChange={(v) => setMost(Math.min(1000, v))} /></div>}</Card>
            <Card title="Columns to use"><p className="muted">Switch off everything that is only known after the outcome. It would make the results look better than they are.</p>
              <div className="chips">{d.columns.filter((c) => c.name !== target && c.name !== time).map((c) => { const on = !leave.includes(c.name); return <button key={c.name} type="button" aria-pressed={on} onClick={() => setLeave(on ? [...leave, c.name] : leave.filter((x) => x !== c.name))}>{c.name}</button> })}</div>
              <div className="table-box"><table className="preview"><thead><tr>{d.columns.map((c) => <th key={c.name} scope="col">{c.name}</th>)}</tr></thead><tbody>{d.preview.slice(0, 5).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v ?? ''}</td>)}</tr>)}</tbody></table></div></Card>
          </div>
          <aside className="card summary"><Rarity base={share || 0.01} /><label className="field"><span>Project name</span><input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
            <p>{share ? <>One in <b>{num(1 / share)}</b> of {num(d.rows)} cases is <b>{rareWord(target, rare)}</b>.</> : 'Choose the outcome first.'}</p><p>{miss > check ? <>One catch pays for <b>{num(Math.floor(miss / check))}</b> checks. So a case is worth checking when its chance is above about <b>{fine(check / miss)}</b>.</> : 'A miss must cost more than a check.'}</p>
            <button type="button" className="btn hot big" disabled={!!busy || !share || share > 0.2 || miss <= check} onClick={() => { start().catch((e: Error) => toast(e.message, true)) }}>{busy || 'Compare 20 strategies'}{!busy && <ArrowRight size={19} />}</button></aside>
        </div>}
      </div>
    </>
  )
}
