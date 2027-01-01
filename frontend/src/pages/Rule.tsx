import { useState } from 'react'
import { api, cheapest, fine, num, outcome, pct, stepAt, type Costs, type FullProject } from '../api'
import { useSession } from '../session'
import { CostCurve } from '../parts/charts'
import Mirror from '../parts/Mirror'
import { Amount, Card } from '../parts/ui'

export default function Rule({ p, onSaved }: { p: FullProject; onSaved: () => void }) {
  const r = p.result!, { toast } = useSession()
  const [c, setC] = useState<Costs>({ miss: p.policy!.miss, check: p.policy!.check, most: p.policy!.most }), [at, setAt] = useState(() => stepAt(r, p.policy!.threshold)), [busy, setBusy] = useState(false)
  const best = cheapest(r, c), o = outcome(r, at, c), b = outcome(r, best, c), wrong = c.miss <= c.check
  const change = (x: Partial<Costs>) => { const n = { ...c, ...x }; setC(n); if (n.miss > n.check) setAt(cheapest(r, n)) }
  const save = async () => { setBusy(true); try { await api.policy(p.id, { ...c, threshold: o.threshold }); onSaved(); toast(`New cases are flagged from ${fine(o.threshold)}.`) } catch (e) { toast((e as Error).message, true) } setBusy(false) }
  const dirty = c.miss !== p.policy!.miss || c.check !== p.policy!.check || c.most !== p.policy!.most || Math.abs(o.threshold - p.policy!.threshold) > 1e-6
  return (
    <div className="stack">
      <Card title="Where do you draw the line?" aside={<button type="button" className="btn line small" disabled={at === best || wrong} onClick={() => setAt(best)}>Cheapest line</button>}><Mirror r={r} at={at} onAt={setAt} costs={c} rare="rare cases" height={400} /></Card>
      <div className="rule"><Card title="Your costs"><Amount label="One missed case" value={c.miss} onChange={(v) => change({ miss: v })} /><Amount label="One check" value={c.check} onChange={(v) => change({ check: v })} />
        <label className="tick"><input type="checkbox" checked={c.most !== null} onChange={(e) => change({ most: e.target.checked ? Math.max(0.001, Math.round(b.flagged * 1000 * 0.6) / 1000) : null })} />Limited number of checks</label>{c.most !== null && <Amount label="Checks per 1,000 cases" value={Math.round(c.most * 1e5) / 100} onChange={(v) => change({ most: Math.min(1, v / 1000) })} />}{wrong && <p className="alert">A miss must cost more than a check.</p>}</Card>
        <Card title="What happens then"><p className="big-text">Of 1,000 new cases, you check <b>{num(o.flagged * 1000, o.flagged < 0.01 ? 1 : 0)}</b>. Of 100 rare cases, you catch <b>{num(o.recall * 100)}</b>.</p><dl className="facts two"><div className="key"><dt>Caught</dt><dd>{num(o.tp)}<small>of {num(o.tp + o.fn)}</small></dd></div><div><dt>False alarms</dt><dd>{num(o.fp)}</dd></div><div><dt>Flags that are right</dt><dd>{o.tp + o.fp ? pct(o.precision) : 'none'}</dd></div><div><dt>Cost saved</dt><dd className={o.saved < 0 ? 'bad-text' : ''}>{pct(o.saved)}</dd></div></dl>
          <p className="muted">{at === best ? 'This is the cheapest line on the tuning cases.' : `The cheapest line is at ${fine(b.threshold)} and saves ${pct(b.saved)}.`} {c.most === null && !wrong && `The rule of thumb, check divided by miss, gives ${fine(c.check / c.miss)}.`}</p><button type="button" className="btn hot" disabled={busy || wrong || !dirty} onClick={save}>{dirty ? 'Use this line for new cases' : 'In use'}</button></Card>
        <Card title="Cost saved by the share you check"><CostCurve r={r} costs={c} at={at} /><p className="legend"><span className="main">Test cases</span><span className="soft">Tuning cases</span></p><p className="muted">Below zero, the checks cost more than they save.</p></Card></div>
    </div>
  )
}
