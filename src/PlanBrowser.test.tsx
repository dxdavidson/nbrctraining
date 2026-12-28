import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PlanBrowser from './PlanBrowser'
import * as api from './api'

vi.mock('./api')

const plan = { id: 'p1', plan_code: 'PC1', title: 'Plan One', description: null, start_date: null, end_date: null, published: true }
const block = { id: 'b1', plan_id: 'p1', block_code: 'BC1', title: 'Block One', description: null, start_date: null, end_date: null }
const workout = { id: 'w1', block_id: 'b1', wk_type: null, workout_code: 'WC1', week_commencing: null, description: null, sort_order: 1, level: null, ergdata_url: null, has_intervals: true }
const interval = {
  id: 'i1',
  workout_id: 'w1',
  interval_code: 'IC1',
  interval_order: 1,
  repeat_count: 1,
  work_kind: 'run',
  work_value: 400,
  spm: null,
  recovery_kind: 'walk',
  recovery_value: 60,
  target_mode: 'pace',
  target_value: 5,
}

function mockMatchMedia(matches: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  window.localStorage.clear()
  window.localStorage.setItem('nbrctraining.estimated2kTimeSeconds', String(7 * 60 + 30))
  vi.mocked(api.fetchPlans).mockResolvedValue([plan])
  vi.mocked(api.fetchBlocks).mockResolvedValue([block])
  vi.mocked(api.fetchWorkouts).mockResolvedValue([workout])
  vi.mocked(api.fetchIntervals).mockResolvedValue([interval])
  mockMatchMedia(false)
})

afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe('PlanBrowser drill-down (narrow layout)', () => {
  it('defaults to active plans and blocks, including future records, and can show past records', async () => {
    const dateAtOffset = (days: number) => {
      const date = new Date()
      date.setHours(12, 0, 0, 0)
      date.setDate(date.getDate() + days)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    }
    const today = dateAtOffset(0)
    vi.mocked(api.fetchPlans).mockResolvedValue([
      plan,
      { ...plan, id: 'expired', title: 'Past Plan', end_date: dateAtOffset(-1) },
      { ...plan, id: 'future', title: 'Future Plan', start_date: dateAtOffset(1), end_date: dateAtOffset(45) },
      { ...plan, id: 'boundary', title: 'Today Plan', start_date: today, end_date: today },
    ])
    vi.mocked(api.fetchBlocks).mockResolvedValue([
      block,
      { ...block, id: 'expired-block', title: 'Past Block', end_date: dateAtOffset(-1) },
      { ...block, id: 'future-block', title: 'Future Block', start_date: dateAtOffset(1), end_date: dateAtOffset(45) },
      { ...block, id: 'boundary-block', title: 'Today Block', start_date: today, end_date: today },
    ])
    const user = userEvent.setup()
    render(<PlanBrowser />)

    expect(screen.getByLabelText('Show')).toHaveValue('active')
    expect(screen.getByRole('option', { name: 'Active' })).toHaveValue('active')
    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    expect(await within(plansTable).findByText('Plan One')).toBeInTheDocument()
    expect(within(plansTable).getByText('Today Plan')).toBeInTheDocument()
    expect(within(plansTable).queryByText('Past Plan')).not.toBeInTheDocument()
    expect(within(plansTable).getByText('Future Plan')).toBeInTheDocument()
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    expect(await within(blocksTable).findByText('Block One')).toBeInTheDocument()
    expect(within(blocksTable).getByText('Today Block')).toBeInTheDocument()
    expect(within(blocksTable).queryByText('Past Block')).not.toBeInTheDocument()
    expect(within(blocksTable).getByText('Future Block')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Show'), 'all')
    expect(within(plansTable).getByText('Past Plan')).toBeInTheDocument()
    expect(within(plansTable).getByText('Future Plan')).toBeInTheDocument()
    expect(within(blocksTable).getByText('Past Block')).toBeInTheDocument()
    expect(within(blocksTable).getByText('Future Block')).toBeInTheDocument()
    expect(new URLSearchParams(window.location.search).get('period')).toBe('all')
  })

  it('keeps upcoming selections visible when switching to active and supports old current links', async () => {
    window.history.replaceState(null, '', '/?planId=p1&blockId=b1&workoutId=w1&week=all&period=current')
    vi.mocked(api.fetchPlans).mockResolvedValue([{ ...plan, start_date: '2999-01-01', end_date: '2999-12-31' }])
    vi.mocked(api.fetchBlocks).mockResolvedValue([{ ...block, start_date: '2999-01-01', end_date: '2999-12-31' }])
    const user = userEvent.setup()
    render(<PlanBrowser />)

    expect(await screen.findByRole('table', { name: 'Intervals' })).toBeInTheDocument()
    expect(screen.getByLabelText('Show')).toHaveValue('active')
    await user.selectOptions(screen.getByLabelText('Show'), 'all')
    await user.selectOptions(screen.getByLabelText('Show'), 'active')
    const params = new URLSearchParams(window.location.search)
    expect(params.get('period')).toBe('active')
    expect(params.get('planId')).toBe('p1')
    expect(params.get('blockId')).toBe('b1')
    expect(params.get('workoutId')).toBe('w1')
    expect(screen.getByRole('table', { name: 'Intervals' })).toBeInTheDocument()
  })

  it('keeps links to past workouts visible and clears hidden selections when switching to active', async () => {
    window.history.replaceState(null, '', '/?planId=p1&blockId=b1&workoutId=w1&week=all')
    vi.mocked(api.fetchPlans).mockResolvedValue([
      { ...plan, end_date: '2000-01-01' },
      { ...plan, id: 'current', title: 'Current Plan' },
    ])
    vi.mocked(api.fetchBlocks).mockResolvedValue([{ ...block, end_date: '2000-01-01' }])
    const user = userEvent.setup()
    render(<PlanBrowser />)

    expect(await screen.findByRole('table', { name: 'Intervals' })).toBeInTheDocument()
    expect(screen.getByLabelText('Show')).toHaveValue('all')
    await user.selectOptions(screen.getByLabelText('Show'), 'active')
    expect(screen.getByLabelText('Show')).toHaveValue('active')
    expect(screen.getByText('Current Plan')).toBeInTheDocument()
    expect(screen.queryByText('Plan One')).not.toBeInTheDocument()
    expect(new URLSearchParams(window.location.search).get('planId')).toBeNull()
    expect(screen.queryByRole('table', { name: 'Intervals' })).not.toBeInTheDocument()
  })

  it('explains an empty active list and lets users show past plans', async () => {
    vi.mocked(api.fetchPlans).mockResolvedValue([{ ...plan, end_date: '2000-01-01' }])
    const user = userEvent.setup()
    render(<PlanBrowser />)

    expect(await screen.findByText('No active plans. Select All to see other plans.')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Show'), 'all')
    expect(screen.getByText('Plan One')).toBeInTheDocument()
  })

  it('keeps an active plan selected when hiding its past block', async () => {
    window.history.replaceState(null, '', '/?planId=p1&blockId=b1&workoutId=w1&week=all')
    vi.mocked(api.fetchBlocks).mockResolvedValue([{ ...block, end_date: '2000-01-01' }])
    const user = userEvent.setup()
    render(<PlanBrowser />)

    expect(await screen.findByRole('table', { name: 'Intervals' })).toBeInTheDocument()
    expect(screen.getByLabelText('Show')).toHaveValue('all')
    await user.selectOptions(screen.getByLabelText('Show'), 'active')
    const params = new URLSearchParams(window.location.search)
    expect(params.get('planId')).toBe('p1')
    expect(params.get('blockId')).toBeNull()
    expect(within(screen.getByRole('table', { name: 'Plans' })).getByText('Plan One')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Intervals' })).not.toBeInTheDocument()
  })

  it('expires active plans after their end date at local midnight', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 1, 23, 59, 59))
    vi.mocked(api.fetchPlans).mockResolvedValue([
      { ...plan, end_date: '2026-01-01' },
      { ...plan, id: 'tomorrow', title: 'Tomorrow Plan', start_date: '2026-01-02' },
    ])
    render(<PlanBrowser />)
    await act(async () => {})

    expect(screen.getByText('Plan One')).toBeInTheDocument()
    expect(screen.getByText('Tomorrow Plan')).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(1100) })
    expect(screen.queryByText('Plan One')).not.toBeInTheDocument()
    expect(screen.getByText('Tomorrow Plan')).toBeInTheDocument()
  })

  it('shows the linked workout ErgData icon in a workout description without selecting the row', async () => {
    window.history.replaceState(null, '', '/?planId=p1&blockId=b1')
    vi.mocked(api.fetchWorkouts).mockResolvedValue([{
      ...workout,
      description: 'Do [Warmup](/?plan_code=P&block_code=B&workout_code=Warmup) first.',
    }])
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue({
      plan_id: 'p1', block_id: 'b1', workout_id: 'warmup', ergdata_url: 'https://example.com/warmup',
    })
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const icon = await screen.findByRole('link', { name: 'Open Warmup in ErgData' })
    expect(icon).toHaveAttribute('href', 'https://example.com/warmup')
    await user.click(icon)
    expect(new URLSearchParams(window.location.search).get('workoutId')).toBeNull()
  })

  it('does not select a workout when its ErgData icon is clicked', async () => {
    vi.mocked(api.fetchWorkouts).mockResolvedValue([{ ...workout, ergdata_url: 'https://example.com/ergdata' }])
    window.history.replaceState(null, '', '/?planId=p1&blockId=b1')
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const link = await screen.findByRole('link', { name: 'Open WC1 in ErgData' })
    expect(link.querySelector('img')).toHaveAttribute('src', '/ic_launcher_round.png')
    await user.click(link)
    expect(new URLSearchParams(window.location.search).get('workoutId')).toBeNull()
  })

  it('opens a linked workout even when its week is not current', async () => {
    window.history.replaceState(null, '', '/?planId=p1&blockId=b1&workoutId=w1&week=all')
    vi.mocked(api.fetchWorkouts).mockResolvedValue([
      { ...workout, week_commencing: '2000-01-03' },
      { ...workout, id: 'w2', workout_code: 'WC2', week_commencing: '2000-01-10' },
    ])

    render(<PlanBrowser />)

    const table = await screen.findByRole('table', { name: 'Workouts' })
    expect(await within(table).findByText('WC1')).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: 'Collapse WC1' })).toBeInTheDocument()
    expect(await screen.findByRole('table', { name: 'Intervals' })).toBeInTheDocument()
  })

  it('lists the current week once in the Week filter', async () => {
    vi.mocked(api.fetchWorkouts).mockResolvedValue([
      { ...workout, week_commencing: '2026-09-28' },
    ])

    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByText('Block One'))

    const weekPicker = await screen.findByLabelText('Week')
    expect(within(weekPicker).getAllByRole('option', { name: 'w/c 28 Sep 26' })).toHaveLength(1)
  })

  it('does not provide expansion controls for workouts without intervals', async () => {
    vi.mocked(api.fetchWorkouts).mockResolvedValue([
      { ...workout, id: 'otw1', wk_type: 'OTW', workout_code: 'W1_OTW1', has_intervals: undefined },
    ])

    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByText('Block One'))

    const workoutsTable = await screen.findByRole('table', { name: 'Workouts' })
    expect(within(workoutsTable).queryByRole('button', { name: 'Expand W1_OTW1' })).not.toBeInTheDocument()
    expect(within(workoutsTable).getByText('W1_OTW1').closest('tr')).toHaveClass('data-table-workout-otw')
    await user.click(within(workoutsTable).getByText('W1_OTW1'))
    expect(api.fetchIntervals).not.toHaveBeenCalled()
  })

  it('shows Plans first, then drills into Blocks, Workouts, Intervals on row selection', async () => {
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })

    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    expect(api.fetchBlocks).toHaveBeenCalledWith('p1')

    await user.click(within(blocksTable).getByText('Block One'))
    const workoutsTable = await screen.findByRole('table', { name: 'Workouts' })
    expect(api.fetchWorkouts).toHaveBeenCalledWith('b1')

    await user.click(within(workoutsTable).getByText('WC1'))
    expect(await screen.findByRole('table', { name: 'Intervals' })).toBeInTheDocument()
    expect(api.fetchIntervals).toHaveBeenCalledWith('w1')

    expect(new URLSearchParams(window.location.search).get('workoutId')).toBe('w1')
  })

  it.each([
    ['L2', 'pace'],
    ['L3', 'pace'],
    ['L1', 'spm'],
    ['L4', 'spm'],
    ['two_k_pace_multiplier', 'spm'],
    ['two_k_pace_offset_seconds', 'spm'],
    [null, 'spm'],
  ] as const)('bolds the %s focus column (%s) in the intervals table', async (targetMode, focus) => {
    vi.mocked(api.fetchIntervals).mockResolvedValue([{ ...interval, spm: 20, target_mode: targetMode }])
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByText('Block One'))
    const workoutsTable = await screen.findByRole('table', { name: 'Workouts' })
    await user.click(within(workoutsTable).getByText('WC1'))
    const intervalsTable = await screen.findByRole('table', { name: 'Intervals' })

    const spmCell = within(intervalsTable).getByText('20').closest('td')!
    const spmBold = spmCell.querySelector('strong') !== null
    expect(spmBold).toBe(focus === 'spm')
  })

  it('keeps parent tables visible while drilling down', async () => {
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByText('Block One'))
    expect(await screen.findByRole('table', { name: 'Workouts' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Plans' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Blocks' })).toBeInTheDocument()
  })

  it('requires an estimated 2K time before expanding a workout', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    window.localStorage.removeItem('nbrctraining.estimated2kTimeSeconds')
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByText('Block One'))
    const workoutsTable = await screen.findByRole('table', { name: 'Workouts' })
    await user.click(within(workoutsTable).getByText('WC1'))

    expect(alert).toHaveBeenCalledWith('Enter an estimated 2K time before viewing workout intervals.')
    expect(screen.queryByRole('table', { name: 'Intervals' })).not.toBeInTheDocument()
  })

  it('treats a zero-second 2K time as missing', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    window.localStorage.setItem('nbrctraining.estimated2kTimeSeconds', '0')
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByText('Block One'))
    const workoutsTable = await screen.findByRole('table', { name: 'Workouts' })
    await user.click(within(workoutsTable).getByText('WC1'))

    expect(alert).toHaveBeenCalledWith('Enter an estimated 2K time before viewing workout intervals.')
  })

  it('collapses an expanded plan, block, or workout with its disclosure button', async () => {
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByRole('button', { name: 'Expand Plan One' }))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByRole('button', { name: 'Expand Block One' }))
    const workoutsTable = await screen.findByRole('table', { name: 'Workouts' })
    await user.click(within(workoutsTable).getByRole('button', { name: 'Expand WC1' }))
    expect(await screen.findByRole('table', { name: 'Intervals' })).toBeInTheDocument()

    await user.click(within(workoutsTable).getByRole('button', { name: 'Collapse WC1' }))
    expect(screen.queryByRole('table', { name: 'Intervals' })).not.toBeInTheDocument()

    await user.click(within(blocksTable).getByRole('button', { name: 'Collapse Block One' }))
    expect(screen.queryByRole('table', { name: 'Workouts' })).not.toBeInTheDocument()

    await user.click(within(plansTable).getByRole('button', { name: 'Collapse Plan One' }))
    expect(screen.queryByRole('table', { name: 'Blocks' })).not.toBeInTheDocument()
  })

  it('restores the drill-down state from URL query params on load (deep link)', async () => {
    window.history.replaceState(null, '', '/?planId=p1&blockId=b1')
    render(<PlanBrowser />)

    expect(await screen.findByRole('table', { name: 'Workouts' })).toBeInTheDocument()
    expect(api.fetchBlocks).toHaveBeenCalledWith('p1')
    expect(api.fetchWorkouts).toHaveBeenCalledWith('b1')
  })

  it('preserves diagnostics when selecting a workout', async () => {
    window.history.replaceState(null, '', '/?diagnostics=1')
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    expect(new URLSearchParams(window.location.search).get('diagnostics')).toBe('1')
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByText('Block One'))
    expect(new URLSearchParams(window.location.search).get('diagnostics')).toBe('1')
    const workoutsTable = await screen.findByRole('table', { name: 'Workouts' })
    await user.click(within(workoutsTable).getByText('WC1'))

    expect(new URLSearchParams(window.location.search).get('diagnostics')).toBe('1')
    expect(await screen.findByRole('table', { name: 'Intervals' })).toBeInTheDocument()
  })

  it('only enables the plan description link when the plan has content', async () => {
    const describedPlan = { ...plan, description: '# Plan details' }
    vi.mocked(api.fetchPlans).mockResolvedValueOnce([describedPlan])
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    expect(within(plansTable).getByRole('link', { name: 'Plan Description' })).toHaveAttribute(
      'href',
      '/plans/p1?from=%2F'
    )
  })

  it('does not select a block when clicking a linked image in its description', async () => {
    vi.mocked(api.fetchBlocks).mockResolvedValueOnce([{ ...block, description: '[![PM5 Display](/thumb.jpg)](/full.jpg)' }])
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByRole('link'))

    expect(api.fetchWorkouts).not.toHaveBeenCalled()
    expect(new URLSearchParams(window.location.search).get('planId')).toBe('p1')
    expect(new URLSearchParams(window.location.search).get('blockId')).toBeNull()
  })

  it('shows repeat-aware work, rest, and total duration beneath the workout description', async () => {
    vi.mocked(api.fetchIntervals).mockResolvedValue([
      { ...interval, work_kind: 'time', work_value: 90, recovery_kind: 'time', recovery_value: 30, repeat_count: 2 },
    ])
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(plansTable).getByText('Plan One'))
    const blocksTable = await screen.findByRole('table', { name: 'Blocks' })
    await user.click(within(blocksTable).getByText('Block One'))

    expect(await screen.findByText('Work: 03:00 Rest: 01:00 Total: 04:00')).toBeInTheDocument()
  })
})

