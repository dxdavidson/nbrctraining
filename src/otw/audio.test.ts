import { describe, expect, it } from 'vitest'
import { DEFAULT_AUDIO_SETTINGS, describeAudioProgress } from './audio'

describe('spoken progress', () => {
  it('uses the interval remaining time and identifies recovery', () => {
    const text = describeAudioProgress(DEFAULT_AUDIO_SETTINGS, 'workout', 12, 4, 3, 5.2, {
      key: 'recovery', label: 'Recovery', kind: 'recovery', measure: 'time', value: 10,
    })
    expect(text).toContain('Distance 12 metres')
    expect(text).toContain('Elapsed time 4 seconds')
    expect(text).toContain('Pace 2 minutes 47 seconds per 500 metres')
    expect(text).toContain('Next interval starts in 6 seconds')
  })

  it('reports unavailable pace and a race distance exceeded', () => {
    const text = describeAudioProgress(DEFAULT_AUDIO_SETTINGS, 'race', 510, 0, null, -10)
    expect(text).toContain('Pace unavailable')
    expect(text).toContain('Average pace unavailable')
    expect(text).toContain('Race distance exceeded by 10 metres')
  })
})
