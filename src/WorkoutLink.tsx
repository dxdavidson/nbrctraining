import { useEffect, useState } from 'react'
import { resolveWorkoutLink } from './api'

interface WorkoutLinkProps {
  navigate?: (url: string) => void
}

const navigateToWorkout = (url: string) => window.location.replace(url)

export default function WorkoutLink({ navigate = navigateToWorkout }: WorkoutLinkProps) {
  const [error, setError] = useState<string | null>(null)
  const params = new URLSearchParams(window.location.search)
  const names = ['plan_code', 'block_code', 'workout_code'] as const
  const values = names.map((name) => params.getAll(name))
  const valid = values.every((value) => value.length === 1 && value[0].trim())
  const [planCode, blockCode, workoutCode] = values.map((value) => value[0])

  useEffect(() => {
    if (!valid) return
    let active = true
    resolveWorkoutLink(planCode, blockCode, workoutCode)
      .then((selection) => {
        if (!active) return
        if (!selection) {
          setError('Workout not found or not published.')
          return
        }
        const query = new URLSearchParams({
          planId: selection.plan_id,
          blockId: selection.block_id,
          workoutId: selection.workout_id,
          week: 'all',
        })
        navigate(`${import.meta.env.BASE_URL}?${query}`)
      })
      .catch((caughtError) => {
        if (active) setError(caughtError instanceof Error ? caughtError.message : String(caughtError))
      })
    return () => { active = false }
  }, [valid, planCode, blockCode, workoutCode, navigate])

  const message = valid ? error : 'Workout link must include a plan code, block code, and workout code.'

  return (
    <main>
      {message ? <p role="alert">{message}</p> : <p>Opening workout...</p>}
      {message && <a href={import.meta.env.BASE_URL}>Back to plans</a>}
    </main>
  )
}
