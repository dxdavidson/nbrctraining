import { useState } from 'react'
import { adminRequest, type AdminBlock, type BlockInput, type Plan, type PlanInput } from './api'
import './AdminImport.css'
import './AdminPlans.css'

type Editor = { kind: 'plan'; record?: Plan } | { kind: 'block'; record?: AdminBlock }

function RecordForm({ editor, plans, planId, busy, onCancel, onSave }: {
  editor: Editor
  plans: Plan[]
  planId: string
  busy: boolean
  onCancel: () => void
  onSave: (value: PlanInput | BlockInput) => void
}) {
  const record = editor.record
  const [code, setCode] = useState(record ? ('plan_code' in record ? record.plan_code : record.block_code) : '')
  const [title, setTitle] = useState(record?.title ?? '')
  const [description, setDescription] = useState(record?.description ?? '')
  const [startDate, setStartDate] = useState(record?.start_date ?? '')
  const [endDate, setEndDate] = useState(record?.end_date ?? '')
  const [published, setPublished] = useState(record?.published ?? false)
  const [parentId, setParentId] = useState(editor.kind === 'block' ? editor.record?.plan_id ?? planId : '')
  const kind = editor.kind

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      const common = { title, description: description || null, start_date: startDate || null, end_date: endDate || null, published }
      onSave(kind === 'plan' ? { ...common, plan_code: code } : { ...common, plan_id: parentId, block_code: code })
    }}>
      <h2>{record ? 'Edit' : 'New'} {kind}</h2>
      {kind === 'block' && (
        <label>Plan
          <select value={parentId} onChange={(event) => setParentId(event.target.value)} required>
            {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.title} ({plan.plan_code})</option>)}
          </select>
        </label>
      )}
      <label>{kind === 'plan' ? 'Plan' : 'Block'} code
        <input value={code} onChange={(event) => setCode(event.target.value)} required />
      </label>
      <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
      <label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} /></label>
      <label>Start date<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
      <label>End date<input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} /></label>
      <label className="admin-import-checkbox">
        <input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} /> Published
      </label>
      <div className="admin-plans-actions">
        <button type="submit" disabled={busy}>Save {kind}</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

export default function AdminPlans() {
  const [token, setToken] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [plans, setPlans] = useState<Plan[]>([])
  const [blocks, setBlocks] = useState<AdminBlock[]>([])
  const [planId, setPlanId] = useState('')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const selectedPlan = plans.find((plan) => plan.id === planId)

  async function load(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      const [nextPlans, nextBlocks] = await Promise.all([
        adminRequest<Plan[]>('/plans', token),
        adminRequest<AdminBlock[]>('/blocks', token),
      ])
      setPlans(nextPlans)
      setBlocks(nextBlocks)
      setPlanId('')
      setEditor(null)
      setLoaded(true)
    } catch (caught) {
      setLoaded(false)
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  async function save(value: PlanInput | BlockInput) {
    if (!editor) return
    setBusy(true)
    setError(null)
    setStatus(null)
    const resource = editor.kind === 'plan' ? 'plans' : 'blocks'
    try {
      const result = await adminRequest<Plan | AdminBlock>(`/${resource}${editor.record ? `/${editor.record.id}` : ''}`, token, {
        method: editor.record ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
      })
      if ('plan_code' in result) {
        setPlans((previous) => [...previous.filter((item) => item.id !== result.id), result])
        setPlanId(result.id)
      } else {
        setBlocks((previous) => [...previous.filter((item) => item.id !== result.id), result])
        setPlanId(result.plan_id)
      }
      setEditor(null)
      setStatus(`${editor.kind === 'plan' ? 'Plan' : 'Block'} saved.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  async function remove(kind: 'plan' | 'block', record: Plan | AdminBlock) {
    const consequences = kind === 'plan' ? 'all its blocks, workouts and intervals' : 'all its workouts and intervals'
    if (!window.confirm(`Delete "${record.title}" and ${consequences}? This cannot be undone.`)) return
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      await adminRequest<void>(`/${kind === 'plan' ? 'plans' : 'blocks'}/${record.id}`, token, { method: 'DELETE' })
      if (kind === 'plan') {
        setPlans((previous) => previous.filter((item) => item.id !== record.id))
        setBlocks((previous) => previous.filter((item) => item.plan_id !== record.id))
        setPlanId('')
      } else {
        setBlocks((previous) => previous.filter((item) => item.id !== record.id))
      }
      setEditor(null)
      setStatus(`${kind === 'plan' ? 'Plan' : 'Block'} deleted.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="admin-import admin-plans" aria-labelledby="admin-plans-title">
      <p className="admin-import-kicker">NBRC Training administration</p>
      <h1 id="admin-plans-title">Plans and blocks</h1>
      <p>Manage published and unpublished plans and blocks using the workout import token.</p>
      <form onSubmit={load}>
        <label>Import token
          <input type="password" value={token} autoComplete="off" required disabled={busy} onChange={(event) => {
            setToken(event.target.value)
            setLoaded(false)
            setEditor(null)
            setPlans([])
            setBlocks([])
            setPlanId('')
            setStatus(null)
            setError(null)
          }} />
        </label>
        <button type="submit" disabled={busy}>Load plans and blocks</button>
      </form>
      {error && <p className="admin-import-error" role="alert">{error}</p>}
      {status && <p className="admin-import-status" role="status">{status}</p>}
      {loaded && (
        <>
          <section aria-labelledby="plans-heading">
            <h2 id="plans-heading">Plans</h2>
            <label>Select plan
              <select value={planId} disabled={busy} onChange={(event) => { setPlanId(event.target.value); setEditor(null) }}>
                <option value="">Select a plan</option>
                {[...plans].sort((a, b) => a.title.localeCompare(b.title)).map((plan) => (
                  <option key={plan.id} value={plan.id}>{plan.title} ({plan.plan_code}){plan.published ? '' : ' - unpublished'}</option>
                ))}
              </select>
            </label>
            <div className="admin-plans-actions">
              <button type="button" disabled={busy} onClick={() => setEditor({ kind: 'plan' })}>New plan</button>
              {selectedPlan && <>
                <button type="button" disabled={busy} onClick={() => setEditor({ kind: 'plan', record: selectedPlan })}>Edit plan</button>
                <button type="button" disabled={busy} onClick={() => remove('plan', selectedPlan)}>Delete plan</button>
              </>}
            </div>
          </section>
          {selectedPlan && (
            <section aria-labelledby="blocks-heading">
              <h2 id="blocks-heading">Blocks in {selectedPlan.title}</h2>
              <button type="button" disabled={busy} onClick={() => setEditor({ kind: 'block' })}>New block</button>
              {blocks.filter((block) => block.plan_id === planId).length === 0 ? <p>No blocks in this plan.</p> : (
                <ul>
                  {blocks.filter((block) => block.plan_id === planId).map((block) => (
                    <li key={block.id}>
                      <span>{block.title} ({block.block_code}){block.published ? '' : ' - unpublished'}</span>
                      <div className="admin-plans-actions">
                        <button type="button" disabled={busy} onClick={() => setEditor({ kind: 'block', record: block })}>Edit {block.title}</button>
                        <button type="button" disabled={busy} onClick={() => remove('block', block)}>Delete {block.title}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {editor && (
            <RecordForm key={`${editor.kind}-${editor.record?.id ?? 'new'}`} editor={editor} plans={plans} planId={planId} busy={busy} onCancel={() => setEditor(null)} onSave={save} />
          )}
        </>
      )}
    </main>
  )
}
