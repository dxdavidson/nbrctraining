import { useEffect, useState, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeSanitize from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import { fetchDrill, resolveWorkoutLink, type Drill, type WorkoutLinkSelection } from '../api'
import { resolveAssetUrl } from '../resolveAssetUrl'
import ErgDataLink from './ErgDataLink'

interface WorkoutCodes {
  planCode: string
  blockCode: string
  workoutCode: string
}

const pendingLookups = new Map<string, Promise<WorkoutLinkSelection | null>>()
const pendingDrillLookups = new Map<string, Promise<Drill | null>>()

function getWorkoutCodes(href: string | undefined): WorkoutCodes | null {
  const resolved = resolveAssetUrl(href)
  if (!resolved) return null

  let url: URL
  try {
    url = new URL(resolved, window.location.href)
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    return null
  }
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'
  const path = url.pathname.replace(/\/$/, '') || '/'
  if (url.origin !== window.location.origin || path !== basePath) return null

  const values = ['plan_code', 'block_code', 'workout_code'].map((name) => url.searchParams.getAll(name))
  if (values.some((value) => value.length !== 1 || !value[0].trim())) return null
  return { planCode: values[0][0], blockCode: values[1][0], workoutCode: values[2][0] }
}

function lookupWorkout({ planCode, blockCode, workoutCode }: WorkoutCodes) {
  const key = JSON.stringify([planCode, blockCode, workoutCode])
  const pending = pendingLookups.get(key)
  if (pending) return pending
  const lookup = resolveWorkoutLink(planCode, blockCode, workoutCode)
    .finally(() => pendingLookups.delete(key))
  pendingLookups.set(key, lookup)
  return lookup
}

function WorkoutReferenceIcon({ planCode, blockCode, workoutCode }: WorkoutCodes) {
  const [workout, setWorkout] = useState<WorkoutLinkSelection | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    lookupWorkout({ planCode, blockCode, workoutCode })
      .then((result) => {
        if (!active) return
        if (!result) {
          setError('Linked workout not found or not published.')
        } else if (typeof result.ergdata_url !== 'string' && result.ergdata_url !== null) {
          setError('ErgData information is unavailable.')
        } else {
          setWorkout(result)
        }
      })
      .catch((caughtError) => {
        if (active) setError(`Could not load ErgData link: ${caughtError instanceof Error ? caughtError.message : String(caughtError)}`)
      })
    return () => { active = false }
  }, [planCode, blockCode, workoutCode])

  if (error) return <span className="workout-reference-error" role="status"> ({error})</span>
  if (!workout?.ergdata_url) return null
  return (
    <span className="workout-reference-icon">
      <ErgDataLink workout={{ workout_code: workoutCode, ergdata_url: workout.ergdata_url }} />
    </span>
  )
}

function getDrillCode(href: string | undefined): string | null {
  const resolved = resolveAssetUrl(href)
  if (!resolved) return null
  let url: URL
  try {
    url = new URL(resolved, window.location.href)
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    return null
  }
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'
  const path = url.pathname.replace(/\/$/, '') || '/'
  if (url.origin !== window.location.origin || path !== basePath) return null
  const values = url.searchParams.getAll('drill_code')
  if (values.length !== 1 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(values[0])) return null
  return values[0]
}

function DrillReference({ code, href, children }: { code: string; href?: string; children?: ReactNode }) {
  const [drill, setDrill] = useState<Drill | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let lookup = pendingDrillLookups.get(code)
    if (!lookup) {
      lookup = fetchDrill(code).finally(() => pendingDrillLookups.delete(code))
      pendingDrillLookups.set(code, lookup)
    }
    lookup.then((result) => {
      if (!active) return
      if (!result) {
        setError('Linked drill not found.')
        return
      }
      let videoUrl: URL
      try {
        videoUrl = new URL(result.video_url)
      } catch {
        setError('Linked drill has an invalid video URL.')
        return
      }
      if (videoUrl.protocol !== 'https:' && videoUrl.protocol !== 'http:') {
        setError('Linked drill has an invalid video URL.')
        return
      }
      setDrill(result)
    }).catch((caughtError) => {
      if (active) setError(`Could not load drill: ${caughtError instanceof Error ? caughtError.message : String(caughtError)}`)
    })
    return () => { active = false }
  }, [code])

  return (
    <>
      <a href={resolveAssetUrl(href)} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
        {drill?.title ?? children}
      </a>
      {drill && (
        <span className="workout-reference-icon">
          <a href={drill.video_url} target="_blank" rel="noopener noreferrer" aria-label={`Play ${drill.title} video`}
            title="Play video" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="10" fill="currentColor" />
              <path d="M10 7v10l7-5z" fill="white" />
            </svg>
          </a>
        </span>
      )}
      {error && <span className="workout-reference-error" role="status"> ({error})</span>}
    </>
  )
}

function WorkoutDescriptionLink({ href, children }: { href?: string; children?: ReactNode }) {
  const drillCode = getDrillCode(href)
  if (drillCode) return <DrillReference key={drillCode} code={drillCode} href={href}>{children}</DrillReference>
  const codes = getWorkoutCodes(href)
  return (
    <>
      <a href={resolveAssetUrl(href)} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
        {children}
      </a>
      {codes && <WorkoutReferenceIcon key={JSON.stringify(codes)} {...codes} />}
    </>
  )
}

const components: Components = {
  a({ href, children }) {
    return (
      <a href={resolveAssetUrl(href)} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
        {children}
      </a>
    )
  },
  img({ src, alt }) {
    return <img src={resolveAssetUrl(src)} alt={alt ?? ''} loading="lazy" />
  },
}

const workoutComponents: Components = { ...components, a: WorkoutDescriptionLink }

interface MarkdownDescriptionProps {
  value: string | null
  className?: string
  workoutLinks?: boolean
}

const LIST_ITEM = /^(\s*(?:[-*+]|\d+[.)]))\s/

function normalizeMarkdown(value: string) {
  const lines = value.replace(/\\n/g, '\n').replace(/\r\n/g, '\n').split('\n')
  const result: string[] = []
  let inList = false
  for (const line of lines) {
    const isBlank = line.trim() === ''
    if (isBlank && inList) continue
    inList = LIST_ITEM.test(line)
    result.push(line)
  }
  return result.join('\n')
}

export default function MarkdownDescription({ value, className, workoutLinks = false }: MarkdownDescriptionProps) {
  if (!value?.trim()) return <>—</>

  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]} components={workoutLinks ? workoutComponents : components}>
        {normalizeMarkdown(value)}
      </ReactMarkdown>
    </div>
  )
}
