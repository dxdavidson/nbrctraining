import express from 'express'
import { drillCodePattern, drillColumns } from './drills.js'

function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'A JSON object is required.'
  if (typeof body.drill_code !== 'string' || !drillCodePattern.test(body.drill_code)) return 'Drill code must contain lowercase letters, numbers and single hyphens.'
  if (body.category !== 'ergo' && body.category !== 'on-the-water') return 'A valid category is required.'
  if (typeof body.title !== 'string' || !body.title.trim()) return 'Title is required.'
  if (typeof body.description !== 'string') return 'Description must be text.'
  if (typeof body.video_url !== 'string' || !/^https?:\/\//.test(body.video_url.trim())) return 'A valid HTTP(S) video URL is required.'
  try {
    const url = new URL(body.video_url)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'A valid HTTP(S) video URL is required.'
  } catch {
    return 'A valid HTTP(S) video URL is required.'
  }
  if (!Number.isInteger(body.sort_order) || body.sort_order < -2147483648 || body.sort_order > 2147483647) {
    return 'Sort order must be a whole number between -2147483648 and 2147483647.'
  }
  return null
}

export function registerAdminDrillRoutes(app, pool, requireImportToken) {
  const router = express.Router()
  router.use((req, res, next) => {
    if (requireImportToken(req, res)) next()
  }, express.json({ limit: '1mb' }))

  router.get('/', async (_req, res) => {
    try {
      const { rows } = await pool.query(`SELECT ${drillColumns} FROM drills ORDER BY category, sort_order, title, drill_code`)
      res.json(rows)
    } catch (error) {
      console.error(error)
      res.status(500).json({ error: 'Failed to fetch drills.' })
    }
  })

  for (const method of ['post', 'put']) {
    router[method](method === 'post' ? '/' : '/:code', async (req, res) => {
      if (method === 'put' && !drillCodePattern.test(req.params.code)) return res.status(400).json({ error: 'Invalid drill code.' })
      const error = validate(req.body)
      if (error) return res.status(400).json({ error })
      if (method === 'put' && req.body.drill_code !== req.params.code) {
        return res.status(400).json({ error: 'Drill codes cannot be changed because they are used in links.' })
      }
      const values = [req.body.drill_code, req.body.category, req.body.title.trim(), req.body.description, req.body.video_url.trim(), req.body.sort_order]
      const sql = method === 'post'
        ? `INSERT INTO drills (${drillColumns}) VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${drillColumns}`
        : `UPDATE drills SET category = $2, title = $3, description = $4, video_url = $5, sort_order = $6 WHERE drill_code = $1 RETURNING ${drillColumns}`
      try {
        const { rows } = await pool.query(sql, values)
        if (!rows.length) return res.status(404).json({ error: 'Drill not found.' })
        return res.status(method === 'post' ? 201 : 200).json(rows[0])
      } catch (caught) {
        if (caught.code === '23505') return res.status(409).json({ error: 'That drill code already exists.' })
        console.error(caught)
        return res.status(500).json({ error: 'Failed to save drill.' })
      }
    })
  }

  router.delete('/:code', async (req, res) => {
    if (!drillCodePattern.test(req.params.code)) return res.status(400).json({ error: 'Invalid drill code.' })
    try {
      const { rows } = await pool.query('DELETE FROM drills WHERE drill_code = $1 RETURNING drill_code', [req.params.code])
      if (!rows.length) return res.status(404).json({ error: 'Drill not found.' })
      return res.status(204).end()
    } catch (error) {
      console.error(error)
      return res.status(500).json({ error: 'Failed to delete drill.' })
    }
  })
  app.use('/api/admin/drills', router)
}
