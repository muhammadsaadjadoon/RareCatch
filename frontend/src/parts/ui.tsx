import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { User } from '../api'

export function useWidth<T extends HTMLElement>(first = 800): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(first)
  useEffect(() => {
    if (!ref.current) return
    const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  return [ref, w]
}

export function Card({ title, aside, children, className = '' }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || aside) && <header className="card-head">{title && <h2>{title}</h2>}{aside}</header>}
      {children}
    </section>
  )
}

export function Seg<T extends string>({ value, options, onPick, name }: { value: T; options: [T, string][]; onPick: (v: T) => void; name: string }) {
  return (
    <div className="seg" role="group" aria-label={name}>
      {options.map(([v, s]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{s}</button>)}
    </div>
  )
}

export function Amount({ label, hint, value, onChange, suffix, min = 0.01 }: { label: string; hint?: string; value: number; onChange: (v: number) => void; suffix?: string; min?: number }) {
  const [text, setText] = useState(String(value))
  const [last, setLast] = useState(value)
  if (value !== last) { setLast(value); if (Number(text) !== value) setText(String(value)) }
  return (
    <label className="field">
      <span>{label}</span>
      <span className="amount">
        <input inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); const v = Number(e.target.value); if (Number.isFinite(v) && v >= min) onChange(v) }} onBlur={() => setText(String(value))} />
        {suffix && <em>{suffix}</em>}
      </span>
      {hint && <small>{hint}</small>}
    </label>
  )
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal?.() }, [])
  return (
    <dialog ref={ref} className="dialog" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <div>
        <header><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={onClose}><X size={20} /></button></header>
        {children}
      </div>
    </dialog>
  )
}

export function Avatar({ user, size = 36 }: { user: User; size?: number }) {
  const letters = user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>{user.avatar ? <img src={user.avatar} alt="" /> : letters}</span>
}

export const Logo = ({ size = 32 }: { size?: number }) => <span className="logo"><img src="/logo.svg" width={size} height={size} alt="" />RareCatch</span>
export const Loading = ({ text = 'Loading' }: { text?: string }) => <p className="loading" role="status">{text}…</p>

/** One hundred rare cases as dots: the filled ones are caught. */
export function Hundred({ share, label }: { share: number; label: string }) {
  const n = Math.round(share * 100)
  return (
    <svg className="hundred" viewBox="0 0 200 51" role="img" aria-label={`${label}: ${n} of 100 rare cases are caught`}>
      {Array.from({ length: 100 }, (_, i) => <circle key={i} cx={6 + (i % 20) * 9.9} cy={6 + Math.floor(i / 20) * 9.9} r={3.7} className={i < n ? 'hit' : 'lost'} />)}
    </svg>
  )
}
