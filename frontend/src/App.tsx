import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { api, type User } from './api'
import { SessionContext } from './session'
import Shell from './parts/Shell'
import { Loading } from './parts/ui'
import Front from './pages/Front'
import Auth from './pages/Auth'
import Overview from './pages/Overview'
import Projects from './pages/Projects'
import NewProject from './pages/NewProject'
import ProjectPage from './pages/Project'
import Memo from './pages/Memo'
import Queue from './pages/Queue'
import Playbook from './pages/Playbook'
import Account from './pages/Account'

const TITLES: Record<string, string> = { '/login': 'Sign in', '/register': 'Create account', '/app': 'Overview', '/app/projects': 'Projects', '/app/new': 'New project', '/app/queue': 'Review queue', '/app/playbook': 'Playbook', '/app/account': 'Account' }

/** After signing in, go back to the page the person wanted. */
function GoBack() {
  const from = (useLocation().state as { from?: string } | null)?.from
  return <Navigate to={from ?? '/app'} replace />
}

export default function App() {
  const [user, setUser] = useState<User | null>(null), [ready, setReady] = useState(false), [offline, setOffline] = useState(''), [waiting, setWaiting] = useState(0)
  const [notes, setNotes] = useState<{ id: number; text: string; bad: boolean }[]>([])
  const [dark, setDarkState] = useState(() => document.documentElement.dataset.theme === 'dark')
  const { pathname, search } = useLocation()

  const toast = useCallback((text: string, bad = false) => {
    const id = Date.now() + Math.random()
    setNotes((n) => [...n.slice(-2), { id, text, bad }])
    setTimeout(() => setNotes((n) => n.filter((x) => x.id !== id)), bad ? 7000 : 3200)
  }, [])
  const setDark = useCallback((on: boolean) => {
    document.documentElement.dataset.theme = on ? 'dark' : 'light'
    try { localStorage.setItem('rarecatch-theme', on ? 'dark' : 'light') } catch { /* storage can be blocked */ }
    setDarkState(on)
  }, [])
  const refresh = useCallback(() => { api.cases({ status: 'waiting' }).then((r) => setWaiting(r.total), () => undefined) }, [])

  useEffect(() => {
    api.me().then((r) => { setUser(r.user); setReady(true) }, (e: Error) => { setOffline(e.message); setReady(true) })
    const out = () => setUser(null)
    window.addEventListener('rarecatch-signed-out', out)
    return () => window.removeEventListener('rarecatch-signed-out', out)
  }, [])
  const id = user?.id
  useEffect(() => { if (id) refresh() }, [id, pathname, refresh])
  useEffect(() => { window.scrollTo(0, 0); if (TITLES[pathname]) document.title = `${TITLES[pathname]} | RareCatch`; else if (pathname === '/') document.title = 'RareCatch' }, [pathname])

  const session = useMemo(() => ({ user, setUser, toast, dark, setDark, waiting, refresh }), [user, toast, dark, setDark, waiting, refresh])
  const gate = !ready ? <Loading text="Opening RareCatch" /> : user ? <Outlet /> : <Navigate to="/login" replace state={{ from: pathname + search }} />
  const signed = ready && user && !user.guest
  return (
    <SessionContext.Provider value={session}>
      {offline && <p className="alert" role="alert">{offline}</p>}
      <Routes>
        <Route path="/" element={<Front />} />
        <Route path="/login" element={signed ? <GoBack /> : <Auth key="in" mode="login" />} />
        <Route path="/register" element={signed ? <GoBack /> : <Auth key="up" mode="register" />} />
        <Route element={gate}>
          <Route path="/app/projects/:id/memo" element={<Memo />} />
          <Route path="/app" element={<Shell />}>
            <Route index element={<Overview />} /><Route path="projects" element={<Projects />} /><Route path="new" element={<NewProject />} />
            <Route path="projects/:id/:tab?" element={<ProjectPage />} /><Route path="queue" element={<Queue />} /><Route path="playbook" element={<Playbook />} /><Route path="account" element={<Account />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to={user ? '/app' : '/'} replace />} />
      </Routes>
      <div className="toasts" aria-live="polite">{notes.map((n) => <p key={n.id} className={n.bad ? 'bad' : ''}>{n.text}</p>)}</div>
    </SessionContext.Provider>
  )
}
