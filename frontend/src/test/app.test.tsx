import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { cheapest, outcome, pickOf, stepAt, type Case, type FullProject, type Project, type Showcase, type User } from '../api'

const show = JSON.parse(readFileSync('../backend/rarecatch/showcase.json', 'utf8')) as Showcase
const r = show.parts.result, k = pickOf(r)
const user: User = { id: 1, name: 'Saad Jadoon', email: 's@example.com', role: '', avatar: null, guest: false, key: null, since: '2027-01-01T00:00:00Z' }
const live = { checked_rows: 318, flagged: 26, waiting: 2, caught: 8, false: 12, promised: 7.6 }
const project: Project = {
  id: 'p1', name: 'Parts', file: 'parts.csv', status: 'done', progress: 100, step: 'Finished', policy: { ...r.costs, threshold: r.threshold }, live, created: '2027-01-01T10:00:00Z',
  summary: { rows: 40000, base: r.base, rare: 'Yes', target: 'defect', pick: r.pick, recall: k.tuned.recall, precision: k.tuned.precision, flagged: k.tuned.flagged, saved: k.tuned.saved, before: 0.04, before_recall: 0.04 },
}
const full: FullProject = { ...project, setup: { target: 'defect', rare: 'Yes', time: null, leave: [], ...r.costs }, result: r }
const one = (id: number, chance: number): Case => ({ id, project_id: 'p1', project: 'Parts', batch_id: 1, row: id, values: { temperature: 190, line: 'A' }, chance, reasons: [{ column: 'temperature', value: 190, lift: 12 }], status: 'waiting', truth: null, note: '', created: '2027-01-01T10:00:00Z', decided: null, miss: 90, check: 3 })
let me: User | null, sent: [string, string, unknown][], queue: Case[]

