import { useState } from 'react'
import { fine, label, num, pct, type Bin, type Costs, type Curve, type Result, type Row } from '../api'
import { useWidth } from './ui'

/** Precision against recall on the test rows, for a few strategies. */
export function PrCurve({ rows, r, height = 300 }: { rows: { row: Row; mark: 'half' | 'tuned'; tone: string }[]; r: Result; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(520)
  const L = 46, R = 14, T = 12, B = 40, total = r.parts[2].rare, x = (v: number) => L + v * (w - L - R), y = (v: number) => T + (1 - v) * (height - T - B)
  const path = (c: Curve) => c.ts.map((tp, i) => ({ q: tp / total, p: tp / Math.max(1, tp + c.fs[i]), n: tp + c.fs[i] })).filter((d) => d.n >= 5).map((d, i) => `${i ? 'L' : 'M'}${x(d.q).toFixed(1)} ${y(d.p).toFixed(1)}`).join('')
  return (
    <div ref={ref} className="plot">
      <svg width={w} height={height} role="img" aria-label={rows.map(({ row, mark }) => `${label(row)}: catches ${pct(row[mark].recall)}, right when flagged ${pct(row[mark].precision)}`).join('. ')}>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 9} y={y(v) + 4} textAnchor="end">{pct(v)}</text><text x={x(v)} y={height - B + 18} textAnchor="middle">{pct(v)}</text></g>)}
        <text x={(L + w - R) / 2} y={height - 3} textAnchor="middle">Share of rare cases caught</text>
        <line x1={L} x2={w - R} y1={y(r.test_base)} y2={y(r.test_base)} className="luck" />
        {rows.map(({ row, tone }) => <path key={row.id} d={path(row.curve)} className={`curve ${tone}`} />)}
        {rows.map(({ row, mark, tone }) => <circle key={row.id} cx={x(row[mark].recall)} cy={y(row[mark].precision)} r={7} className={`point ${tone}`} />)}
      </svg>
    </div>
  )
}

/** Said chance against what really happened. On the diagonal, the chances can be taken at their word. */
export function Reliability({ sets, height = 320 }: { sets: { bins: Bin[]; tone: string; name: string }[]; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(480)
  const L = 50, R = 14, T = 12, B = 42, lo = 0.0005, lg = (v: number) => Math.log10(Math.max(v, lo)), x = (v: number) => L + ((lg(v) - lg(lo)) / -lg(lo)) * (w - L - R), y = (v: number) => height - B - ((lg(v) - lg(lo)) / -lg(lo)) * (height - T - B)
  return (
    <div ref={ref} className="plot">
      <svg width={w} height={height} role="img" aria-label={sets.map((s) => `${s.name}: ${s.bins.map((b) => `said ${fine(b.said)}, really ${fine(b.real)}`).join('; ')}`).join('. ')}>
        {[0.001, 0.01, 0.1, 1].map((v) => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 9} y={y(v) + 4} textAnchor="end">{v < 0.01 ? '0.1%' : pct(v)}</text><text x={x(v)} y={height - B + 18} textAnchor={v === 1 ? 'end' : 'middle'}>{v < 0.01 ? '0.1%' : pct(v)}</text></g>)}
        <text x={(L + w - R) / 2} y={height - 3} textAnchor="middle">What the model says</text><line x1={x(lo)} y1={y(lo)} x2={x(1)} y2={y(1)} className="luck" />
        {sets.map((s) => <g key={s.name}><path d={s.bins.map((b, i) => `${i ? 'L' : 'M'}${x(b.said)} ${y(b.real)}`).join('')} className={`curve ${s.tone}`} />{s.bins.map((b, i) => <circle key={i} cx={x(b.said)} cy={y(b.real)} r={4.5} className={`point ${s.tone}`}><title>Said {fine(b.said)}, really {fine(b.real)}, {num(b.n)} cases</title></circle>)}</g>)}
      </svg>
    </div>
  )
}

