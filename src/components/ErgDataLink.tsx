import type { Workout } from '../api'
import { resolveAssetUrl } from '../resolveAssetUrl'
import './ErgDataLink.css'

export default function ErgDataLink({ workout }: { workout: Pick<Workout, 'workout_code' | 'ergdata_url'> }) {
  if (!workout.ergdata_url) return null
  return (
    <a
      className="ergdata-link"
      href={workout.ergdata_url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${workout.workout_code} in ErgData`}
      title="Open in ErgData"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <img src={resolveAssetUrl('/ic_launcher_round.png')} width="18" height="18" alt="" />
    </a>
  )
}
