import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LogOut, Menu, Moon, Plus, Settings, Sun, X } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { Avatar, Logo } from './ui'

/** The dark top of every page: title, a line of text, and what belongs to it. The content overlaps its lower edge. */
export function Masthead({ title, text, side, children }: { title: ReactNode; text?: ReactNode; side?: ReactNode; children?: ReactNode }) {
  return (
    <div className="masthead">
      <div className="wide">
        <div className="mast-row"><div><h1>{title}</h1>{text && <p>{text}</p>}</div>{side && <div className="mast-side">{side}</div>}</div>
        {children}
      </div>
    </div>
  )
}

export default function Shell() {
  const { user, setUser, toast, dark, setDark, waiting } = useSession(), go = useNavigate(), { pathname } = useLocation()
  const [open, setOpen] = useState(false), [menu, setMenu] = useState(false), box = useRef<HTMLDivElement>(null), [seen, setSeen] = useState(pathname)
  if (seen !== pathname) { setSeen(pathname); setOpen(false); setMenu(false) }
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', close)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close) }
  }, [open])
  const leave = async () => { try { await api.logout() } catch { /* the cookie is gone either way */ } setUser(null); go('/') }
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <header className="bar">
        <div className="wide">
          <Link to="/app" aria-label="RareCatch, overview"><Logo /></Link>
          <nav aria-label="Main" className={menu ? 'open' : ''}>
            <NavLink to="/app" end>Overview</NavLink><NavLink to="/app/projects">Projects</NavLink>
            <NavLink to="/app/queue">Review queue{waiting > 0 && <b>{waiting > 999 ? '999+' : waiting}</b>}</NavLink><NavLink to="/app/playbook">Playbook</NavLink>
          </nav>
          <div className="bar-side">
            <Link to="/app/new" className="btn hot"><Plus size={18} /><span>New project</span></Link>
            <button type="button" className="icon" aria-label={dark ? 'Use light colours' : 'Use dark colours'} onClick={() => setDark(!dark)}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
            <div ref={box} className="account">
              <button type="button" aria-label="Account" aria-expanded={open} onClick={() => setOpen(!open)}><Avatar user={user!} /></button>
              {open && <div className="menu">
                <p><strong>{user!.name}</strong><span>{user!.guest ? 'Your work is kept for 7 days' : user!.email}</span></p>
                {user!.guest && <Link to="/register" className="btn hot">Keep my work</Link>}
                <Link to="/app/account"><Settings size={17} />Account</Link><button type="button" onClick={() => { leave().catch(() => toast('Could not sign out.', true)) }}><LogOut size={17} />Sign out</button>
              </div>}
            </div>
            <button type="button" className="icon burger" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X size={21} /> : <Menu size={21} />}</button>
          </div>
        </div>
      </header>
      <main id="main"><Outlet /></main>
      <footer className="foot wide"><span>© 2027 Muhammad Saad Jadoon. All rights reserved.</span><span>RareCatch runs on your own computer. Your files stay here.</span></footer>
    </>
  )
}
