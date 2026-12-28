import PlanBrowser from './PlanBrowser'
import Estimated2kTimeInput from './Estimated2kTimeInput'
import AdminImport from './AdminImport'
import AdminSettings from './AdminSettings'
import AdminPlans from './AdminPlans'
import AdminDrills from './AdminDrills'
import PlanDescription from './PlanDescription'
import PaceGuidanceTool from './PaceGuidanceTool'
import AboutBox from './AboutBox'
import Navigation from './Navigation'
import RampTest from './RampTest'
import RoundRobinErgos from './RoundRobinErgos'
import RowingMachineTechnique from './RowingMachineTechnique'
import OnTheWaterTechnique from './OnTheWaterTechnique'
import InstallGuide from './InstallGuide'
import ReloadPrompt from './components/ReloadPrompt'
import WorkoutLink from './WorkoutLink'
import { DrillFocus } from './DrillPage'

function App() {
  // Strip the deploy base path (e.g. "/training/") so route matching works when hosted under a sub-path.
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '')
  const strippedPath = window.location.pathname.startsWith(basePath)
    ? window.location.pathname.slice(basePath.length) || '/'
    : window.location.pathname
  // Normalize a trailing slash (e.g. "/ramp-test/") so it still matches the exact route strings below.
  const routePath = strippedPath.length > 1 ? strippedPath.replace(/\/$/, '') : strippedPath

  let content

  const query = new URLSearchParams(window.location.search)
  const hasWorkoutLink = routePath === '/' && ['plan_code', 'block_code', 'workout_code'].some((name) => query.has(name))

  if (routePath === '/' && query.has('drill_code')) {
    content = <DrillFocus />
  } else if (hasWorkoutLink) {
    content = <WorkoutLink />
  } else if (routePath === '/admin/import') {
    content = <AdminImport />
  } else if (routePath === '/admin/plans') {
    content = <AdminPlans />
  } else if (routePath === '/admin/drills') {
    content = <AdminDrills />
  } else if (routePath === '/admin/settings') {
    content = <AdminSettings />
  } else if (routePath === '/ramp-test') {
    content = <RampTest />
  } else if (routePath === '/round-robin-ergos') {
    content = <RoundRobinErgos />
  } else if (routePath === '/technique/rowing-machine') {
    content = <RowingMachineTechnique />
  } else if (routePath === '/technique/on-the-water') {
    content = <OnTheWaterTechnique />
  } else if (routePath === '/tools/pace-guidance') {
    content = <PaceGuidanceTool />
  } else if (routePath === '/install') {
    content = <InstallGuide page="index" />
  } else if (routePath === '/install/android') {
    content = <InstallGuide page="android" />
  } else if (routePath === '/install/apple') {
    content = <InstallGuide page="apple" />
  } else {
    const planMatch = routePath.match(/^\/plans\/([^/]+)$/)
    content = planMatch ? (
      <PlanDescription planId={decodeURIComponent(planMatch[1])} />
    ) : (
      <>
        <Estimated2kTimeInput />
        <PlanBrowser />
        <AboutBox />
      </>
    )
  }

  return (
    <>
      <Navigation routePath={routePath} />
      {content}
      <ReloadPrompt />
    </>
  )
}

export default App
