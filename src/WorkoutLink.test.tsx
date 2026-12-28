import { render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WorkoutLink from './WorkoutLink'
import * as api from './api'

vi.mock('./api')

const selection = { plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: null }
const workout = {
  id: 'w1', block_id: 'b1', wk_type: 'ERG', workout_code: 'Warmup',
  week_commencing: null, description: 'Easy rowing first', sort_order: 1,
  level: 'L4', ergdata_url: null, has_intervals: true,
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(api.resolveWorkoutLink).mockResolvedValue(selection)
  vi.mocked(api.fetchPlans).mockResolvedValue([
    { id: 'p1', plan_code: 'P 1', title: 'Other Workouts', description: null, start_date: null, end_date: null, published: true },
  ])
  vi.mocked(api.fetchBlocks).mockResolvedValue([
    { id: 'b1', plan_id: 'p1', block_code: 'B&B', title: 'Warmups', description: null, start_date: null, end_date: null },
  ])
  vi.mocked(api.fetchWorkouts).mockResolvedValue([
    workout,
    { ...workout, id: 'w2', workout_code: 'Other Workout' },
  ])
  vi.mocked(api.fetchIntervals).mockResolvedValue([{
    id: 'i1', workout_id: 'w1', interval_code: 'I1', interval_order: 1, repeat_count: 1,
    work_kind: 'time', work_value: 120, spm: 18, recovery_kind: null, recovery_value: null,
    target_mode: null, target_value: null,
  }])
})

afterEach(() => {
  vi.resetAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('workout links', () => {
  it('opens the linked workout directly with its intervals and a link to the plan', async () => {
    window.history.replaceState(null, '', '/?plan_code=P%201&block_code=B%26B&workout_code=Warmup')
    vi.mocked(api.fetchWorkouts).mockResolvedValue([
      { ...workout, week_commencing: '2026-09-28' },
      { ...workout, id: 'w2', workout_code: 'Other Workout' },
    ])
    render(<WorkoutLink />)

    expect(await screen.findByRole('heading', { name: 'Warmup' })).toBeInTheDocument()
    expect(screen.getByText('Easy rowing first')).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Intervals' })
    expect(await within(table).findByText('2:00min')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send workout to PM5' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View in plan' })).toHaveAttribute(
      'href', '/?planId=p1&blockId=b1&workoutId=w1&week=all',
    )
    expect(screen.queryByText(/^Intensity:/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Week commencing/)).not.toBeInTheDocument()
    expect(screen.queryByText('Other Workouts / Warmups')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Target paces')).not.toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: /^Estimated 2K Time/ })).toHaveLength(1)
    expect(within(screen.getByRole('region', { name: 'PM5 connection' }))
      .getByRole('group', { name: /^Estimated 2K Time/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Open Warmup in ErgData' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Plans' })).not.toBeInTheDocument()
    expect(screen.queryByText('Other Workout')).not.toBeInTheDocument()
    expect(api.resolveWorkoutLink).toHaveBeenCalledWith('P 1', 'B&B', 'Warmup')
    expect(api.fetchIntervals).toHaveBeenCalledTimes(1)
    expect(api.fetchIntervals).toHaveBeenCalledWith('w1')
    expect(window.location.search).toBe('?plan_code=P%201&block_code=B%26B&workout_code=Warmup')
  })

  it('uses the workout browser ErgData icon when a link is available', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.fetchWorkouts).mockResolvedValue([{ ...workout, ergdata_url: 'https://example.com/ergdata' }])
    render(<WorkoutLink />)

    const link = await screen.findByRole('link', { name: 'Open Warmup in ErgData' })
    expect(link).toHaveAttribute('href', 'https://example.com/ergdata')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.querySelector('img')).toHaveAttribute('src', '/ic_launcher_round.png')
    expect(link.textContent).toBe('')
  })

  it('shows ErgData icons for workout links in the focused description', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.fetchWorkouts).mockResolvedValue([{
      ...workout, description: 'Do [Drill](/?plan_code=P&block_code=B&workout_code=Drill) first.',
    }])
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue({ ...selection, ergdata_url: 'https://example.com/drill' })
    render(<WorkoutLink />)

    const icon = await screen.findByRole('link', { name: 'Open Drill in ErgData' })
    expect(icon).toHaveAttribute('href', 'https://example.com/drill')
  })

  it.each([
    '/?plan_code=P&block_code=B',
    '/?plan_code=P&plan_code=other&block_code=B&workout_code=W',
  ])('rejects incomplete or ambiguous links', async (url) => {
    window.history.replaceState(null, '', url)
    render(<WorkoutLink />)
    expect(screen.getByRole('alert')).toHaveTextContent('must include a plan code')
    expect(api.resolveWorkoutLink).not.toHaveBeenCalled()
  })

  it('reports a missing or unpublished workout', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue(null)
    render(<WorkoutLink />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Workout not found or not published.')
    expect(screen.getByRole('link', { name: 'Back to plans' })).toHaveAttribute('href', '/')
  })

  it('reports lookup errors', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.resolveWorkoutLink).mockRejectedValue(new Error('Network failed'))
    render(<WorkoutLink />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Network failed')
  })

  it('reports an error if loading the resolved workout fails', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.fetchWorkouts).mockRejectedValue(new Error('Could not load workouts'))
    render(<WorkoutLink />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load workouts')
  })

  it('does not present failed interval loading as an empty workout', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.fetchIntervals).mockRejectedValue(new Error('Could not load intervals'))
    render(<WorkoutLink />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load intervals')
    expect(screen.queryByText('No intervals in this workout.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send workout to PM5' })).not.toBeInTheDocument()
  })

  it('handles a workout removed after its link was resolved', async () => {
    window.history.replaceState(null, '', '/?plan_code=P&block_code=B&workout_code=W')
    vi.mocked(api.fetchWorkouts).mockResolvedValue([])
    render(<WorkoutLink />)
    expect(await screen.findByText('Workout not found.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View in plan' })).toBeInTheDocument()
  })
})
