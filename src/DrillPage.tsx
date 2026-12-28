import { useEffect, useState } from 'react'
import { fetchDrill, fetchDrills, type Drill, type DrillCategory } from './api'
import MarkdownDescription from './components/MarkdownDescription'
import { resolveAssetUrl } from './resolveAssetUrl'
import VideoPreview from './VideoPreview'
import './TechniquePage.css'

function DrillContent({ drill }: { drill: Drill }) {
  return (
    <>
      {drill.description.trim() && <MarkdownDescription value={drill.description} />}
      <VideoPreview url={drill.video_url} title={drill.title} />
    </>
  )
}

export default function DrillPage({ category }: { category: DrillCategory }) {
  const [drills, setDrills] = useState<Drill[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const title = category === 'ergo' ? 'Rowing Machine Technique' : 'On The Water Technique'

  useEffect(() => {
    let active = true
    fetchDrills(category).then((result) => {
      if (active) setDrills(result)
    }).catch((caughtError) => {
      if (active) setError(`Could not load drills: ${caughtError instanceof Error ? caughtError.message : String(caughtError)}`)
    })
    return () => { active = false }
  }, [category])

  return (
    <main className="technique-page" aria-labelledby="technique-page-title">
      <p className="technique-page-kicker">NBRC Training</p>
      <h1 id="technique-page-title">{title}</h1>
      {error ? <p role="alert">{error}</p> : !drills ? <p>Loading drills...</p> : drills.length === 0 ? <p>No drills available.</p> : drills.map((drill) => (
        <section key={drill.drill_code}>
          <h2>{drill.title}</h2>
          <DrillContent drill={drill} />
        </section>
      ))}
    </main>
  )
}

export function DrillFocus() {
  const values = new URLSearchParams(window.location.search).getAll('drill_code')
  const code = values.length === 1 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(values[0]) ? values[0] : null
  const [drill, setDrill] = useState<Drill | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!code) return
    let active = true
    fetchDrill(code).then((result) => {
      if (!active) return
      if (result) setDrill(result)
      else setError('Drill not found.')
    }).catch((caughtError) => {
      if (active) setError(`Could not load drill: ${caughtError instanceof Error ? caughtError.message : String(caughtError)}`)
    })
    return () => { active = false }
  }, [code])

  const message = code ? error : 'Drill link must include a valid drill code.'
  const listPath = drill?.category === 'ergo' ? '/technique/rowing-machine' : '/technique/on-the-water'
  return (
    <main className="technique-page">
      {message ? <p role="alert">{message}</p> : drill ? (
        <>
          <h1>{drill.title}</h1>
          <DrillContent drill={drill} />
          <p><a href={resolveAssetUrl(listPath)}>View all drills</a></p>
        </>
      ) : <p>Opening drill...</p>}
    </main>
  )
}
