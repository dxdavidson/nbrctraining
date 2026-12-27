import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import MarkdownDescription from './MarkdownDescription'
import * as api from '../api'

vi.mock('../api')

afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
  window.history.replaceState(null, '', '/')
})

describe('MarkdownDescription', () => {
  it('renders a workout code link in a description', () => {
    render(<MarkdownDescription value="Do [Warmup](/?plan_code=P&block_code=B&workout_code=W) first." />)
    expect(screen.getByRole('link', { name: 'Warmup' })).toHaveAttribute(
      'href', '/?plan_code=P&block_code=B&workout_code=W',
    )
  })

  it('adds the linked workout ErgData icon without changing the workout link', async () => {
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue({
      plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: 'https://example.com/ergdata',
    })
    render(
      <MarkdownDescription workoutLinks value="Do [Warmup](/?plan_code=P%201&block_code=B%26B&workout_code=W) first." />
    )

    const workoutLink = screen.getByRole('link', { name: 'Warmup' })
    const icon = await screen.findByRole('link', { name: 'Open W in ErgData' })
    expect(workoutLink).toHaveAttribute('href', '/?plan_code=P%201&block_code=B%26B&workout_code=W')
    expect(icon).toHaveAttribute('href', 'https://example.com/ergdata')
    expect(icon).toHaveAttribute('target', '_blank')
    expect(icon.querySelector('img')).toHaveAttribute('src', '/ic_launcher_round.png')
    expect(workoutLink.nextElementSibling).toContainElement(icon)
    expect(api.resolveWorkoutLink).toHaveBeenCalledWith('P 1', 'B&B', 'W')
  })

  it('does not show an icon when the linked workout has no ErgData URL', async () => {
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue({
      plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: null,
    })
    render(<MarkdownDescription workoutLinks value="[Warmup](/?plan_code=P&block_code=B&workout_code=W)" />)

    await waitFor(() => expect(api.resolveWorkoutLink).toHaveBeenCalledOnce())
    expect(screen.queryByRole('link', { name: 'Open W in ErgData' })).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('resolves workout links under a deployed base path', async () => {
    vi.stubEnv('BASE_URL', '/training/')
    window.history.replaceState(null, '', '/training/')
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue({
      plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: 'https://example.com/ergdata',
    })
    render(<MarkdownDescription workoutLinks value="[Warmup](/?plan_code=P&block_code=B&workout_code=W)" />)

    expect(await screen.findByRole('link', { name: 'Open W in ErgData' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Warmup' })).toHaveAttribute(
      'href', '/training/?plan_code=P&block_code=B&workout_code=W',
    )
  })

  it('recognizes an absolute link to the current app', async () => {
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue({
      plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: 'https://example.com/ergdata',
    })
    const url = `${window.location.origin}/?plan_code=P&block_code=B&workout_code=W`
    render(<MarkdownDescription workoutLinks value={`[Warmup](${url})`} />)

    expect(await screen.findByRole('link', { name: 'Open W in ErgData' })).toBeInTheDocument()
  })

  it('reports an unavailable workout or failed lookup without removing the original link', async () => {
    vi.mocked(api.resolveWorkoutLink).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('Network failed'))
    render(
      <MarkdownDescription workoutLinks value={'[One](/?plan_code=P&block_code=B&workout_code=W1) [Two](/?plan_code=P&block_code=B&workout_code=W2)'} />
    )

    expect(await screen.findByText(/Linked workout not found or not published/)).toBeInTheDocument()
    expect(await screen.findByText(/Could not load ErgData link: Network failed/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'One' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Two' })).toBeInTheDocument()
  })

  it('shares simultaneous lookups for the same workout', async () => {
    vi.mocked(api.resolveWorkoutLink).mockResolvedValue({
      plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: 'https://example.com/ergdata',
    })
    render(
      <MarkdownDescription workoutLinks value={'[One](/?plan_code=P&block_code=B&workout_code=W) [Two](/?plan_code=P&block_code=B&workout_code=W)'} />
    )

    expect(await screen.findAllByRole('link', { name: 'Open W in ErgData' })).toHaveLength(2)
    expect(api.resolveWorkoutLink).toHaveBeenCalledOnce()
  })

  it('does not look up ordinary, foreign-origin, or ambiguous links', () => {
    render(
      <MarkdownDescription workoutLinks value={'[Ordinary](/about) [Foreign](https://example.com/?plan_code=P&block_code=B&workout_code=W) [Other path](/about?plan_code=P&block_code=B&workout_code=W) [Ambiguous](/?plan_code=P&plan_code=Q&block_code=B&workout_code=W)'} />
    )
    expect(screen.getByRole('link', { name: 'Foreign' })).toHaveAttribute(
      'href', 'https://example.com/?plan_code=P&block_code=B&workout_code=W',
    )
    expect(api.resolveWorkoutLink).not.toHaveBeenCalled()
  })

  it('renders an em dash for empty values', () => {
    const { container } = render(<MarkdownDescription value={null} />)
    expect(container.textContent).toBe('—')
  })

  it('collapses blank lines between list items into a tight list', () => {
    const { container } = render(
      <MarkdownDescription value={'Intro:\n\n- one\n\n- two\n\n\n- three'} />
    )
    const list = container.querySelector('ul')
    expect(list).not.toBeNull()
    expect(list!.querySelectorAll('li')).toHaveLength(3)
    expect(list!.querySelectorAll('p')).toHaveLength(0)
  })

  it('converts literal backslash-n sequences to newlines', () => {
    const { container } = render(
      <MarkdownDescription value={'- one\\n- two'} />
    )
    expect(container.querySelectorAll('li')).toHaveLength(2)
  })

  it('keeps the blank line after a table so trailing text stays outside it', () => {
    const value = [
      'Header line:',
      '',
      '| Duration | SPM | Pace |',
      '| --- | --- | --- |',
      '| 2mins | **20** | 2K+20 |',
      '| 30s | 22 | **2K+15** |',
      '',
      'Trailing line after table.',
    ].join('\n')
    const { container } = render(<MarkdownDescription value={value} />)
    const table = container.querySelector('table')
    expect(table).not.toBeNull()
    expect(table!.textContent).not.toContain('Trailing line')
    expect(screen.getByText('Trailing line after table.')).toBeInTheDocument()
  })
})
