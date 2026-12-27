import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WorkoutLink from './WorkoutLink'
import * as api from './api'

vi.mock('./api')

afterEach(() => {
  vi.resetAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('workout links', () => {
  it('resolves encoded codes and opens the selected workout in all weeks', async () => {
    window.history.replaceState(null, '', '/?plan_code=P%201&block_code=B%26B&workout_code=Warmup')
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue({ plan_id: 'p1', block_id: 'b1', workout_id: 'w1' })
    const navigate = vi.fn()

    render(<WorkoutLink navigate={navigate} />)

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/?planId=p1&blockId=b1&workoutId=w1&week=all'))
    expect(api.resolveWorkoutLink).toHaveBeenCalledWith('P 1', 'B&B', 'Warmup')
  })

  it.each([
    '/?plan_code=P&block_code=B',
    '/?plan_code=P&plan_code=other&block_code=B&workout_code=W',
  ])('rejects incomplete or ambiguous links', async (url) => {
    window.history.replaceState(null, '', url)
    render(<WorkoutLink navigate={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('must include a plan code')
    expect(api.resolveWorkoutLink).not.toHaveBeenCalled()
  })

  it('reports a missing or unpublished workout', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue(null)
    const navigate = vi.fn()
    render(<WorkoutLink navigate={navigate} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Workout not found or not published.')
    expect(screen.getByRole('link', { name: 'Back to plans' })).toHaveAttribute('href', '/')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('reports lookup errors', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.resolveWorkoutLink).mockRejectedValue(new Error('Network failed'))
    render(<WorkoutLink navigate={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Network failed')
  })
})
