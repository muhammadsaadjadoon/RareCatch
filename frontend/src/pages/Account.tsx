import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, day } from '../api'
import { useSession } from '../session'
import { Masthead } from '../parts/Shell'
import { Avatar, Card, Dialog, Seg } from '../parts/ui'

/** Cuts the picture to a square and makes it small, in the browser. */
async function small(f: File): Promise<string> {
  const b = await createImageBitmap(f), s = Math.min(b.width, b.height), c = document.createElement('canvas')
  c.width = c.height = 256
  c.getContext('2d')!.drawImage(b, (b.width - s) / 2, (b.height - s) / 2, s, s, 0, 0, 256, 256)
  return c.toDataURL('image/jpeg', 0.88)
}

export default function Account() {
  const { user, setUser, toast, dark, setDark } = useSession(), u = user!, go = useNavigate()
  const [name, setName] = useState(u.name), [role, setRole] = useState(u.role), [pw, setPw] = useState({ current: '', new: '' }), [key, setKey] = useState(''), [ask, setAsk] = useState(false), [sure, setSure] = useState('')
  const run = async (work: () => Promise<unknown>, ok: string) => { try { await work(); if (ok) toast(ok) } catch (e) { toast((e as Error).message, true) } }
  const save = (e: FormEvent) => { e.preventDefault(); run(async () => setUser((await api.profile({ name, role })).user), 'Saved.') }
  const picture = (f?: File) => f && run(async () => { let a = ''; try { a = await small(f) } catch { throw new Error('This file is not a picture.') } setUser((await api.profile({ avatar: a })).user) }, 'New picture saved.')
  return (
    <><Masthead title="Account" text={u.guest ? 'You are a guest. Create an account to keep your work longer than 7 days.' : `Member since ${day(u.since)}`} side={u.guest && <Link to="/register" className="btn hot big">Keep my work</Link>} />
      <div className="wide over columns even">
        <Card title="Profile"><form onSubmit={save} className="stack tight"><div className="row"><Avatar user={u} size={76} /><label className="btn line file">Change picture<input type="file" accept="image/*" onChange={(e) => { picture(e.target.files?.[0]); e.target.value = '' }} /></label>{u.avatar && <button type="button" className="btn line" onClick={() => run(async () => setUser((await api.profile({ avatar: '' })).user), 'Picture removed.')}>Remove</button>}</div>
          <label className="field"><span>Name</span><input value={name} required maxLength={80} onChange={(e) => setName(e.target.value)} /></label><label className="field"><span>Role</span><input value={role} maxLength={80} placeholder="For example: risk analyst" onChange={(e) => setRole(e.target.value)} /></label><button className="btn hot">Save</button></form></Card>
        <Card title="API key"><p>Other programs use this key to send cases to your projects.</p>{key ? <><p className="alert calm">Copy the key now. It is not shown again.</p><pre tabIndex={0}>{key}</pre><button type="button" className="btn line" onClick={() => { navigator.clipboard?.writeText(key).then(() => toast('Copied.'), () => toast('Copying is blocked. Select the key instead.', true)) }}>Copy key</button></> : <p className="muted">{u.key ? `Your key ends with ${u.key}. A new key replaces it.` : 'You have no key yet.'}</p>}
          <div className="row"><button type="button" className="btn hot" onClick={() => run(async () => { const r = await api.key(); setKey(r.key); setUser(r.user) }, '')}>{u.key ? 'Make a new key' : 'Create a key'}</button>{u.key && <button type="button" className="btn line" onClick={() => run(async () => { setUser((await api.dropKey()).user); setKey('') }, 'The key no longer works.')}>Remove key</button>}</div></Card>
        {!u.guest && <Card title="Password"><form className="stack tight" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.password(pw); setPw({ current: '', new: '' }) }, 'Password changed. Other devices are signed out.') }}><label className="field"><span>Current password</span><input type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label><label className="field"><span>New password</span><input type="password" autoComplete="new-password" required minLength={8} value={pw.new} onChange={(e) => setPw({ ...pw, new: e.target.value })} /></label><button className="btn hot">Change password</button></form></Card>}
        <Card title="Look and data"><p>Colours</p><Seg value={dark ? 'dark' : 'light'} options={[['light', 'Light'], ['dark', 'Dark']]} onPick={(v) => setDark(v === 'dark')} name="Colours" /><p className="muted">Everything is stored on this computer, in the folder backend/storage.</p><button type="button" className="btn danger" onClick={() => setAsk(true)}>Delete account</button></Card></div>
      {ask && <Dialog title="Delete your account?" onClose={() => setAsk(false)}><form onSubmit={(e) => { e.preventDefault(); run(async () => { await api.remove(sure); setUser(null); go('/') }, 'Your account and all files are gone.') }}><p>All projects, files, cases and decisions will be deleted. This cannot be undone.</p>{!u.guest && <label className="field"><span>Password</span><input type="password" autoComplete="current-password" required value={sure} onChange={(e) => setSure(e.target.value)} /></label>}<div className="row"><button className="btn danger">Delete everything</button><button type="button" className="btn line" onClick={() => setAsk(false)}>Keep it</button></div></form></Dialog>}</>
  )
}
