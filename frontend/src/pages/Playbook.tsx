import { useEffect, useState } from 'react'
import { api, fine, MODELS, num, ORDER, pct, pickOf, TRAININGS, type Showcase, type Training } from '../api'
import { Masthead } from '../parts/Shell'
import { Card, Loading } from '../parts/ui'

const NOTES: Record<Training, { good: string; bad: string }> = {
  none: { good: 'Chances stay honest, nothing is lost or made up, and it is the fastest to explain.', bad: 'At the usual 50% it catches almost nothing. It needs a tuned threshold.' },
  weights: { good: 'Uses all rows without copies. It can help trees when rare cases are extremely few.', bad: 'Chances become far too high and must be corrected.' },
  under: { good: 'Very fast on huge tables.', bad: 'Throws away most of what is known about normal cases, so false alarms rise.' },
  over: { good: 'Keeps all normal rows. Behaves almost like class weights.', bad: 'Training takes longer, and trees can learn the copies by heart.' },
  smote: { good: 'Can help when rare cases form clear groups of numbers.', bad: 'Invents cases that may not exist. With text columns or noisy classes it often hurts.' },
}
const RULES: [string, string][] = [
  ['Never look at accuracy', 'With one rare case in a hundred, “always no” is 99% right. Use cost, or the share caught together with the share of right flags.'], ['Tune the threshold first', 'It is free, keeps the chances honest, and often does more than any change of the data.'],
  ['Balance only the training rows', 'Resampling before the split puts copies of the same case into training and test. The result looks great and is worthless.'], ['Choose on one part, report on another', 'The threshold is set on tuning cases. The numbers you show come from cases that nobody touched.'],
  ['Ask what a mistake costs', 'Check when the chance is higher than the cost of a check divided by the cost of a miss. Nothing else is needed when the chances are honest.'], ['Keep counting after launch', 'The share of right flags is the first number that falls when the world changes.'],
]

export default function Playbook() {
  const [s, setS] = useState<Showcase | null>(null)
  useEffect(() => { api.showcase().then(setS, () => undefined) }, [])
  const sets = s ? (['complaints', 'cards', 'parts'] as const).map((k) => ({ k, ...s[k], p: pickOf(s[k].result) })) : []
  return (
    <><Masthead title="Playbook" text="What each strategy does, when it helps, and what it did on three problems." />
      <div className="wide over stack">{!s ? <Loading /> : <>
        <Card title="Five ways to train"><div className="ways">{ORDER.map((t) => <article key={t}><h3>{TRAININGS[t].name}</h3><Mix t={t} /><p>{TRAININGS[t].what}</p><p><b>For it:</b> {NOTES[t].good}</p><p><b>Against it:</b> {NOTES[t].bad}</p></article>)}</div></Card>
        <Card title="What they saved"><div className="table-box"><table className="numbers"><thead><tr><th rowSpan={2} scope="col">Training</th>{sets.map((x) => <th key={x.k} colSpan={2} scope="colgroup">{x.title}<small>{fine(x.result.base)} rare, {MODELS[x.p.model].toLowerCase()}</small></th>)}</tr><tr>{sets.flatMap((x) => [<th key={`${x.k}a`} scope="col">50%</th>, <th key={`${x.k}b`} scope="col">Tuned</th>])}</tr></thead>
          <tbody>{ORDER.map((t) => <tr key={t}><th scope="row">{TRAININGS[t].name}</th>{sets.flatMap((x) => { const q = x.result.rows.find((y) => y.id === `${x.p.model}-${t}`)!; return [<td key={`${x.k}a`}>{pct(q.half.saved)}</td>, <td key={`${x.k}b`} className={q.id === x.p.id ? 'picked' : ''}>{pct(q.tuned.saved)}</td>] })}</tr>)}</tbody></table></div><p className="muted">Share of the cost that is saved on {sets.map((x) => num(x.result.parts[2].rows)).join(', ')} test cases. The recommended strategy is marked.</p></Card>
        <Card title="Six rules"><ol className="rules">{RULES.map(([a, b]) => <li key={a}><h3>{a}</h3><p>{b}</p></li>)}</ol></Card></>}</div></>
  )
}

/** What the model sees: normal rows in lilac, rare ones in coral. */
function Mix({ t }: { t: Training }) {
  const n = 48, rare = t === 'none' || t === 'weights' ? 2 : t === 'under' ? 2 : 24, total = t === 'under' ? 4 : n
  return <svg viewBox="0 0 160 64" className="mix" aria-hidden>{Array.from({ length: n }, (_, i) => { const hit = t === 'over' || t === 'smote' ? i % 2 === 1 : t === 'under' ? i === 17 || i === 30 : i === 17 || i === 30, gone = t === 'under' && !hit && i !== 16 && i !== 31; return <circle key={i} cx={10 + (i % 12) * 12.7} cy={9 + Math.floor(i / 12) * 15.3} r={hit ? (t === 'weights' ? 7 : 4.6) : 3.4} className={gone ? 'gone' : hit ? (t === 'smote' && i % 4 === 3 ? 'made' : 'hit') : ''} /> })}<title>{rare} of {total}</title></svg>
}
