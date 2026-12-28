export interface Plan {
  id: string
  plan_code: string
  title: string
  description: string | null
  start_date: string | null
  end_date: string | null
  published: boolean
}

export interface Block {
  id: string
  plan_id: string
  block_code: string
  title: string
  description: string | null
  start_date: string | null
  end_date: string | null
}

export interface AdminBlock extends Block {
  published: boolean
}

export type PlanInput = Omit<Plan, 'id'>
export type BlockInput = Omit<AdminBlock, 'id'>

export interface Workout {
  id: string
  block_id: string
  wk_type: string | null
  workout_code: string
  week_commencing: string | null
  description: string | null
  sort_order: number | null
  level: string | null
  ergdata_url: string | null
  has_intervals?: boolean
}

export interface Interval {
  id: string
  workout_id: string
  interval_code: string
  interval_order: number
  repeat_count: number
  work_kind: string | null
  work_value: number | null
  spm: number | null
  recovery_kind: string | null
  recovery_value: number | null
  target_mode: string | null
  target_value: number | null
}

export interface OtwWorkout {
  id: string
  workout_code: string
  description: string | null
  plan_title: string
  block_title: string
  block_code: string
  intervals: Interval[]
}

export type DrillCategory = 'ergo' | 'on-the-water'
export interface Drill {
  drill_code: string
  category: DrillCategory
  title: string
  description: string
  video_url: string
  sort_order: number
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000'

export async function adminRequest<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/admin${path}`, {
    ...options,
    headers: { ...options.headers, 'X-Import-Token': token },
  })
  if (!response.ok) {
    const body = await response.json() as { error?: string }
    throw new Error(body.error ?? `Admin request failed (${response.status}).`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export type StravaConnection = { connected: false } | { connected: true; athleteId: string; athleteName: string | null }
export interface StravaUpload {
  status: 'sending' | 'processing' | 'uploaded' | 'failed' | 'uncertain'
  upload_id?: string | null
  activity_id?: string | null
  error?: string | null
}

async function stravaRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, credentials: 'include' })
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string }
    throw new Error(body.error ?? `Strava request failed (${response.status}).`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const stravaLoginUrl = `${API_BASE_URL}/auth/strava/login`
export function getStravaConnection(): Promise<StravaConnection> {
  return stravaRequest('/api/strava/status')
}
export function disconnectStrava(): Promise<void> {
  return stravaRequest('/api/strava/connection', { method: 'DELETE' })
}
export function submitStravaUpload(sessionId: string, athleteId: string, data: Uint8Array, retry = false): Promise<StravaUpload> {
  const buffer = new ArrayBuffer(data.byteLength)
  new Uint8Array(buffer).set(data)
  return stravaRequest(`/api/strava/uploads/${encodeURIComponent(sessionId)}${retry ? '?retry=true' : ''}`, {
    method: 'POST', headers: { 'Content-Type': 'application/vnd.ant.fit', 'X-Strava-Athlete-Id': athleteId }, body: buffer,
  })
}
export function getStravaUpload(sessionId: string): Promise<StravaUpload> {
  return stravaRequest(`/api/strava/uploads/${encodeURIComponent(sessionId)}`)
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`)
  if (!response.ok) {
    throw new Error(`Request to ${path} failed with status ${response.status}`)
  }
  return response.json() as Promise<T>
}

export function fetchDrills(category: DrillCategory): Promise<Drill[]> {
  return getJson(`/api/drills?category=${encodeURIComponent(category)}`)
}

export async function fetchDrill(code: string): Promise<Drill | null> {
  const response = await fetch(`${API_BASE_URL}/api/drills/${encodeURIComponent(code)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Failed to fetch drill (${response.status}).`)
  return response.json() as Promise<Drill>
}

function validDate(value: unknown): value is string | null {
  if (value === null) return true
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function validDateRange(record: { start_date: string | null; end_date: string | null }): boolean {
  return validDate(record.start_date) && validDate(record.end_date)
    && (!record.start_date || !record.end_date || record.start_date <= record.end_date)
}

export async function fetchPlans(): Promise<Plan[]> {
  const plans = await getJson<Plan[]>('/api/plans')
  if (plans.some((plan) => !validDateRange(plan))) {
    throw new Error('Plan dates are unavailable or invalid. Reload the page or update the API.')
  }
  return plans
}

export async function fetchBlocks(planId: string): Promise<Block[]> {
  const blocks = await getJson<Block[]>(`/api/blocks?plan_id=${encodeURIComponent(planId)}`)
  if (blocks.some((block) => !validDateRange(block))) {
    throw new Error('Block dates are unavailable or invalid. Reload the page or update the API.')
  }
  return blocks
}

export function fetchWorkouts(blockId: string): Promise<Workout[]> {
  return getJson(`/api/workouts?block_id=${encodeURIComponent(blockId)}`)
}

export function fetchIntervals(workoutId: string): Promise<Interval[]> {
  return getJson(`/api/intervals?workout_id=${encodeURIComponent(workoutId)}`)
}

export function fetchOtwWorkouts(): Promise<OtwWorkout[]> {
  return getJson('/api/otw/workouts')
}

export interface WorkoutLinkSelection {
  plan_id: string
  block_id: string
  workout_id: string
  ergdata_url: string | null
}

export async function resolveWorkoutLink(planCode: string, blockCode: string, workoutCode: string): Promise<WorkoutLinkSelection | null> {
  const params = new URLSearchParams({ plan_code: planCode, block_code: blockCode, workout_code: workoutCode })
  const response = await fetch(`${API_BASE_URL}/api/workout-link?${params}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Failed to resolve workout link (${response.status}).`)
  return response.json() as Promise<WorkoutLinkSelection>
}
