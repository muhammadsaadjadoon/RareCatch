import { useState } from 'react'
import { fine, label, MODELS, num, ORDER, pct, pickOf, TRAININGS, type Counts, type ModelId, type Result } from '../api'
import { PrCurve } from '../parts/charts'
import { Card, Seg } from '../parts/ui'

type Measure = 'saved' | 'recall' | 'precision' | 'f2' | 'mcc' | 'accuracy'
const MEASURES: [Measure, string, string][] = [
  ['saved', 'Cost saved', 'How much of the damage is avoided, after paying for the checks. This decides.'], ['recall', 'Caught', 'Share of the rare cases that are flagged. Easy to raise: flag everybody.'], ['precision', 'Right when flagged', 'Share of the flags that are rare cases. Easy to raise: flag almost nobody.'],
  ['f2', 'F2', 'A mix of both that counts catching more. It knows nothing about your costs.'], ['mcc', 'MCC', 'Agreement between flags and truth. 0 is luck, 1 is perfect.'], ['accuracy', 'Accuracy', 'Share of all cases that are right. Look how little it says: doing nothing scores almost the same.'],
]
const COLS = [['linear', 'half'], ['linear', 'tuned'], ['trees', 'half'], ['trees', 'tuned']] as const

export default function Strategies({ r }: { r: Result }) {
  const k = pickOf(r), [m, setM] = useState<Measure>('saved'), [cell, setCell] = useState<{ id: string; mark: 'half' | 'tuned' }>({ id: k.training === 'none' ? `${k.model}-smote` : `${k.model}-none`, mark: 'half' })
  const show = (c: Counts) => (m === 'mcc' || m === 'f2' ? num(c[m], 2) : pct(c[m], m === 'accuracy' ? 1 : 0)), all = r.rows.flatMap((x) => [x.half[m], x.tuned[m]]), lo = Math.min(...all, m === 'accuracy' ? 0 : 0), hi = Math.max(...all)
  const sel = r.rows.find((x) => x.id === cell.id)!, c = sel[cell.mark], g = sel.against[cell.mark], same = sel.id === k.id && cell.mark === 'tuned'
  return (
    <div className="stack">
      <div className="columns matrix-row"><Card title="All twenty strategies" aside={<Seg value={m} options={MEASURES.map(([v, s]) => [v, s])} onPick={setM} name="Measure" />}>
        <p className="muted">{MEASURES.find((x) => x[0] === m)![2]}</p>
        <div className="table-box"><table className="matrix"><thead><tr><td rowSpan={2} /><th colSpan={2} scope="colgroup">{MODELS.linear}</th><th colSpan={2} scope="colgroup">{MODELS.trees}</th></tr><tr>{COLS.map(([a, b]) => <th key={a + b} scope="col">{b === 'half' ? '50%' : 'Tuned'}</th>)}</tr></thead>
          <tbody>{ORDER.map((t) => <tr key={t}><th scope="row">{TRAININGS[t].name}</th>{COLS.map(([a, b]) => { const row = r.rows.find((x) => x.id === `${a as ModelId}-${t}`)!, v = row[b]; return <td key={a + b}><button type="button" aria-pressed={cell.id === row.id && cell.mark === b} className={row.id === k.id && b === 'tuned' ? 'pick' : ''} style={{ '--v': Math.max(0, (v[m] - lo) / (hi - lo || 1)) } as React.CSSProperties} onClick={() => setCell({ id: row.id, mark: b })} aria-label={`${label(row)}, threshold ${b === 'half' ? '50%' : 'tuned'}: ${show(v)}`}>{show(v)}</button></td> })}</tr>)}</tbody></table></div>
        <p className="legend"><span className="pick">Recommended</span><span>Choose a field to compare it</span></p></Card>
        <Card title={label(sel)}><p className="muted">{TRAININGS[sel.training].what} {cell.mark === 'half' ? 'Flags from 50%.' : `Flags from ${pct(c.threshold, 1)}, tuned on separate cases.`}</p>
          <table className="confusion"><thead><tr><td /><th scope="col">Flagged</th><th scope="col">Left alone</th></tr></thead><tbody><tr><th scope="row">Rare</th><td className="good">{num(c.tp)}<small>caught</small></td><td className="bad">{num(c.fn)}<small>missed</small></td></tr><tr><th scope="row">Normal</th><td className="warn">{num(c.fp)}<small>false alarms</small></td><td>{num(c.tn)}<small>fine</small></td></tr></tbody></table>
          <p className="big-text">{same ? 'This is the recommended strategy.' : <>{g.gain >= 0 ? 'The recommended strategy is cheaper by' : 'The recommended strategy costs more by'} <b>{num(Math.abs(g.gain), 1)}</b> per 1,000 cases. {g.low > 0 || g.high < 0 ? 'The difference is real.' : 'The difference could be luck.'}</>}</p>{!same && <p className="muted">95% range: {num(g.low, 1)} to {num(g.high, 1)}, from 2,000 redraws of the test cases.</p>}</Card></div>
      <div className="columns even"><Card title="Catching against being right"><PrCurve r={r} height={520} rows={[...(same ? [] : [{ row: sel, mark: cell.mark, tone: 'other' }]), { row: k, mark: 'tuned' as const, tone: 'main' }]} /><p className="legend"><span className="main">{label(k)}</span>{!same && <span className="other">{label(sel)}</span>}<span className="luck">By luck, {fine(r.test_base)}</span></p></Card>
        <Card title="Quality of the ranking"><div className="table-box"><table className="numbers"><thead><tr><th scope="col">Strategy</th><th scope="col">PR-AUC</th><th scope="col">ROC-AUC</th><th scope="col">Brier</th><th scope="col">Rows</th></tr></thead><tbody>{[...r.rows].sort((a, b) => b.scores.pr_auc - a.scores.pr_auc).map((x) => <tr key={x.id} className={x.id === k.id ? 'on' : ''}><th scope="row">{label(x)}</th><td>{num(x.scores.pr_auc, 3)}</td><td>{num(x.scores.roc_auc, 3)}</td><td>{num(x.scores.brier, 4)}</td><td>{num(x.rows)}</td></tr>)}</tbody></table></div>
          <p className="muted">PR-AUC by luck would be {num(r.test_base, 3)}. ROC-AUC looks high for all, because the many easy normal cases carry it. Strategies with chance in them ran {Math.max(...r.rows.map((x) => x.repeats))} times; the table shows the mean.</p></Card></div>
    </div>
  )
}
