import { useEffect, useState } from 'react'
import { resolveWorkoutLink, type WorkoutLinkSelection } from './api'
import PlanBrowser from './PlanBrowser'

export default function WorkoutLink() {
  const [error, setError] = useState<string | null>(null)
  const [selection, setSelection] = useState<WorkoutLinkSelection | null>(null)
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
        setSelection(selection)
      })
      .catch((caughtError) => {
        if (active) setError(caughtError instanceof Error ? caughtError.message : String(caughtError))
      })
    return () => { active = false }
  }, [valid, planCode, blockCode, workoutCode])

  const message = valid ? error : 'Workout link must include a plan code, block code, and workout code.'

  return (
    <main>
      {message ? (
        <>
          <p role="alert">{message}</p>
          <a href={import.meta.env.BASE_URL}>Back to plans</a>
        </>
      ) : selection ? <PlanBrowser focusedSelection={selection} /> : <p>Opening workout...</p>}
    </main>
  )
}
