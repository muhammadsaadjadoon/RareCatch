export type Training = 'none' | 'weights' | 'under' | 'over' | 'smote'
export type ModelId = 'linear' | 'trees'
export interface User { id: number; name: string; email: string | null; role: string; avatar: string | null; guest: boolean; key: string | null; since: string }
export interface Counts { tp: number; fp: number; fn: number; tn: number; precision: number; recall: number; f1: number; f2: number; accuracy: number; mcc: number; flagged: number; cost: number; saved: number; low: number; high: number; threshold: number }
export interface Curve { t: number[]; tv: number[]; fv: number[]; ts: number[]; fs: number[] }
export interface Gain { gain: number; low: number; high: number }
export interface Bin { said: number; real: number; n: number }
export interface Row {
  id: string; model: ModelId; training: Training; scores: { pr_auc: number; roc_auc: number; brier: number; mean: number }; seconds: number; rows: number; repeats: number
  fixed: { mean: number; brier: number }; curve: Curve; reliability: Bin[]; reliability_fixed: Bin[]; half: Counts; tuned: Counts; tuning_cost: number; equal: boolean; against: { half: Gain; tuned: Gain }
}
export interface Part { name: string; rows: number; rare: number; from?: string; to?: string }
export interface Result {
  target: string; rare: string; time: string | null; by_time: boolean; parts: Part[]; base: number; test_base: number; inputs: number; costs: Costs; nothing: number; rows: Row[]; pick: string; leader: string
  threshold: number; drivers: { name: string; drop: number }[]; hist: { edges: number[]; rare: number[]; rest: number[] }; sim: Curve; notes: string[]
}
export interface Costs { miss: number; check: number; most: number | null }
export interface Policy extends Costs { threshold: number }
export interface Live { checked_rows: number; flagged: number; waiting: number; caught: number; false: number; promised: number }
export interface Summary { rows: number; base: number; rare: string; target: string; pick: string; recall: number; precision: number; flagged: number; saved: number; before: number; before_recall: number }
export interface Project {
  id: string; name: string; file: string; status: 'running' | 'done' | 'failed'; progress: number; step: string; summary: Summary | null; policy: Policy | null; live: Live; created: string
}
export interface FullProject extends Project { setup: { target: string; rare: string; time: string | null; leave: string[] } & Costs; result: Result | null }
export interface Column { name: string; kind: 'date' | 'text' | 'number'; unique: number; missing: number; values: { value: string; count: number; share: number }[] }
export interface Dataset { id: string; name: string; rows: number; columns: Column[]; preview: (string | null)[][]; suggested: { target: string | null; rare: string | null; time: string | null } }
export interface Sample { id: string; title: string; about: string; rows: number; base: number; source: string; miss: number; check: number }
export interface Reason { column: string; value: string | number | null; lift: number }
export type Status = 'waiting' | 'caught' | 'false'
export interface Case {
  id: number; project_id: string; project: string; batch_id: number; row: number; values: Record<string, string | number | null>; chance: number; reasons: Reason[]; status: Status; truth: boolean | null
  note: string; created: string; decided: string | null; miss: number; check: number
}
export interface Batch { id: number; source: 'file' | 'example' | 'form' | 'api'; name: string; rows: number; flagged: number; created: string }
export interface Overview { projects: Project[]; saved: number; days: { day: string; caught: number; false: number }[]; totals: Live; urgent: Case[] }
export interface Field { name: string; kind: 'number' | 'text'; value: string | number; options: string[] }
export interface Show { title: string; about: string; source: string; result: Result; perfect?: { saved: number; recall: number } }
export type Showcase = Record<'complaints' | 'cards' | 'parts', Show>

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response
  const form = body instanceof FormData
  try {
    r = await fetch(path, { method, credentials: 'same-origin', headers: { 'X-RareCatch': '1', ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined })
  } catch { throw new ApiError('RareCatch is not answering. Check that the program is still running.', 0) }
  if (r.status === 204) return undefined as T
  const data = await r.json().catch(() => null)
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith('/api/auth')) window.dispatchEvent(new Event('rarecatch-signed-out'))
    const d = data?.detail
    throw new ApiError(typeof d === 'string' ? d : Array.isArray(d) ? String(d[0]?.msg ?? '').replace(/^Value error, /, '') || 'Check your entries.' : 'Something went wrong. Try again.', r.status)
  }
  return data as T
}
const file = (f: File) => { const d = new FormData(); d.append('file', f); return d }