/** Cost on the tuning and the test rows for every threshold. */
export function CostCurve({ r, costs, at, height = 190 }: { r: Result; costs: Costs; at: number; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(560)
  const L = 50, R = 12, T = 10, B = 36, one = (tp: number[], fp: number[], rare: number) => tp.map((v, i) => 1 - (costs.miss * (rare - v) + costs.check * (v + fp[i])) / (costs.miss * rare))
  const tune = one(r.sim.tv, r.sim.fv, r.parts[1].rare), test = one(r.sim.ts, r.sim.fs, r.parts[2].rare), share = r.sim.ts.map((v, i) => (v + r.sim.fs[i]) / r.parts[2].rows)
  const hi = Math.max(0.1, ...tune, ...test) * 1.08, lo = -hi * 0.55, a = Math.log(1 / r.parts[2].rows), x = (s: number) => L + ((Math.log(Math.max(s, 1 / r.parts[2].rows)) - a) / -a) * (w - L - R), y = (v: number) => T + ((hi - Math.max(v, lo)) / (hi - lo)) * (height - T - B)
  const d = (v: number[]) => v.map((q, i) => `${i ? 'L' : 'M'}${x(share[i]).toFixed(1)} ${y(q).toFixed(1)}`).join('')
  return (
    <div ref={ref} className="plot">
      <svg width={w} height={height} role="img" aria-label="Cost saved for every share of flagged cases">
        {[0, 0.25, 0.5, 0.75].filter((v) => v <= hi).map((v) => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} className={v ? 'grid' : 'zero'} /><text x={L - 9} y={y(v) + 4} textAnchor="end">{pct(v)}</text></g>)}
        {[0.001, 0.01, 0.1, 1].map((s) => <text key={s} x={x(s)} y={height - B + 18} textAnchor={s === 1 ? 'end' : 'middle'}>{s < 0.01 ? '0.1%' : pct(s)}</text>)}
        <text x={(L + w - R) / 2} y={height - 2} textAnchor="middle">Share of cases flagged</text>
        <path d={d(tune)} className="curve soft" /><path d={d(test)} className="curve main" />
        {at >= 0 && <circle cx={x(share[at])} cy={y(test[at])} r={7} className="point main" />}
      </svg>
    </div>
  )
}

export function Bars({ rows }: { rows: { name: string; value: number; text: string; tone?: string; note?: string }[] }) {
  const top = Math.max(0.0001, ...rows.map((r) => Math.abs(r.value)))
  return (
    <ul className="bars">{rows.map((r) => (
      <li key={r.name}><span>{r.name}{r.note && <small>{r.note}</small>}</span><i><b className={r.tone ?? ''} style={{ width: `${Math.max(0.6, (Math.max(0, r.value) / top) * 100)}%` }} /></i><strong>{r.text}</strong></li>
    ))}</ul>
  )
}

/** Decisions of the last days. Caught above, false alarms below. */
export function Days({ days, height = 250 }: { days: { day: string; caught: number; false: number }[]; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(420), [hit, setHit] = useState(-1)
  const all = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10)
    return days.find((x) => x.day === d) ?? { day: d, caught: 0, false: 0 }
  })
  const top = Math.max(4, ...all.map((d) => Math.max(d.caught, d.false))), step = w / 14, mid = height / 2 - 8, k = (mid - 4) / top
  return (
    <div ref={ref} className="days">
      <svg width={w} height={height} role="img" aria-label={all.filter((d) => d.caught + d.false).map((d) => `${d.day}: ${d.caught} caught, ${d.false} false alarms`).join('. ') || 'No decisions yet'}>
        <line x1={0} x2={w} y1={mid} y2={mid} className="zero" />
        {all.map((d, i) => <g key={d.day} onPointerEnter={() => setHit(i)} onPointerLeave={() => setHit(-1)}>
          <rect x={i * step} y={0} width={step} height={height - 16} fill="transparent" />
          {d.caught > 0 && <rect x={i * step + 3} y={mid - d.caught * k - 1} width={Math.max(2, step - 6)} height={d.caught * k} rx={3} className="caught" />}{d.false > 0 && <rect x={i * step + 3} y={mid + 1} width={Math.max(2, step - 6)} height={d.false * k} rx={3} className="false" />}
        </g>)}
        <text x={0} y={height - 2}>{new Date(all[0].day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</text><text x={w} y={height - 2} textAnchor="end">Today</text>
        {hit >= 0 && <text x={w / 2} y={height - 2} textAnchor="middle" className="strong">{all[hit].caught} caught, {all[hit].false} false</text>}
      </svg>
    </div>
  )
}
