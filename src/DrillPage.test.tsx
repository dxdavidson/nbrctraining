import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import * as api from './api'
import DrillPage, { DrillFocus } from './DrillPage'
import App from './App'

vi.mock('./api')
vi.mock('./components/ReloadPrompt', () => ({ default: () => null }))

const drill: api.Drill = {
  drill_code: 'pick-drill', category: 'ergo', title: 'Pick Drill',
  description: 'Try **arms only**.', video_url: 'https://youtu.be/-iRbfsCPXVE', sort_order: 20,
}

afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
  window.history.replaceState(null, '', '/')
})

describe('drill pages', () => {
  it('loads the requested category and renders Markdown and a YouTube preview', async () => {
    vi.mocked(api.fetchDrills).mockResolvedValue([drill])
    render(<DrillPage category="ergo" />)
    expect(await screen.findByRole('heading', { name: 'Pick Drill' })).toBeInTheDocument()
    expect(screen.getByText('arms only').tagName).toBe('STRONG')
    expect(screen.getByRole('img', { name: 'Video preview: Pick Drill' })).toHaveAttribute('src', 'https://img.youtube.com/vi/-iRbfsCPXVE/hqdefault.jpg')
    expect(api.fetchDrills).toHaveBeenCalledWith('ergo')
  })

  it('shows errors and requests the on-the-water category', async () => {
    vi.mocked(api.fetchDrills).mockRejectedValue(new Error('offline'))
    render(<DrillPage category="on-the-water" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('offline')
    expect(api.fetchDrills).toHaveBeenCalledWith('on-the-water')
  })

  it('opens a focused drill with a link back to its category', async () => {
    vi.stubEnv('BASE_URL', '/training/')
    window.history.replaceState(null, '', '/training/?drill_code=pick-drill')
    vi.mocked(api.fetchDrill).mockResolvedValue(drill)
    render(<DrillFocus />)
    expect(await screen.findByRole('heading', { name: 'Pick Drill' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View all drills' })).toHaveAttribute('href', '/training/technique/rowing-machine')
  })

  it('routes a deployed drill link through the app to the on-the-water focused view', async () => {
    vi.stubEnv('BASE_URL', '/training/')
    window.history.replaceState(null, '', '/training/?drill_code=catch')
    vi.mocked(api.fetchDrill).mockResolvedValue({ ...drill, drill_code: 'catch', category: 'on-the-water', title: 'The Catch' })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'The Catch' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View all drills' })).toHaveAttribute('href', '/training/technique/on-the-water')
  })

  it('reports invalid and unavailable focused drills', async () => {
    window.history.replaceState(null, '', '/?drill_code=a&drill_code=b')
    const { unmount } = render(<DrillFocus />)
    expect(screen.getByRole('alert')).toHaveTextContent('valid drill code')
    expect(api.fetchDrill).not.toHaveBeenCalled()
    unmount()
    window.history.replaceState(null, '', '/?drill_code=missing')
    vi.mocked(api.fetchDrill).mockResolvedValue(null)
    render(<DrillFocus />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Drill not found')
  })
})
