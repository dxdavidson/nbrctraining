import { useState } from 'react'
import { adminRequest, type Drill, type DrillCategory } from './api'
import './AdminImport.css'
import './AdminPlans.css'

type Editor = { kind: 'new' } | { kind: 'edit'; record: Drill }

function DrillForm({ editor, busy, onCancel, onSave }: {
  editor: Editor
  busy: boolean
  onCancel: () => void
  onSave: (drill: Drill) => void
}) {
  const record = editor.kind === 'edit' ? editor.record : null
  const [code, setCode] = useState(record?.drill_code ?? '')
  const [category, setCategory] = useState<DrillCategory>(record?.category ?? 'ergo')
  const [title, setTitle] = useState(record?.title ?? '')
  const [description, setDescription] = useState(record?.description ?? '')
  const [videoUrl, setVideoUrl] = useState(record?.video_url ?? '')
  const [sortOrder, setSortOrder] = useState(String(record?.sort_order ?? 0))

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      onSave({ drill_code: code, category, title, description, video_url: videoUrl, sort_order: Number(sortOrder) })
    }}>
      <h2>{record ? 'Edit drill' : 'New drill'}</h2>
      <label>Drill code
        <input value={code} onChange={(event) => setCode(event.target.value)} required readOnly={!!record} disabled={busy}
          pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Use lowercase letters, numbers and single hyphens." />
      </label>
      <p>Drill codes cannot be changed after creation because workout links use them.</p>
      <label>Category
        <select value={category} onChange={(event) => {
          const value = event.target.value
          if (value !== 'ergo' && value !== 'on-the-water') throw new Error('Invalid drill category.')
          setCategory(value)
        }} disabled={busy}>
          <option value="ergo">Ergo</option>
          <option value="on-the-water">On the water</option>
        </select>
      </label>
      <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} required disabled={busy} /></label>
      <label>Description (Markdown)<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={6} disabled={busy} /></label>
      <label>Video URL<input type="url" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} required disabled={busy} /></label>
      <label>Sort order<input type="number" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} required step="1" min="-2147483648" max="2147483647" disabled={busy} /></label>
      <div className="admin-plans-actions">
        <button type="submit" disabled={busy}>Save drill</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

export default function AdminDrills() {
  const [token, setToken] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [drills, setDrills] = useState<Drill[]>([])
  const [typeFilter, setTypeFilter] = useState<'all' | DrillCategory>('all')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const visibleDrills = drills
    .filter((drill) => typeFilter === 'all' || drill.category === typeFilter)
    .sort((a, b) => a.category.localeCompare(b.category) || a.sort_order - b.sort_order || a.title.localeCompare(b.title) || a.drill_code.localeCompare(b.drill_code))

  async function load(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      const result = await adminRequest<Drill[]>('/drills', token)
      setDrills(result)
      setEditor(null)
      setLoaded(true)
    } catch (caught) {
      setLoaded(false)
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  async function save(drill: Drill) {
    if (!editor) return
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      const result = await adminRequest<Drill>(`/drills${editor.kind === 'edit' ? `/${encodeURIComponent(editor.record.drill_code)}` : ''}`, token, {
        method: editor.kind === 'edit' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(drill),
      })
      setDrills((previous) => [...previous.filter((item) => item.drill_code !== result.drill_code), result])
      setEditor(null)
      setStatus('Drill saved.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  async function remove(drill: Drill) {
    if (!window.confirm(`Delete "${drill.title}"? Links to this drill in workouts will stop working. This cannot be undone.`)) return
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      await adminRequest<void>(`/drills/${encodeURIComponent(drill.drill_code)}`, token, { method: 'DELETE' })
      setDrills((previous) => previous.filter((item) => item.drill_code !== drill.drill_code))
      setEditor(null)
      setStatus('Drill deleted.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="admin-import admin-plans" aria-labelledby="admin-drills-title">
      <p className="admin-import-kicker">NBRC Training administration</p>
      <h1 id="admin-drills-title">Drills</h1>
      <p>Manage rowing machine and on-the-water drills using the workout import token.</p>
      <form onSubmit={load}>
        <label>Import token
          <input type="password" value={token} autoComplete="off" required disabled={busy} onChange={(event) => {
            setToken(event.target.value)
            setLoaded(false)
            setEditor(null)
            setDrills([])
            setStatus(null)
            setError(null)
          }} />
        </label>
        <button type="submit" disabled={busy}>Load drills</button>
      </form>
      {error && <p className="admin-import-error" role="alert">{error}</p>}
      {status && <p className="admin-import-status" role="status">{status}</p>}
      {loaded && (
        <>
          <section aria-labelledby="drills-heading">
            <h2 id="drills-heading">Drills</h2>
            <button type="button" disabled={busy} onClick={() => setEditor({ kind: 'new' })}>New drill</button>
            <label className="admin-drills-filter">Filter by type
              <select value={typeFilter} disabled={busy} onChange={(event) => {
                const value = event.target.value
                if (value !== 'all' && value !== 'ergo' && value !== 'on-the-water') throw new Error('Invalid drill type filter.')
                setTypeFilter(value)
              }}>
                <option value="all">All types</option>
                <option value="ergo">Ergo</option>
                <option value="on-the-water">On the water</option>
              </select>
            </label>
            {visibleDrills.length === 0 ? <p>{drills.length === 0 ? 'No drills available.' : 'No drills match this filter.'}</p> : (
              <table className="admin-drills-table" aria-label="Drills">
                <thead>
                  <tr><th scope="col">Title</th><th scope="col">Type</th><th scope="col">Actions</th></tr>
                </thead>
                <tbody>
                {visibleDrills.map((drill) => (
                  <tr key={drill.drill_code}>
                    <th scope="row">{drill.title}</th>
                    <td>{drill.category === 'ergo' ? 'Ergo' : 'On the water'}</td>
                    <td>
                      <div className="admin-drills-actions">
                        <button className="admin-drills-icon-button" type="button" disabled={busy}
                          aria-label={`Edit ${drill.title} (${drill.drill_code})`} title="Edit drill"
                          onClick={() => setEditor({ kind: 'edit', record: drill })}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                            <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
                          </svg>
                        </button>
                        <button className="admin-drills-icon-button" type="button" disabled={busy}
                          aria-label={`Delete ${drill.title} (${drill.drill_code})`} title="Delete drill"
                          onClick={() => remove(drill)}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            )}
          </section>
          {editor && <DrillForm key={editor.kind === 'edit' ? `edit-${editor.record.drill_code}` : 'new'} editor={editor} busy={busy} onCancel={() => setEditor(null)} onSave={save} />}
        </>
      )}
    </main>
  )
}
