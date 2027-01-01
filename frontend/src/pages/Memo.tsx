import { useEffect, useState } from 'react'
import { ArrowLeft, Printer } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api, day, fine, honesty, label, MODELS, num, outcome, pct, pickOf, rareWord, stepAt, TRAININGS, type FullProject } from '../api'
import { Bars } from '../parts/charts'
import Mirror from '../parts/Mirror'
import { Loading, Logo } from '../parts/ui'
import { effects, verdict } from './Recommendation'

export default function Memo() {
  const { id = '' } = useParams(), [p, setP] = useState<FullProject | null>(null), [error, setError] = useState('')
  useEffect(() => { api.project(id).then((x) => { setP(x); document.title = `${x.name}, decision memo` }, (e: Error) => setError(e.message)) }, [id])
  if (error || (p && !p.result)) return <p className="alert">{error || 'The comparison is not finished.'} <Link to={`/app/projects/${id}`}>Back</Link></p>
  if (!p) return <Loading />
  const r = p.result!, k = pickOf(r), word = rareWord(r.target, r.rare), e = effects(r), at = stepAt(r, p.policy!.threshold), o = outcome(r, at, p.policy!), smote = r.rows.find((x) => x.id === `${k.model}-smote`)!, pos = r.parts[2]
  const others = r.rows.filter((x) => x.id !== k.id).sort((a, b) => a.tuned.cost - b.tuned.cost)
  return (
    <div className="memo"><div className="memo-bar"><Link to={`/app/projects/${id}`} className="btn line"><ArrowLeft size={18} />Back</Link><button type="button" className="btn hot" onClick={() => window.print()}><Printer size={18} />Print or save as PDF</button></div>
      <article><header><Logo size={26} /><span>{day(new Date().toISOString())}</span></header><h1>{p.name}: how to catch the rare cases</h1><p className="lead">{verdict(k)}. Use {MODELS[k.model].toLowerCase()} and check every case with a chance of {fine(o.threshold)} or more.</p>
        <dl className="facts"><div className="key"><dt>Caught</dt><dd>{pct(o.recall)}</dd></div><div><dt>Flags that are right</dt><dd>{pct(o.precision)}</dd></div><div><dt>Checks per 1,000</dt><dd>{num(o.flagged * 1000, o.flagged < 0.01 ? 1 : 0)}</dd></div><div><dt>Cost saved</dt><dd>{pct(o.saved)}</dd></div></dl>
        <section><h2>The problem</h2><p>{num(r.parts.reduce((a, b) => a + b.rows, 0))} past cases, {fine(r.base)} of them rare: {word}. A miss costs {num(p.policy!.miss)}, a check costs {num(p.policy!.check)}. A model that always says no is {pct(1 - r.test_base, 1)} accurate and prevents nothing, so accuracy is not used here.</p></section>
        <section><h2>The line</h2><Mirror r={r} at={at} costs={p.policy!} rare="rare cases" height={300} /></section>
        <section><h2>Why this strategy</h2><Bars rows={[{ name: 'Nothing', note: 'As it is, threshold 50%', value: e.plain.half.saved, text: pct(e.plain.half.saved) }, { name: 'Only balancing', note: `${TRAININGS[e.balanced.training].name}, threshold 50%`, value: e.balanced.half.saved, text: pct(e.balanced.half.saved) }, { name: 'Only the threshold', note: 'As it is, tuned', value: e.plain.tuned.saved, text: pct(e.plain.tuned.saved) }, { name: 'Recommended', note: `${TRAININGS[k.training].name}, tuned`, value: k.tuned.saved, text: pct(k.tuned.saved), tone: 'hot' }]} />
          <ul><li>At the usual threshold, the plain model catches {pct(e.plain.half.recall)}. Tuned, it catches {pct(e.plain.tuned.recall)}.</li>{k.training !== 'smote' && <li>SMOTE trains on {num(smote.rows)} rows, {num(smote.rows - r.parts[0].rows)} of them invented, and saves {pct(smote.tuned.saved)}.</li>}<li>{k.training !== 'none' && `The raw chances are too high and are corrected from ${fine(k.scores.mean)} to ${fine(k.fixed.mean)} on average. `}{honesty(r, k)}</li></ul></section>
        <section><h2>The alternatives</h2><div className="table-box"><table className="numbers"><thead><tr><th scope="col">Strategy, tuned</th><th scope="col">Caught</th><th scope="col">Right</th><th scope="col">Saved</th><th scope="col">Costs more per 1,000</th></tr></thead><tbody><tr className="on"><th scope="row">{label(k)}</th><td>{pct(k.tuned.recall)}</td><td>{pct(k.tuned.precision)}</td><td>{pct(k.tuned.saved)}</td><td /></tr>{others.map((x) => <tr key={x.id}><th scope="row">{label(x)}</th><td>{pct(x.tuned.recall)}</td><td>{pct(x.tuned.precision)}</td><td>{pct(x.tuned.saved)}</td><td>{num(x.against.tuned.gain, 1)} ({num(x.against.tuned.low, 1)} to {num(x.against.tuned.high, 1)})</td></tr>)}</tbody></table></div><p className="muted">The table uses the costs of the comparison: {num(r.costs.miss)} per miss and {num(r.costs.check)} per check. In brackets: 95% range. When it includes zero, the difference could be luck.</p></section>
        <section><h2>How far to trust this</h2><ul><li>Results come from {num(pos.rows)} {r.by_time ? `newest cases (${pos.from} to ${pos.to})` : 'random cases'} with {num(pos.rare)} rare ones. They played no part in training or tuning.</li><li>{num(Math.round(o.fn))} rare cases would still be missed.</li>{r.notes.map((n) => <li key={n}>{n}</li>)}<li>Review the line when the share of right flags leaves the promised {pct(o.precision)}, and at least twice a year.</li></ul></section></article></div>
  )
}
