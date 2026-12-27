import { useEffect, useState, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeSanitize from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import { resolveWorkoutLink, type WorkoutLinkSelection } from '../api'
import { resolveAssetUrl } from '../resolveAssetUrl'
import ErgDataLink from './ErgDataLink'

interface WorkoutCodes {
  planCode: string
  blockCode: string
  workoutCode: string
}

const pendingLookups = new Map<string, Promise<WorkoutLinkSelection | null>>()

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

function WorkoutDescriptionLink({ href, children }: { href?: string; children?: ReactNode }) {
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
