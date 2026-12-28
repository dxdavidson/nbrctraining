import { describe, expect, it } from 'vitest'
import formatDate from './formatDate'

describe('formatDate', () => {
  it('formats a date-only value as its calendar day', () => {
    expect(formatDate('2026-09-28')).toBe('28 Sep 26')
  })
})
