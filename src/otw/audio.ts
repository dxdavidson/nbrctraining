import { formatPacePer500m } from './gps'
import type { OtwSegment } from './intervalEngine'

export type AudioMode = 'just-row' | 'workout' | 'race'
export type AudioMetric = 'distance' | 'elapsed' | 'pace' | 'averagePace' | 'remaining'

export const AUDIO_MODES: AudioMode[] = ['just-row', 'race', 'workout']
export const AUDIO_METRICS: { key: AudioMetric; label: string }[] = [
  { key: 'distance', label: 'Distance' },
  { key: 'elapsed', label: 'Elapsed Time' },
  { key: 'pace', label: 'Pace' },
  { key: 'averagePace', label: 'Avg Pace' },
  { key: 'remaining', label: 'Remaining' },
]

export interface AudioSettings {
  enabled: boolean
  frequency: 'time' | 'distance'
  timeMinutes: number
  distanceMeters: number
  recoveryWarningSeconds: number
  stateChanges: boolean
  metrics: Record<AudioMetric, Record<AudioMode, boolean>>
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  enabled: false,
  frequency: 'distance',
  timeMinutes: 2,
  distanceMeters: 250,
  recoveryWarningSeconds: 10,
  stateChanges: true,
  metrics: {
    distance: { 'just-row': true, race: true, workout: true },
    elapsed: { 'just-row': true, race: true, workout: true },
    pace: { 'just-row': true, race: true, workout: true },
    averagePace: { 'just-row': true, race: true, workout: true },
    remaining: { 'just-row': false, race: true, workout: true },
  },
}

export function isAudioSettings(value: unknown): value is AudioSettings {
  if (typeof value !== 'object' || value === null) return false
  const settings = value as Record<string, unknown>
  if (typeof settings.enabled !== 'boolean' || typeof settings.stateChanges !== 'boolean' ||
    (settings.frequency !== 'time' && settings.frequency !== 'distance') ||
    typeof settings.timeMinutes !== 'number' || !Number.isInteger(settings.timeMinutes) ||
    settings.timeMinutes < 1 || settings.timeMinutes > 1440 ||
    typeof settings.distanceMeters !== 'number' || !Number.isInteger(settings.distanceMeters) ||
    settings.distanceMeters < 1 || settings.distanceMeters > 100000 ||
    typeof settings.recoveryWarningSeconds !== 'number' || !Number.isInteger(settings.recoveryWarningSeconds) ||
    settings.recoveryWarningSeconds < 1 || settings.recoveryWarningSeconds > 3600 ||
    typeof settings.metrics !== 'object' || settings.metrics === null) return false
  const metrics = settings.metrics as Record<string, unknown>
  return AUDIO_METRICS.every(({ key }) => {
    const row = metrics[key]
    if (typeof row !== 'object' || row === null) return false
    const values = row as Record<string, unknown>
    return AUDIO_MODES.every((mode) => typeof values[mode] === 'boolean') &&
      (key !== 'remaining' || values['just-row'] === false)
  })
}

function spokenDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remainder = total % 60
  const parts = [
    hours ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : '',
    minutes ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : '',
    remainder || (!hours && !minutes) ? `${remainder} ${remainder === 1 ? 'second' : 'seconds'}` : '',
  ]
  return parts.filter(Boolean).join(' ')
}

function spokenPace(speed: number | null): string {
  if (speed === null || speed <= 0) return 'unavailable'
  const pace = formatPacePer500m(speed).split(':').map(Number)
  return `${spokenDuration(pace[0] * 60 + pace[1])} per 500 metres`
}

export function describeAudioProgress(
  settings: AudioSettings,
  mode: AudioMode,
  distance: number,
  elapsed: number,
  speed: number | null,
  remaining: number | null,
  segment?: OtwSegment,
): string {
  const selected = (metric: AudioMetric) => settings.metrics[metric][mode]
  const parts: string[] = []
  if (selected('distance')) parts.push(`Distance ${Math.round(distance)} metres`)
  if (selected('elapsed')) parts.push(`Elapsed time ${spokenDuration(elapsed)}`)
  if (selected('pace')) parts.push(`Pace ${spokenPace(speed)}`)
  if (selected('averagePace')) parts.push(`Average pace ${spokenPace(elapsed > 0 ? distance / elapsed : null)}`)
  if (mode !== 'just-row' && selected('remaining') && remaining !== null) {
    if (mode === 'race' && remaining < 0) {
      parts.push(`Race distance exceeded by ${Math.round(-remaining)} metres`)
    } else {
      const label = segment?.kind === 'recovery' ? 'Next interval starts in' : 'Remaining'
      const amount = segment?.measure === 'time'
        ? spokenDuration(Math.ceil(remaining))
        : `${segment ? Math.ceil(remaining) : Math.round(remaining)} metres`
      parts.push(`${label} ${amount}`)
    }
  }
  return parts.join('. ')
}