export const api = {
  me: () => call<{ user: User | null }>('/api/me'),
  register: (b: { name: string; email: string; password: string }) => call<{ user: User }>('/api/auth/register', 'POST', b),
  login: (b: { email: string; password: string }) => call<{ user: User }>('/api/auth/login', 'POST', b),
  guest: () => call<{ user: User }>('/api/auth/guest', 'POST'),
  logout: () => call<void>('/api/auth/logout', 'POST'),
  profile: (b: { name?: string; role?: string; avatar?: string }) => call<{ user: User }>('/api/me', 'PATCH', b),
  password: (b: { current: string; new: string }) => call<void>('/api/me/password', 'POST', b),
  remove: (password: string) => call<void>('/api/me/delete', 'POST', { password }),
  key: () => call<{ key: string; user: User }>('/api/me/key', 'POST'),
  dropKey: () => call<{ user: User }>('/api/me/key', 'DELETE'),
  showcase: () => call<Showcase>('/api/showcase'),
  samples: () => call<Sample[]>('/api/samples'),
  sample: (id: string) => call<Dataset>(`/api/datasets/sample/${id}`, 'POST'),
  upload: (f: File) => call<Dataset>('/api/datasets', 'POST', file(f)),
  projects: () => call<Project[]>('/api/projects'),
  project: (id: string) => call<FullProject>(`/api/projects/${id}`),
  create: (b: { dataset_id: string; name: string; target: string; rare: string; time: string | null; leave: string[] } & Costs) => call<Project>('/api/projects', 'POST', b),
  rename: (id: string, name: string) => call<Project>(`/api/projects/${id}`, 'PATCH', { name }),
  policy: (id: string, b: Costs & { threshold?: number }) => call<Project>(`/api/projects/${id}/policy`, 'PUT', b),
  rerun: (id: string) => call<Project>(`/api/projects/${id}/rerun`, 'POST'),
  deleteProject: (id: string) => call<void>(`/api/projects/${id}`, 'DELETE'),
  overview: () => call<Overview>('/api/overview'),
  batches: (id: string) => call<Batch[]>(`/api/projects/${id}/batches`),
  example: (id: string) => call<Batch>(`/api/projects/${id}/example`, 'POST'),
  score: (id: string, f: File) => call<Batch>(`/api/projects/${id}/score`, 'POST', file(f)),
  form: (id: string) => call<Field[]>(`/api/projects/${id}/form`),
  one: (id: string, values: Record<string, string | number | null>) => call<{ chance: number; threshold: number; flagged: boolean; case_id: number | null; reasons: Reason[] }>(`/api/projects/${id}/one`, 'POST', { values }),
  cases: (q: { status: string; project?: string; skip?: number }) => call<{ total: number; cases: Case[] }>(`/api/cases?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))}`),
  decide: (id: number, answer: Status, note?: string) => call<Case>(`/api/cases/${id}`, 'POST', { answer, note }),
}

/* Words and numbers ------------------------------------------------------- */
export const TRAININGS: Record<Training, { name: string; what: string }> = {
  none: { name: 'As it is', what: 'Nothing is changed. The model learns from the real mix.' },
  weights: { name: 'Class weights', what: 'Mistakes on rare rows count more during training.' },
  under: { name: 'Undersampling', what: 'Most normal rows are thrown away until both classes are equal.' },
  over: { name: 'Oversampling', what: 'Rare rows are repeated until both classes are equal.' },
  smote: { name: 'SMOTE', what: 'New rare rows are made up between real ones.' },
}
export const ORDER = Object.keys(TRAININGS) as Training[]
export const MODELS: Record<ModelId, string> = { linear: 'Logistic regression', trees: 'Boosted trees' }
export const num = (v: number, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
export const pct = (v: number, d = 0) => `${num(v * 100, d)}%`
/** Small shares need more digits. */
export const fine = (v: number) => pct(v, v >= 0.1 ? 0 : v >= 0.01 ? 1 : 2)
export const label = (r: Row) => `${MODELS[r.model]}, ${TRAININGS[r.training].name.toLowerCase().replace('smote', 'SMOTE')}`
export const rareWord = (target: string, rare: string) => (/^(1|yes|true|y)$/i.test(rare) ? target.replaceAll('_', ' ') : rare)
export const day = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export function ago(s: string) {
  const m = (Date.now() - new Date(s).getTime()) / 60000
  return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : day(s)
}

/* The rule, calculated in the browser so that every change answers at once --- */
export interface Outcome { i: number; threshold: number; tp: number; fp: number; fn: number; recall: number; precision: number; flagged: number; cost: number; saved: number; accuracy: number }
export function outcome(r: Result, i: number, c: Costs): Outcome {
  const t = r.parts[2], tp = i < 0 ? 0 : r.sim.ts[i], fp = i < 0 ? 0 : r.sim.fs[i], fn = t.rare - tp, cost = c.miss * fn + c.check * (tp + fp)
  return { i, threshold: i < 0 ? 1 : r.sim.t[i], tp, fp, fn, recall: tp / t.rare, precision: tp + fp ? tp / (tp + fp) : 0, flagged: (tp + fp) / t.rows, cost, saved: 1 - cost / (c.miss * t.rare), accuracy: (t.rows - fp - fn) / t.rows }
}
/** The cheapest step on the tuning rows. -1 means: checking is never worth it. */
export function cheapest(r: Result, c: Costs): number {
  const t = r.parts[1]
  let best = c.miss * t.rare, at = -1
  r.sim.t.forEach((_, i) => {
    const n = r.sim.tv[i] + r.sim.fv[i], cost = c.miss * (t.rare - r.sim.tv[i]) + c.check * n
    if ((c.most === null || n <= c.most * t.rows) && cost < best) { best = cost; at = i }
  })
  return at
}
/** The step whose threshold is closest to a chance. Steps run from strict to loose. */
export function stepAt(r: Result, chance: number): number {
  const lg = (p: number) => Math.log(Math.min(0.99999, Math.max(1e-7, p)) / (1 - Math.min(0.99999, Math.max(1e-7, p))))
  if (chance > r.sim.t[0]) return -1
  let at = 0
  r.sim.t.forEach((t, i) => { if (Math.abs(lg(t) - lg(chance)) < Math.abs(lg(r.sim.t[at]) - lg(chance))) at = i })
  return at
}
/** Can the chances be taken at their word? Only when the average said is close to what happened. */
export function honesty(r: Result, p: Row): string {
  const said = p.training === 'none' ? p.scores.mean : p.fixed.mean, k = r.test_base / said
  return k > 0.7 && k < 1.4 ? `Its chances can be taken at their word: ${fine(said)} on average, really ${fine(r.test_base)}.`
    : `It says ${fine(said)} on average, but in the test ${fine(r.test_base)} were rare. Rare cases became ${k > 1 ? 'more' : 'less'} frequent than in the past, so train again when newer data is there.`
}
export const pickOf = (r: Result) => r.rows.find((x) => x.id === r.pick)!
