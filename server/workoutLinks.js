export function registerWorkoutLinkRoutes(app, pool) {
  app.get('/api/workout-link', async (req, res) => {
    const codes = [req.query.plan_code, req.query.block_code, req.query.workout_code]
    if (codes.some((code) => typeof code !== 'string' || !code.trim())) {
      return res.status(400).json({ error: 'plan_code, block_code, and workout_code are required.' })
    }

    try {
      const { rows } = await pool.query(
        `SELECT p.id AS plan_id, b.id AS block_id, w.id AS workout_id, w.ergdata_url
         FROM workouts w
         JOIN blocks b ON b.id = w.block_id
         JOIN plans p ON p.id = b.plan_id
         WHERE p.plan_code = $1 AND b.block_code = $2 AND w.workout_code = $3
           AND p.published = TRUE AND b.published = TRUE`,
        codes
      )
      if (rows.length === 0) return res.status(404).json({ error: 'Workout not found or not published.' })
      res.json(rows[0])
    } catch (err) {
      console.error(err)
      res.status(500).json({ error: 'Failed to resolve workout link.' })
    }
  })
}
