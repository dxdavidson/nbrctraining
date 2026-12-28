import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchBlocks, fetchPlans, resolveWorkoutLink } from './api'

afterEach(() => vi.unstubAllGlobals())

describe('plan and block dates', () => {
  it('reports an older API or cache response without end dates', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'p1', start_date: null }])))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'b1', start_date: null }])))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchPlans()).rejects.toThrow('Plan dates are unavailable or invalid')
    await expect(fetchBlocks('p1')).rejects.toThrow('Block dates are unavailable or invalid')
  })

  it('rejects invalid dates and reversed ranges instead of treating them as current', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'p1', start_date: null, end_date: '2026-02-30' }])))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'b1', start_date: '2026-02-01', end_date: '2026-01-31' }])))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchPlans()).rejects.toThrow('Plan dates are unavailable or invalid')
    await expect(fetchBlocks('p1')).rejects.toThrow('Block dates are unavailable or invalid')
  })
})

describe('resolveWorkoutLink', () => {
  it('encodes the codes and returns the resolved selection', async () => {
    const selection = { plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: 'https://example.com/ergdata' }
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(selection), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(resolveWorkoutLink('Plan 1', 'B&B', 'Warmup')).resolves.toEqual(selection)
    const url = new URL(fetchMock.mock.calls[0][0])
    expect(url.pathname).toBe('/api/workout-link')
    expect([...url.searchParams.entries()]).toEqual([
      ['plan_code', 'Plan 1'], ['block_code', 'B&B'], ['workout_code', 'Warmup'],
    ])
  })

  it('distinguishes an unavailable workout from a server failure', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(resolveWorkoutLink('P', 'B', 'W')).resolves.toBeNull()
    await expect(resolveWorkoutLink('P', 'B', 'W')).rejects.toThrow('Failed to resolve workout link (500)')
  })
})
