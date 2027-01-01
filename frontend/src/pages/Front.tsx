import { useEffect, useState } from 'react'
import { ArrowRight, Moon, Sun } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { api, cheapest, fine, MODELS, num, ORDER, outcome, pct, pickOf, stepAt, TRAININGS, type Showcase } from '../api'
import { useSession } from '../session'
import Mirror from '../parts/Mirror'
import { Logo } from '../parts/ui'

const SETS = ['complaints', 'cards', 'parts'] as const

export default function Front() {
  const { user, setUser, toast, dark, setDark } = useSession(), go = useNavigate()
  const [show, setShow] = useState<Showcase | null>(null), [at, setAt] = useState(-1), [busy, setBusy] = useState(false), [tab, setTab] = useState<(typeof SETS)[number]>('complaints')
  useEffect(() => { api.showcase().then((s) => { setShow(s); setAt(stepAt(s.complaints.result, 0.5)) }, () => undefined) }, [])
  const start = async () => {
    if (user) return go('/app')
    setBusy(true)
    try { setUser((await api.guest()).user); go('/app') } catch (e) { toast((e as Error).message, true); setBusy(false) }
  }
  const r = show?.complaints.result, o = r && outcome(r, at, r.costs), best = r ? cheapest(r, r.costs) : 0, half = r ? stepAt(r, 0.5) : 0
  return (
    <div className="front">
      <header className="bar clear"><div className="wide"><Logo />
        <div className="bar-side"><button type="button" className="icon" aria-label={dark ? 'Use light colours' : 'Use dark colours'} onClick={() => setDark(!dark)}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
          {user ? <Link to="/app" className="btn hot">Open the app</Link> : <><Link to="/login" className="btn quiet">Sign in</Link><Link to="/register" className="btn hot">Create account</Link></>}</div>
      </div></header>

      <section className="hero"><div className="wide">
        <div className="hero-text"><h1>98% accurate, and blind to what matters</h1>
          <p>Fraud, defects, late answers: the cases you need are almost never there. So a model learns to say no, and looks great. RareCatch finds the cheapest way to catch them, then puts it to work.</p>
          <div className="row"><button type="button" className="btn hot big" disabled={busy} onClick={start}>{user ? 'Open the app' : 'Try it without an account'}<ArrowRight size={19} /></button><a href="#evidence" className="btn quiet big">See the evidence</a></div></div>
        <div className="demo">
          {r && o ? <>
            <div className="demo-head"><p><strong>Drag the line.</strong> {num(r.parts[2].rows)} real bank complaints, placed by the chance that the answer comes late.</p>
              <div className="seg" role="group" aria-label="Examples"><button type="button" aria-pressed={at === -1} onClick={() => setAt(-1)}>Say no to all</button><button type="button" aria-pressed={at === half} onClick={() => setAt(half)}>Usual 50%</button><button type="button" aria-pressed={at === best} onClick={() => setAt(best)}>Cheapest</button></div></div>
            <Mirror r={r} at={at} onAt={setAt} costs={r.costs} rare="late answers" height={350} />
            <dl className="facts"><div><dt>Accuracy</dt><dd>{pct(o.accuracy, 1)}</dd></div><div className="key"><dt>Late answers caught</dt><dd>{pct(o.recall)}</dd></div><div><dt>Flags that are right</dt><dd>{o.tp + o.fp ? pct(o.precision) : 'none'}</dd></div><div><dt>Cost saved</dt><dd>{pct(o.saved)}</dd></div></dl>
          </> : <div className="demo-wait" />}
        </div>
      </div></section>

      <section id="evidence" className="wide block"><h2>Three problems, and no universal trick</h2>
        <p className="lead">Everyone says: balance the data. We trained {ORDER.length} ways with two models, each with the usual threshold and with a tuned one. Every number comes from cases that no step had seen.</p>
        <div className="seg wide-seg" role="group" aria-label="Problem">{SETS.map((s) => <button key={s} type="button" aria-pressed={tab === s} onClick={() => setTab(s)}>{show?.[s].title ?? s}</button>)}</div>
        {show && (() => {
          const x = show[tab], res = x.result, p = pickOf(res), mine = res.rows.filter((q) => q.model === p.model)
          return <div className="evidence"><div className="card"><table className="grid-table"><caption>Cost saved with {MODELS[p.model].toLowerCase()}, compared with checking nobody</caption><thead><tr><th scope="col">Training</th><th scope="col">Threshold 50%</th><th scope="col">Tuned threshold</th></tr></thead>
            <tbody>{mine.map((q) => <tr key={q.id} className={q.id === p.id ? 'on' : ''}><th scope="row">{TRAININGS[q.training].name}</th>{(['half', 'tuned'] as const).map((m) => <td key={m}><span className="meter" style={{ '--v': `${Math.max(0, q[m].saved) * 100}%` } as React.CSSProperties}>{pct(q[m].saved)}</span></td>)}</tr>)}</tbody></table></div>
            <div className="evidence-text"><h3>{x.about}</h3><p className="muted">{num(res.parts.reduce((a, b) => a + b.rows, 0))} cases, {fine(res.base)} are rare. {x.source}.</p>
              <p>{tab === 'complaints' ? `Left alone at 50%, the model catches ${pct(p.half.recall)}. This is why people reach for SMOTE. But moving the threshold does more than any resampling: ${pct(p.tuned.recall)} caught, with the plainest training.`
                : tab === 'cards' ? `Here class weights really help: ${pct(p.half.saved)} saved even without tuning. Undersampling throws away so much that it raises ${num(mine.find((q) => q.training === 'under')!.half.fp)} false alarms.`
                  : `The true chance of every part is known, so the best possible rule is known too. It saves ${pct(x.perfect!.saved)}. The chosen strategy reaches ${pct(p.tuned.saved)}.`}</p>
              <p className="verdict">{TRAININGS[p.training].name}, flag from {fine(res.threshold)}</p></div></div>
        })()}
      </section>

      <section className="wide block flow"><h2>From a table to a daily routine</h2>
        <ol><li><h3>Bring your table</h3><p>CSV, Excel or Parquet. Say what is rare, what a miss costs, and what a check costs.</p></li><li><h3>Compare twenty strategies</h3><p>Resampling, class weights and threshold tuning, with ranges that show what is luck.</p></li>
          <li><h3>Set the rule</h3><p>Move the threshold and see at once who is caught, who is bothered, and what it costs.</p></li><li><h3>Work the queue</h3><p>New cases arrive by file, form or API. The risky ones wait for you, with reasons. Your decisions show if the rule still holds.</p></li></ol></section>

      <section className="last"><div className="wide"><h2>Find out what your model is missing</h2><button type="button" className="btn hot big" disabled={busy} onClick={start}>{user ? 'Open the app' : 'Start now'}<ArrowRight size={19} /></button></div></section>
      <footer className="foot wide"><span>© 2027 Muhammad Saad Jadoon. All rights reserved.</span><nav><a href="https://muhammadsaadjadoon.netlify.app">Portfolio</a><a href="https://github.com/muhammadsaadjadoon">GitHub</a><a href="https://www.linkedin.com/in/muhammad-saad-jadoon">LinkedIn</a></nav></footer>
    </div>
  )
}