describe('PlanBrowser master-detail layout (wide screens)', () => {
  it('shows nested parent and child tables without a Back button', async () => {
    mockMatchMedia(true)
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const initialPlansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(initialPlansTable).getByText('Plan One'))

    expect(await screen.findByRole('table', { name: 'Plans' })).toBeInTheDocument()
    expect(await screen.findByRole('table', { name: 'Blocks' })).toBeInTheDocument()
    await user.click(within(screen.getByRole('table', { name: 'Blocks' })).getByText('Block One'))
    expect(screen.getByRole('table', { name: 'Blocks' })).toBeInTheDocument()
    expect(await screen.findByRole('table', { name: 'Workouts' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '← Back' })).not.toBeInTheDocument()
  })

  it('keeps the selected row highlighted in the master pane', async () => {
    mockMatchMedia(true)
    const user = userEvent.setup()
    render(<PlanBrowser />)

    const initialPlansTable = await screen.findByRole('table', { name: 'Plans' })
    await user.click(within(initialPlansTable).getByText('Plan One'))
    const plansTable = await screen.findByRole('table', { name: 'Plans' })
    const selectedRow = within(plansTable).getByText('Plan One').closest('tr')
    expect(selectedRow).toHaveAttribute('aria-selected', 'true')
  })
})