beforeEach(() => {
  me = user; sent = []; queue = [one(1, 0.4), one(2, 0.2)]
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} }); window.scrollTo = () => undefined
  vi.stubGlobal('fetch', async (url: string, o: RequestInit = {}) => {
    const method = o.method ?? 'GET', body = typeof o.body === 'string' ? JSON.parse(o.body) : undefined, reply = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
    if (method !== 'GET') { sent.push([method, url, body]); expect((o.headers as Record<string, string>)['X-RareCatch']).toBe('1') }
    if (url === '/api/me') return reply({ user: me })
    if (url === '/api/showcase') return reply(show)
    if (url === '/api/auth/login') return reply({ detail: 'Email or password is not correct.' }, 401)
    if (url === '/api/auth/guest') { me = { ...user, guest: true }; return reply({ user: me }) }
    if (url === '/api/samples') return reply([{ id: 'parts', title: 'Faulty parts', about: 'Which machine parts will have a defect?', rows: 40000, base: 0.011, source: 'Invented', miss: 90, check: 3 }])
    if (url === '/api/datasets/sample/parts') return reply({ id: 'd1', name: 'parts', rows: 40000, columns: [{ name: 'line', kind: 'text', unique: 4, missing: 0, values: [{ value: 'A', count: 20000, share: 0.5 }, { value: 'B', count: 20000, share: 0.5 }] }, { name: 'defect', kind: 'text', unique: 2, missing: 0, values: [{ value: 'No', count: 39548, share: 0.989 }, { value: 'Yes', count: 452, share: 0.0113 }] }], preview: [['A', 'No']], suggested: { target: 'defect', rare: 'Yes', time: null } }, 201)
    if (url === '/api/projects') return method === 'POST' ? reply({ ...project, status: 'running' }, 201) : reply([project])
    if (url === '/api/projects/p1') return reply(full)
    if (url.endsWith('/policy')) return reply(project)
    if (url.endsWith('/batches')) return reply([])
    if (url === '/api/overview') return reply({ projects: [project], saved: 660, days: [], totals: live, urgent: queue })
    if (url.startsWith('/api/cases?')) return reply({ total: queue.length, cases: queue })
    if (url.startsWith('/api/cases/')) { const c = queue.find((x) => url.endsWith(`/${x.id}`))!; queue = queue.filter((x) => x !== c); return reply({ ...c, status: body.answer, truth: true }) }
    return reply({ detail: 'Not found' }, 404)
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)

test('the browser finds the same line as the server', () => {
  for (const s of Object.values(show)) {
    const i = cheapest(s.result, s.result.costs), o = outcome(s.result, i, s.result.costs), p = pickOf(s.result)
    expect(o.threshold).toBeCloseTo(s.result.threshold, 9)
    if (p.repeats === 1) { expect(o.tp).toBe(p.tuned.tp); expect(o.fp).toBe(p.tuned.fp); expect(o.saved).toBeCloseTo(p.tuned.saved, 9) }
  }
  expect(cheapest(r, { miss: 1, check: 2, most: null })).toBe(-1)
  const few = outcome(r, cheapest(r, { ...r.costs, most: 0.01 }), r.costs)
  expect(r.sim.tv[few.i] + r.sim.fv[few.i]).toBeLessThanOrEqual(0.01 * r.parts[1].rows)
  expect(r.sim.t[stepAt(r, r.threshold)]).toBeCloseTo(r.threshold, 9)
})

test('public page: the line moves with buttons and keys', async () => {
  me = null; open('/')
  const s = await screen.findByRole('slider', { name: 'Threshold' }), c = show.complaints.result
  await userEvent.click(screen.getByRole('button', { name: 'Say no to all' }))
  expect(s.getAttribute('aria-valuetext')).toContain('0 of 575 caught')
  await userEvent.click(screen.getByRole('button', { name: 'Cheapest' }))
  const at = Number(s.getAttribute('aria-valuenow')); expect(at).toBeCloseTo(c.threshold * 100, 1)
  fireEvent.keyDown(s, { key: 'ArrowRight' }); expect(Number(s.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(at)
  await userEvent.click(screen.getByRole('button', { name: 'Card fraud' })); expect(screen.getByText('Which card payments are fraud?')).toBeTruthy()
})

test('sign-in shows the problem, and guests can enter', async () => {
  me = null; open('/app/queue')
  await screen.findByRole('heading', { name: 'Welcome back' })
  await userEvent.type(screen.getByLabelText('Email'), 'a@b.co'); await userEvent.type(screen.getByLabelText('Password'), 'x'); await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect((await screen.findByRole('alert')).textContent).toContain('not correct')
  await userEvent.click(screen.getByRole('button', { name: /without an account/ })); await screen.findByRole('heading', { name: 'Review queue' })
})

test('a new project sends the choices', async () => {
  open('/app/new?sample=parts')
  const go = await screen.findByRole('button', { name: /Compare 20/ })
  await userEvent.click(screen.getByRole('button', { name: 'line' }))
  await userEvent.click(go)
  expect(sent.find(([, u]) => u === '/api/projects')![2]).toEqual({ dataset_id: 'd1', name: 'Faulty parts', target: 'defect', rare: 'Yes', time: null, leave: ['line'], miss: 90, check: 3, most: null })
})

test('recommendation, strategies, and threshold', async () => {
  open('/app/projects/p1')
  await screen.findByRole('heading', { name: 'Leave the data as it is, and move the threshold' })
  const tabs = screen.getByRole('navigation', { name: 'Project' })
  await userEvent.click(within(tabs).getByRole('link', { name: 'Strategies' }))
  await userEvent.click(screen.getByRole('button', { name: /Logistic regression, undersampling, threshold 50%/ })); expect(screen.getByText(/The difference is real/)).toBeTruthy()
  await userEvent.click(within(tabs).getByRole('link', { name: 'Threshold' }))
  const save = screen.getByRole('button', { name: 'In use' }); expect((save as HTMLButtonElement).disabled).toBe(true)
  const miss = screen.getByLabelText('One missed case'); await userEvent.clear(miss); await userEvent.type(miss, '30')
  await userEvent.click(screen.getByRole('button', { name: 'Use this line for new cases' }))
  const p = sent.find(([, u]) => u.endsWith('/policy'))![2] as { miss: number; threshold: number }; expect(p.miss).toBe(30); expect(p.threshold).toBeGreaterThan(r.threshold)
})

test('live numbers compare the promise with the decisions', async () => {
  open('/app/projects/p1/live')
  expect(await screen.findByText(/Their chances promised 38%/)).toBeTruthy(); expect(screen.getByText(/This fits/)).toBeTruthy()
})

test('the queue works with the keyboard', async () => {
  open('/app/queue')
  await screen.findByRole('heading', { name: '40% chance' })
  await userEvent.keyboard('c'); await screen.findByRole('heading', { name: '20% chance' }); expect(screen.getByText('Right. The table agrees.')).toBeTruthy()
  await userEvent.keyboard('f'); await screen.findByRole('heading', { name: 'Nothing is waiting' })
  expect(sent.filter(([, u]) => u.startsWith('/api/cases/')).map(([, , b]) => (b as { answer: string }).answer)).toEqual(['caught', 'false'])
})

test('overview, playbook, memo, and account open', async () => {
  for (const [path, text] of [['/app', /Saad$/], ['/app/projects', 'Projects'], ['/app/playbook', 'Playbook'], ['/app/projects/p1/memo', /how to catch/], ['/app/account', 'Account']] as const) { open(path); expect(await screen.findByRole('heading', { level: 1, name: text })).toBeTruthy(); cleanup() }
})
