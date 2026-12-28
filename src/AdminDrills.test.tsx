import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AdminDrills from './AdminDrills'
import App from './App'
import * as api from './api'

vi.mock('./api', async (importOriginal) => ({
  ...await importOriginal<typeof api>(),
  adminRequest: vi.fn(),
}))
vi.mock('./components/ReloadPrompt', () => ({ default: () => null }))

const drill: api.Drill = {
  drill_code: 'pick-drill', category: 'ergo', title: 'Pick Drill',
  description: '**Arms only**', video_url: 'https://youtu.be/example', sort_order: 10,
}

afterEach(() => {
  vi.resetAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  window.history.replaceState(null, '', '/')
})

describe('AdminDrills', () => {
  it('routes from the deployed admin URL', () => {
    vi.stubEnv('BASE_URL', '/training/')
    window.history.replaceState(null, '', '/training/admin/drills')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Drills', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Drills' })).toHaveClass('is-active')
  })

  it('loads, creates and edits drills with a stable code', async () => {
    const user = userEvent.setup()
    const created: api.Drill = { ...drill, drill_code: 'catch', category: 'on-the-water', title: 'Catch', description: 'Try **this**', sort_order: 2 }
    vi.mocked(api.adminRequest).mockResolvedValueOnce([drill]).mockResolvedValueOnce(created).mockResolvedValueOnce({ ...created, title: 'The Catch' })
    render(<AdminDrills />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load drills' }))
    const table = await screen.findByRole('table', { name: 'Drills' })
    const row = within(table).getByRole('row', { name: /Pick Drill/ })
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Title', 'Type', 'Actions'])
    expect(within(row).getByRole('cell', { name: 'Ergo' })).toBeInTheDocument()
    expect(row).not.toHaveTextContent('pick-drill')
    for (const action of ['Edit Pick Drill (pick-drill)', 'Delete Pick Drill (pick-drill)']) {
      const button = within(row).getByRole('button', { name: action })
      expect(button).toHaveTextContent(/^$/)
      expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    }
    await user.click(screen.getByRole('button', { name: 'New drill' }))
    await user.type(screen.getByLabelText('Drill code'), 'catch')
    await user.selectOptions(screen.getByLabelText('Category'), 'on-the-water')
    await user.type(screen.getByLabelText('Title'), 'Catch')
    await user.type(screen.getByLabelText('Description (Markdown)'), 'Try **this**')
    await user.type(screen.getByLabelText('Video URL'), 'https://youtu.be/example')
    await user.clear(screen.getByLabelText('Sort order'))
    await user.type(screen.getByLabelText('Sort order'), '2')
    await user.click(screen.getByRole('button', { name: 'Save drill' }))
    expect(await screen.findByText('Catch')).toBeInTheDocument()
    expect(api.adminRequest).toHaveBeenNthCalledWith(2, '/drills', 'secret', expect.objectContaining({
      method: 'POST', body: JSON.stringify(created),
    }))
    await user.click(screen.getByRole('button', { name: 'Edit Catch (catch)' }))
    expect(screen.getByLabelText('Drill code')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('Description (Markdown)')).toHaveValue('Try **this**')
    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'The Catch')
    await user.click(screen.getByRole('button', { name: 'Save drill' }))
    expect(await screen.findByText('The Catch')).toBeInTheDocument()
    expect(api.adminRequest).toHaveBeenNthCalledWith(3, '/drills/catch', 'secret', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ ...created, title: 'The Catch' }),
    }))
  })

  it('confirms deletion, preserves records on error and clears them when the token changes', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest).mockResolvedValueOnce([drill]).mockRejectedValueOnce(new Error('Delete failed')).mockResolvedValueOnce(undefined)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    render(<AdminDrills />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load drills' }))
    const deleteButton = await screen.findByRole('button', { name: 'Delete Pick Drill (pick-drill)' })
    await user.click(deleteButton)
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Links to this drill in workouts will stop working'))
    expect(api.adminRequest).toHaveBeenCalledTimes(1)
    await user.click(deleteButton)
    expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed')
    expect(screen.getByText('Pick Drill')).toBeInTheDocument()
    await user.click(deleteButton)
    expect(await screen.findByRole('status')).toHaveTextContent('Drill deleted')
    expect(screen.getByText('No drills available.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Import token'), 'x')
    expect(screen.queryByRole('button', { name: 'New drill' })).not.toBeInTheDocument()
  })

  it('keeps icon actions associated with their row when drill titles match', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest).mockResolvedValueOnce([drill, { ...drill, drill_code: 'water-pick', category: 'on-the-water' }])
    render(<AdminDrills />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load drills' }))
    const table = await screen.findByRole('table', { name: 'Drills' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    const waterRow = within(table).getByRole('row', { name: /Pick Drill On the water/ })
    expect(within(waterRow).getByRole('button', { name: 'Delete Pick Drill (water-pick)' })).toBeInTheDocument()
    await user.click(within(waterRow).getByRole('button', { name: 'Edit Pick Drill (water-pick)' }))
    expect(screen.getByLabelText('Drill code')).toHaveValue('water-pick')
  })

  it('filters by type and updates the empty state after deletion', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest)
      .mockResolvedValueOnce([drill, { ...drill, drill_code: 'water-catch', category: 'on-the-water', title: 'Water Catch' }])
      .mockResolvedValueOnce(undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<AdminDrills />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load drills' }))
    const filter = await screen.findByLabelText('Filter by type')
    expect(filter).toHaveValue('all')
    expect(screen.getByText('Pick Drill')).toBeInTheDocument()
    expect(screen.getByText('Water Catch')).toBeInTheDocument()

    await user.selectOptions(filter, 'ergo')
    expect(screen.getByText('Pick Drill')).toBeInTheDocument()
    expect(screen.queryByText('Water Catch')).not.toBeInTheDocument()
    await user.selectOptions(filter, 'on-the-water')
    expect(screen.queryByText('Pick Drill')).not.toBeInTheDocument()
    expect(screen.getByText('Water Catch')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete Water Catch (water-catch)' }))
    expect(await screen.findByText('No drills match this filter.')).toBeInTheDocument()
    await user.selectOptions(filter, 'all')
    expect(screen.getByText('Pick Drill')).toBeInTheDocument()
    expect(screen.queryByText('No drills match this filter.')).not.toBeInTheDocument()
    expect(api.adminRequest).toHaveBeenCalledTimes(2)
  })

  it('surfaces save failures and retains the edit form', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest).mockResolvedValueOnce([drill]).mockRejectedValueOnce(new Error('That drill code already exists.'))
    render(<AdminDrills />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load drills' }))
    await user.click(await screen.findByRole('button', { name: 'Edit Pick Drill (pick-drill)' }))
    await user.click(screen.getByRole('button', { name: 'Save drill' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That drill code already exists.')
    expect(screen.getByLabelText('Title')).toHaveValue('Pick Drill')
  })

  it('resets the form when switching from a new drill to an existing drill named new', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest).mockResolvedValueOnce([{ ...drill, drill_code: 'new' }])
    render(<AdminDrills />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load drills' }))
    await user.click(await screen.findByRole('button', { name: 'New drill' }))
    await user.type(screen.getByLabelText('Title'), 'Unsaved')
    await user.click(screen.getByRole('button', { name: 'Edit Pick Drill (new)' }))
    expect(screen.getByLabelText('Title')).toHaveValue('Pick Drill')
    expect(screen.getByLabelText('Drill code')).toHaveValue('new')
    expect(screen.getByLabelText('Drill code')).toHaveAttribute('readonly')
  })
})
