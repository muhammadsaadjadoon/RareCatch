import { Link } from 'react-router-dom'
import { fine, honesty, MODELS, num, pct, pickOf, TRAININGS, type FullProject, type Result, type Row } from '../api'
import { Bars } from '../parts/charts'
import { Card, Hundred } from '../parts/ui'

/** What balancing and tuning did, for the model of the recommended strategy. */
export function effects(r: Result) {
  const p = pickOf(r), mine = r.rows.filter((x) => x.model === p.model), plain = mine.find((x) => x.training === 'none')!, rest = mine.filter((x) => x.training !== 'none')
  const top = (k: 'half' | 'tuned') => rest.reduce((a, b) => (b[k].saved > a[k].saved ? b : a))
  return { plain, balanced: top('half'), both: top('tuned') }
}

export const verdict = (p: Row) => p.training === 'none' ? 'Leave the data as it is, and move the threshold' : `Train with ${TRAININGS[p.training].name.toLowerCase().replace('smote', 'SMOTE')}, and tune the threshold`

export default function Recommendation({ p }: { p: FullProject }) {
  const r = p.result!, k = pickOf(r), e = effects(r), equal = r.rows.filter((x) => x.equal && x.id !== k.id), lead = r.rows.find((x) => x.id === r.leader)!
  return (
    <div className="stack">
      <section className="card advice"><div><p className="muted">Recommended for production</p><h2>{verdict(k)}</h2><p className="big-text">{MODELS[k.model]}. Flag every case with a chance of {fine(r.threshold)} or more.</p>
        <dl className="facts"><div className="key"><dt>Caught</dt><dd>{pct(k.tuned.recall)}</dd></div><div><dt>Flags that are right</dt><dd>{pct(k.tuned.precision)}</dd></div><div><dt>Cases to check</dt><dd>{fine(k.tuned.flagged)}</dd></div><div><dt>Cost saved</dt><dd>{pct(k.tuned.saved)}</dd></div></dl>
        <p className="muted">Measured on {num(r.parts[2].rows)} {r.by_time ? 'newest' : 'random'} cases that were used for nothing else. Saved compared with checking nobody, at {num(r.costs.miss, r.costs.miss % 1 ? 2 : 0)} per miss and {num(r.costs.check, r.costs.check % 1 ? 2 : 0)} per check.</p>
        <div className="row"><Link to="rule" className="btn hot">Adjust the threshold</Link><Link to="live" className="btn line">Send new cases</Link></div></div>
        <div className="compare"><figure><Hundred share={k.tuned.recall} label="Recommended" /><figcaption><b>{num(Math.round(k.tuned.recall * 100))} of 100 caught</b> with this strategy</figcaption></figure><figure><Hundred share={e.plain.half.recall} label="Usual threshold" /><figcaption><b>{num(Math.round(e.plain.half.recall * 100))} of 100 caught</b> by the same model at the usual 50%</figcaption></figure></div></section>
      <div className="columns even">
        <Card title="What made the difference"><Bars rows={[
          { name: 'Nothing', note: 'As it is, threshold 50%', value: e.plain.half.saved, text: pct(e.plain.half.saved) }, { name: 'Only balancing', note: `${TRAININGS[e.balanced.training].name}, threshold 50%`, value: e.balanced.half.saved, text: pct(e.balanced.half.saved) },
          { name: 'Only the threshold', note: 'As it is, tuned', value: e.plain.tuned.saved, text: pct(e.plain.tuned.saved), tone: k.training === 'none' ? 'hot' : '' }, { name: 'Both', note: `${TRAININGS[(k.training === 'none' ? e.both : k).training].name}, tuned`, value: (k.training === 'none' ? e.both : k).tuned.saved, text: pct((k.training === 'none' ? e.both : k).tuned.saved), tone: k.training === 'none' ? '' : 'hot' }]} />
          <p className="muted">Share of the cost that is saved, {MODELS[k.model].toLowerCase()}.</p></Card>
        <Card title="What points to a rare case"><Bars rows={r.drivers.filter((d) => d.drop > 0.005).slice(0, 6).map((d) => ({ name: d.name.replaceAll('_', ' '), value: d.drop, text: pct(d.drop) }))} /><p className="muted">How much worse the ranking becomes when this column is shuffled.</p></Card>
      </div>
      <div className="columns even">
        <Card title="Why this one"><ul className="reasons"><li>{k.id === lead.id ? 'It had the lowest cost on the tuning cases.' : `${MODELS[lead.model]} with ${TRAININGS[lead.training].name.toLowerCase().replace('smote', 'SMOTE')} was slightly cheaper on the tuning cases, but the difference could be luck. The simpler one wins.`}</li>
          {equal.length > 0 && <li>{num(equal.length)} other {equal.length === 1 ? 'strategy was' : 'strategies were'} about as good on the tuning cases. This one {k.training === 'none' ? 'changes the least' : 'is the simplest of them'}.</li>}
          <li>{k.training !== 'none' && `Its raw chances are far too high (${fine(k.scores.mean)} on average). RareCatch corrects them before they reach you. `}{honesty(r, k)}</li><li>It learned from {num(k.rows)} rows in {k.seconds < 1 ? 'less than a second' : `${num(k.seconds)} seconds`}.</li></ul><Link to="strategies" className="more">Compare all strategies</Link></Card>
        <Card title="How it was tested"><ol className="parts">{r.parts.map((x, i) => <li key={x.name}><strong>{x.name}</strong><span>{num(x.rows)} cases, {num(x.rare)} rare</span><small>{x.from ? `${x.from} to ${x.to}` : 'chosen at random'}</small><em>{['The models train here', 'The thresholds are set here', 'The results come from here'][i]}</em></li>)}</ol>{r.notes.length > 0 && <ul className="notes">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}</Card>
      </div>
    </div>
  )
}
