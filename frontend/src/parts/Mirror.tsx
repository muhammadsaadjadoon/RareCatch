import { useMemo, useRef, useState } from 'react'
import { num, outcome, pct, stepAt, type Costs, type Result } from '../api'
import { useWidth } from './ui'

const clip = (v: number) => Math.min(5, Math.max(-7, v))
const logit = (p: number) => clip(Math.log(p / (1 - p)))
const back = (v: number) => 1 / (1 + Math.exp(-v))

/**
 * Every test case at its chance. Above the line: each rare case is one dot. Below: the normal cases as bars.
 * Everything to the right of the vertical line is flagged. The line can be dragged or moved with the arrow keys.
 */
export default function Mirror({ r, at, onAt, costs, height: most = 400, rare, still = false }: { r: Result; at: number; onAt?: (i: number) => void; costs: Costs; height?: number; rare: string; still?: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>(900)
  const svg = useRef<SVGSVGElement>(null)
  const [hold, setHold] = useState(false)
  const { edges } = r.hist, n = edges.length - 1
  // few rare cases need few rows of dots, so the picture becomes lower
  const L = 8, R = 8, cell = (w - 16) / n, lanes = cell > 13 ? 2 : 1, stack = Math.ceil(Math.max(...r.hist.rare) / lanes), dot = Math.min(cell / lanes, (most * 0.6 - 62) / stack, 12), mid = Math.round(stack * dot + 62), height = mid + Math.round(most * 0.4), x = (v: number) => L + ((v - edges[0]) / (edges[n] - edges[0])) * (w - L - R)
  const line = at < 0 ? x(5) + 4 : x(logit(r.sim.t[at])), o = outcome(r, at, costs)
  const dots = useMemo(() => {
    const step = cell, cols = lanes, size = dot
    return r.hist.rare.flatMap((k, b) => Array.from({ length: k }, (_, i) => {
      const inRow = Math.min(cols, k - Math.floor(i / cols) * cols)
      return { b, x: L + step * (b + 0.5) + ((i % cols) - (inRow - 1) / 2) * size, y: mid - 7 - (Math.floor(i / cols) + 0.5) * size, r: Math.max(1, size / 2 - 0.5), v: (edges[b] + edges[b + 1]) / 2 }
    }))
  }, [cell, lanes, dot, mid, r, edges])
  const top = Math.max(...r.hist.rest), low = height - mid - 64, cut = at < 0 ? 99 : logit(r.sim.t[at])
  const move = (clientX: number) => {
    const box = svg.current?.getBoundingClientRect()
    if (!box || !onAt) return
    const v = edges[0] + ((clientX - box.left - L) / (w - L - R)) * (edges[n] - edges[0])
    onAt(v > 4.9 ? -1 : stepAt(r, back(v)))
  }
  const ticks = [0.002, 0.01, 0.05, 0.2, 0.5, 0.8, 0.95].filter((_, i) => w > 560 || i % 2 === 1)
  const leftSide = line > w - 190
  return (
    <div ref={ref} className={`mirror ${hold ? 'held' : ''}`}>
      <svg ref={svg} width={w} height={height} role={onAt ? 'slider' : 'img'} tabIndex={onAt ? 0 : undefined} aria-label={onAt ? 'Threshold' : `Chances of all test cases`}
        aria-valuemin={onAt ? 0 : undefined} aria-valuemax={onAt ? 100 : undefined} aria-valuenow={onAt ? Number((o.threshold * 100).toFixed(2)) : undefined}
        aria-valuetext={onAt ? `Flag from ${pct(o.threshold, 1)}. ${num(o.tp)} of ${num(o.tp + o.fn)} caught, ${num(o.fp)} false alarms` : undefined}
        onPointerDown={onAt && ((e) => { e.currentTarget.setPointerCapture?.(e.pointerId); setHold(true); move(e.clientX) })} onPointerMove={onAt && ((e) => { if (hold) move(e.clientX) })}
        onPointerUp={() => setHold(false)} onPointerCancel={() => setHold(false)}
        onKeyDown={onAt && ((e) => {
          const s = { ArrowRight: -1, ArrowUp: -1, ArrowLeft: 1, ArrowDown: 1, PageUp: -12, PageDown: 12 }[e.key]
          if (s) { e.preventDefault(); onAt(Math.min(r.sim.t.length - 1, Math.max(-1, at + s))) }
        })}>
        <rect x={Math.min(line, w)} y={20} width={Math.max(0, w - R - line)} height={height - 46} className="zone" rx={6} />
        {r.hist.rest.map((k, b) => { const h = (k / top) * low, v = (edges[b] + edges[b + 1]) / 2; return k > 0 && <rect key={b} x={x(edges[b]) + 1} y={mid + 7} width={Math.max(1, (w - L - R) / n - 2)} height={Math.max(1.5, h)} rx={2} className={v >= cut ? 'rest in' : 'rest'} /> })}
        {dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} className={d.v >= cut ? 'rare in' : 'rare'} />)}
        <line x1={L} x2={w - R} y1={mid} y2={mid} className="axis" />
        {ticks.map((p) => <text key={p} x={x(logit(p))} y={height - 6} textAnchor="middle">{pct(p, p < 0.01 ? 1 : 0)}</text>)}
        <text x={L} y={16} className="side">{num(r.parts[2].rare)} {rare}, one dot each</text>
        <text x={L} y={height - 31} className="side">{num(r.parts[2].rows - r.parts[2].rare)} normal cases</text>
        {!still && <g className="grip" transform={`translate(${line},0)`}>
          <line y1={20} y2={height - 26} />
          <rect x={-9} y={mid - 21} width={18} height={42} rx={9} /><path d={`M-3 ${mid - 6}v12M3 ${mid - 6}v12`} />
          <text x={leftSide ? -12 : 12} y={38} textAnchor={leftSide ? 'end' : 'start'}>{at < 0 ? 'Flag nobody' : `Flag from ${pct(o.threshold, o.threshold < 0.1 ? 1 : 0)}`}</text>
        </g>}
      </svg>
    </div>
  )
}
