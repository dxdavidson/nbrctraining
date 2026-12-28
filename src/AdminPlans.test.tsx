import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AdminPlans from './AdminPlans'
import * as api from './api'

vi.mock('./api', async (importOriginal) => ({
  ...await importOriginal<typeof api>(),
  adminRequest: vi.fn(),
}))

const plan = { id: 'p1', plan_code: 'P1', title: 'Winter', description: null, start_date: null, end_date: null, published: false }
const block = { id: 'b1', plan_id: 'p1', block_code: 'B1', title: 'Base', description: 'Easy', start_date: '2026-01-01', end_date: null, published: false }

afterEach(() => {
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('AdminPlans', () => {
  it('loads and clears an existing end date', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest)
      .mockResolvedValueOnce([{ ...plan, end_date: '2027-03-31' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(plan)
    render(<AdminPlans />)

    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load plans and blocks' }))
    await user.selectOptions(await screen.findByLabelText('Select plan'), 'p1')
    await user.click(screen.getByRole('button', { name: 'Edit plan' }))
    expect(screen.getByLabelText('End date')).toHaveValue('2027-03-31')
    await user.clear(screen.getByLabelText('End date'))
    await user.click(screen.getByRole('button', { name: 'Save plan' }))
    expect(api.adminRequest).toHaveBeenLastCalledWith('/plans/p1', 'secret', expect.objectContaining({
      body: JSON.stringify({ title: 'Winter', description: null, start_date: null, end_date: null, published: false, plan_code: 'P1' }),
    }))
  })

  it('loads unpublished records and creates and edits plan and block fields', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest)
      .mockResolvedValueOnce([plan])
      .mockResolvedValueOnce([block])
      .mockResolvedValueOnce({ ...plan, title: 'Winter updated', end_date: '2027-03-31', published: true })
      .mockResolvedValueOnce({ ...block, id: 'b2', block_code: 'B2', title: 'Build', description: null, start_date: null })
    render(<AdminPlans />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load plans and blocks' }))
    await user.selectOptions(await screen.findByLabelText('Select plan'), 'p1')
    expect(screen.getByText('Base (B1) - unpublished')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit plan' }))
    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'Winter updated')
    await user.type(screen.getByLabelText('End date'), '2027-03-31')
    await user.click(screen.getByLabelText('Published'))
    await user.click(screen.getByRole('button', { name: 'Save plan' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Plan saved')
    expect(api.adminRequest).toHaveBeenNthCalledWith(3, '/plans/p1', 'secret', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ title: 'Winter updated', description: null, start_date: null, end_date: '2027-03-31', published: true, plan_code: 'P1' }),
    }))
    await user.click(screen.getByRole('button', { name: 'New block' }))
    await user.type(screen.getByLabelText('Block code'), 'B2')
    await user.type(screen.getByLabelText('Title'), 'Build')
    await user.type(screen.getByLabelText('Start date'), '2027-01-01')
    await user.type(screen.getByLabelText('End date'), '2027-03-31')
    await user.click(screen.getByRole('button', { name: 'Save block' }))
    expect(await screen.findByText('Build (B2) - unpublished')).toBeInTheDocument()
    expect(api.adminRequest).toHaveBeenNthCalledWith(4, '/blocks', 'secret', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ title: 'Build', description: null, start_date: '2027-01-01', end_date: '2027-03-31', published: false, plan_id: 'p1', block_code: 'B2' }),
    }))
  })

  it('confirms cascading deletion and surfaces errors without discarding records', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest).mockResolvedValueOnce([plan]).mockResolvedValueOnce([block]).mockRejectedValueOnce(new Error('Delete failed')).mockResolvedValueOnce(undefined)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    render(<AdminPlans />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load plans and blocks' }))
    await user.selectOptions(await screen.findByLabelText('Select plan'), 'p1')
    await user.click(screen.getByRole('button', { name: 'Delete plan' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('all its blocks, workouts and intervals'))
    expect(api.adminRequest).toHaveBeenCalledTimes(2)
    await user.click(screen.getByRole('button', { name: 'Delete Base' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed')
    expect(screen.getByText('Base (B1) - unpublished')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete Base' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Block deleted')
    expect(within(screen.getByRole('region', { name: 'Blocks in Winter' })).getByText('No blocks in this plan.')).toBeInTheDocument()
  })

  it('creates plans, edits blocks and removes plans after confirmation', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest)
      .mockResolvedValueOnce([plan])
      .mockResolvedValueOnce([block])
      .mockResolvedValueOnce({ ...plan, id: 'p2', plan_code: 'P2', title: 'Summer' })
      .mockResolvedValueOnce({ ...block, plan_id: 'p2', title: 'Changed' })
      .mockResolvedValueOnce(undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<AdminPlans />)
    await user.type(screen.getByLabelText('Import token'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Load plans and blocks' }))
    await screen.findByLabelText('Select plan')
    await user.click(screen.getByRole('button', { name: 'New plan' }))
    await user.type(screen.getByLabelText('Plan code'), 'P2')
    await user.type(screen.getByLabelText('Title'), 'Summer')
    await user.click(screen.getByRole('button', { name: 'Save plan' }))
    expect(await screen.findByRole('heading', { name: 'Blocks in Summer' })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Select plan'), 'p1')
    await user.click(screen.getByRole('button', { name: 'Edit Base' }))
    await user.selectOptions(screen.getByLabelText('Plan'), 'p2')
    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'Changed')
    await user.click(screen.getByRole('button', { name: 'Save block' }))
    expect(await screen.findByText('Changed (B1) - unpublished')).toBeInTheDocument()
    expect(api.adminRequest).toHaveBeenNthCalledWith(4, '/blocks/b1', 'secret', expect.objectContaining({ method: 'PUT' }))
    await user.click(screen.getByRole('button', { name: 'Delete plan' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Plan deleted')
    expect(screen.queryByText('Changed (B1) - unpublished')).not.toBeInTheDocument()
    expect(api.adminRequest).toHaveBeenNthCalledWith(5, '/plans/p2', 'secret', { method: 'DELETE' })
  })

  it('hides loaded data when the token changes and shows authentication failures', async () => {
    const user = userEvent.setup()
    vi.mocked(api.adminRequest).mockResolvedValueOnce([plan]).mockResolvedValueOnce([]).mockRejectedValue(new Error('Invalid import token.'))
    render(<AdminPlans />)
    const input = screen.getByLabelText('Import token')
    await user.type(input, 'secret')
    await user.click(screen.getByRole('button', { name: 'Load plans and blocks' }))
    expect(await screen.findByLabelText('Select plan')).toBeInTheDocument()
    await user.type(input, 'x')
    expect(screen.queryByLabelText('Select plan')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Load plans and blocks' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid import token.')
  })
})
