import { useState } from 'react'
import { fine, honesty, MODELS, num, ORDER, pickOf, TRAININGS, type Result, type Training } from '../api'
import { Reliability } from '../parts/charts'
import { Card, Seg } from '../parts/ui'

export default function Trust({ r }: { r: Result }) {
  const k = pickOf(r), [t, setT] = useState<Training>(k.training === 'none' ? 'over' : k.training), mine = ORDER.map((o) => r.rows.find((x) => x.model === k.model && x.training === o)!), x = mine.find((q) => q.training === t)!
  return (
    <div className="stack"><div className="columns even">
      <Card title="Does 10% mean 10%?" aside={<Seg value={t} options={ORDER.map((o) => [o, TRAININGS[o].name])} onPick={setT} name="Training" />}><Reliability sets={[{ name: 'Raw', bins: x.reliability, tone: 'other' }, ...(t === 'none' ? [] : [{ name: 'Corrected', bins: x.reliability_fixed, tone: 'main' }])]} /><p className="legend"><span className="other">{t === 'none' ? 'What it says' : 'Raw'}</span>{t !== 'none' && <span className="main">Corrected</span>}<span className="luck">Honest</span></p></Card>
      <Card title="Balanced training exaggerates"><p className="big-text">In the test, <b>{fine(r.test_base)}</b> of the cases were rare. This is what each training says on average:</p>
        <div className="table-box"><table className="numbers"><thead><tr><th scope="col">{MODELS[k.model]}</th><th scope="col">Says</th><th scope="col">Times too high</th><th scope="col">Corrected</th></tr></thead><tbody>{mine.map((q) => <tr key={q.id} className={q.id === k.id ? 'on' : ''}><th scope="row">{TRAININGS[q.training].name}</th><td>{fine(q.scores.mean)}</td><td>{num(q.scores.mean / r.test_base, 1)}</td><td>{q.training === 'none' ? '' : fine(q.fixed.mean)}</td></tr>)}</tbody></table></div>
        <p className="muted">A model that sees as many rare as normal cases believes that the world looks like that. The order of the cases stays good, but the numbers are wrong. The correction puts the share of the training rows back (Elkan 2001). After that it is fine-tuned on the tuning cases (Platt 1999). RareCatch applies both, so the chances in your queue are on the real scale.</p><p>{honesty(r, k)}</p></Card></div>
      <Card title="What to watch in production"><ul className="watch"><li><strong>Is a flag still right as often?</strong><p>In the test, {fine(k.tuned.precision)} of all flags were right. The page “New cases” compares the chances of the checked cases with your decisions.</p></li><li><strong>Does the share change?</strong><p>{r.by_time ? `Rare cases were ${fine(r.parts[1].rare / r.parts[1].rows)} of the tuning period and ${fine(r.test_base)} of the test period. ` : ''}When the world changes, the best line moves too.</p></li><li><strong>What is missed?</strong><p>Nobody checks unflagged cases, so misses stay invisible. Look at a few of them by hand from time to time.</p></li></ul></Card></div>
  )
}
