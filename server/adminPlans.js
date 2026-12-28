import express from 'express'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fields = {
  plans: ['plan_code', 'title', 'description', 'start_date', 'end_date', 'published'],
  blocks: ['plan_id', 'block_code', 'title', 'description', 'start_date', 'end_date', 'published'],
}

function validate(body, resource) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'A JSON object is required.'
  const code = resource === 'plans' ? 'plan_code' : 'block_code'
  if (typeof body[code] !== 'string' || !body[code].trim()) return `${code} is required.`
  if (typeof body.title !== 'string' || !body.title.trim()) return 'title is required.'
  if (body.description !== null && typeof body.description !== 'string') return 'description must be text or null.'
  for (const field of ['start_date', 'end_date']) {
    const value = body[field]
    if (field === 'end_date' && value === undefined) continue
    if (value !== null) {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${field} must be a date or null.`
      const date = new Date(`${value}T00:00:00Z`)
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return `${field} must be a valid date.`
    }
  }
  if (body.start_date && body.end_date && body.end_date < body.start_date) return 'end_date must not precede start_date.'
  if (typeof body.published !== 'boolean') return 'published must be a boolean.'
  if (resource === 'blocks' && (typeof body.plan_id !== 'string' || !uuidPattern.test(body.plan_id))) return 'A valid plan_id is required.'
  return null
}

export function registerAdminPlanRoutes(app, pool, requireImportToken) {
  const router = express.Router()
  for (const resource of ['plans', 'blocks']) {
    router.use(`/${resource}`, (req, res, next) => {
      if (requireImportToken(req, res)) next()
    }, express.json({ limit: '1mb' }))
  }

  for (const resource of ['plans', 'blocks']) {
    const columns = fields[resource]
    const returning = `id, ${columns.filter((column) => column !== 'start_date' && column !== 'end_date').join(', ')}, to_char(start_date, 'YYYY-MM-DD') AS start_date, to_char(end_date, 'YYYY-MM-DD') AS end_date`
    router.get(`/${resource}`, async (_req, res) => {
      try {
        const { rows } = await pool.query(`SELECT ${returning} FROM ${resource} ORDER BY title, id`)
        res.json(rows)
      } catch (err) {
        console.error(err)
        res.status(500).json({ error: `Failed to fetch ${resource}.` })
      }
    })

    for (const method of ['post', 'put']) {
      router[method](`/${resource}${method === 'put' ? '/:id' : ''}`, async (req, res) => {
        if (method === 'put' && !uuidPattern.test(req.params.id)) return res.status(400).json({ error: 'Invalid id.' })
        const error = validate(req.body, resource)
        if (error) return res.status(400).json({ error })
        const writeColumns = method === 'put' && req.body.end_date === undefined
          ? columns.filter((column) => column !== 'end_date')
          : columns
        const values = writeColumns.map((column) => column === 'title' || column.endsWith('_code') ? req.body[column].trim() : (column === 'end_date' ? req.body[column] ?? null : req.body[column]))
        const sql = method === 'post'
          ? `INSERT INTO ${resource} (${writeColumns.join(', ')}) VALUES (${writeColumns.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING ${returning}`
          : `UPDATE ${resource} SET ${writeColumns.map((column, i) => `${column} = $${i + 1}`).join(', ')} WHERE id = $${writeColumns.length + 1} RETURNING ${returning}`
        if (method === 'put') values.push(req.params.id)
        try {
          const { rows } = await pool.query(sql, values)
          if (!rows.length) return res.status(404).json({ error: 'Record not found.' })
          return res.status(method === 'post' ? 201 : 200).json(rows[0])
        } catch (err) {
          if (err.code === '23505') return res.status(409).json({ error: 'That code already exists.' })
          if (err.code === '23503') return res.status(400).json({ error: 'The selected plan does not exist.' })
          if (err.code === '23514') return res.status(400).json({ error: 'end_date must not precede start_date.' })
          console.error(err)
          return res.status(500).json({ error: `Failed to save ${resource}.` })
        }
      })
    }

    router.delete(`/${resource}/:id`, async (req, res) => {
      if (!uuidPattern.test(req.params.id)) return res.status(400).json({ error: 'Invalid id.' })
      try {
        const { rows } = await pool.query(`DELETE FROM ${resource} WHERE id = $1 RETURNING id`, [req.params.id])
        if (!rows.length) return res.status(404).json({ error: 'Record not found.' })
        return res.status(204).end()
      } catch (err) {
        console.error(err)
        return res.status(500).json({ error: `Failed to delete ${resource}.` })
      }
    })
  }
  app.use('/api/admin', router)
}
