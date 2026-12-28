export const drillCodePattern = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const drillColumns = 'drill_code, category, title, description, video_url, sort_order'

export function registerDrillRoutes(app, pool) {
  app.get('/api/drills', async (req, res) => {
    const category = req.query.category
    if (category !== 'ergo' && category !== 'on-the-water') {
      return res.status(400).json({ error: 'A valid drill category is required.' })
    }
    try {
      const { rows } = await pool.query(
        `SELECT ${drillColumns}
         FROM drills WHERE category = $1 ORDER BY sort_order, title, drill_code`,
        [category]
      )
      res.json(rows)
    } catch (error) {
      console.error(error)
      res.status(500).json({ error: 'Failed to fetch drills.' })
    }
  })

  app.get('/api/drills/:code', async (req, res) => {
    if (!drillCodePattern.test(req.params.code)) {
      return res.status(400).json({ error: 'Invalid drill code.' })
    }
    try {
      const { rows } = await pool.query(
        `SELECT ${drillColumns}
         FROM drills WHERE drill_code = $1`,
        [req.params.code]
      )
      if (!rows.length) return res.status(404).json({ error: 'Drill not found.' })
      res.json(rows[0])
    } catch (error) {
      console.error(error)
      res.status(500).json({ error: 'Failed to fetch drill.' })
    }
  })
}
