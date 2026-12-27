import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveWorkoutLink } from './api'

afterEach(() => vi.unstubAllGlobals())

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
