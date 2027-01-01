import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { Logo } from '../parts/ui'

export default function Auth({ mode }: { mode: 'login' | 'register' }) {
  const { user, setUser } = useSession(), go = useNavigate(), state = useLocation().state as { from?: string } | null
  const [f, setF] = useState({ name: '', email: '', password: '' }), [error, setError] = useState(''), [busy, setBusy] = useState(false), [see, setSee] = useState(false)
  const up = mode === 'register', next = state?.from ?? '/app'
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const run = async (work: () => Promise<{ user: NonNullable<typeof user> }>) => {
    setBusy(true); setError('')
    try { const r = await work(); setUser(r.user); go(next, { replace: true }) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  const send = (e: FormEvent) => { e.preventDefault(); run(() => (up ? api.register(f) : api.login(f))) }
  return (
    <div className="auth">
      <div className="auth-form"><Link to="/"><Logo /></Link>
        <form onSubmit={send}><h1>{up ? (user?.guest ? 'Keep your work' : 'Create your account') : 'Welcome back'}</h1><p className="muted">{up && user?.guest ? 'Your projects and decisions move into the new account.' : up ? 'It stays on this computer. No email is sent.' : 'Sign in to see your projects and your queue.'}</p>
          {up && <label className="field"><span>Name</span><input value={f.name} onChange={set('name')} autoComplete="name" required maxLength={80} /></label>}
          <label className="field"><span>Email</span><input type="email" value={f.email} onChange={set('email')} autoComplete="email" required /></label>
          <label className="field"><span>Password</span><input type={see ? 'text' : 'password'} value={f.password} onChange={set('password')} autoComplete={up ? 'new-password' : 'current-password'} required minLength={up ? 8 : 1} />{up && <small>At least 8 characters</small>}</label>
          <label className="tick"><input type="checkbox" checked={see} onChange={(e) => setSee(e.target.checked)} />Show password</label>
          {error && <p className="alert" role="alert">{error}</p>}
          <button className="btn hot big" disabled={busy}>{up ? 'Create account' : 'Sign in'}</button>
          <p>{up ? <>You have an account? <Link to="/login" state={state}>Sign in</Link></> : <>New here? <Link to="/register" state={state}>Create an account</Link></>}</p>
          {!user && <button type="button" className="btn line" disabled={busy} onClick={() => run(api.guest)}>Continue without an account</button>}</form></div>
      <div className="auth-side" aria-hidden><svg viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice">{Array.from({ length: 11 * 15 }, (_, i) => { const a = i % 11, b = Math.floor(i / 11); return <circle key={i} cx={30 + a * 54} cy={28 + b * 54} r={a === 6 && b === 6 ? 15 : 9} className={a === 6 && b === 6 ? 'hit' : ''} /> })}<path d="M318 316h-26v26M390 316h26v26M318 388h-26v-26M390 388h26v-26" /></svg><p>One in {11 * 15}. Could you find it at work?</p></div>
    </div>
  )
}
