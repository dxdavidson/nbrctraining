import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import express from 'express'
import { registerWorkoutLinkRoutes } from './workoutLinks.js'

let server
let url
let queries = []
let result = { rows: [] }

before(async () => {
  const app = express()
  registerWorkoutLinkRoutes(app, {
    async query(sql, values) {
      queries.push({ sql, values })
      if (result instanceof Error) throw result
      return result
    },
  })
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  url = `http://127.0.0.1:${server.address().port}/api/workout-link`
})

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
})

test('resolves exact codes only within published plans and blocks', async () => {
  queries = []
  result = { rows: [{ plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: 'https://example.com/ergdata' }] }
  const response = await fetch(`${url}?plan_code=P%201&block_code=B%26B&workout_code=Warmup`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), result.rows[0])
  assert.deepEqual(queries[0].values, ['P 1', 'B&B', 'Warmup'])
  assert.match(queries[0].sql, /p\.published = TRUE AND b\.published = TRUE/)
  assert.match(queries[0].sql, /w\.ergdata_url/)
  assert.match(queries[0].sql, /p\.plan_code = \$1 AND b\.block_code = \$2 AND w\.workout_code = \$3/)
})

test('returns a null ErgData URL when none is attached', async () => {
  result = { rows: [{ plan_id: 'p1', block_id: 'b1', workout_id: 'w1', ergdata_url: null }] }
  const response = await fetch(`${url}?plan_code=P&block_code=B&workout_code=W`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), result.rows[0])
})

test('rejects missing and repeated codes and returns 404 for unavailable workouts', async () => {
  queries = []
  assert.equal((await fetch(`${url}?plan_code=P&block_code=B`)).status, 400)
  assert.equal((await fetch(`${url}?plan_code=P&plan_code=Q&block_code=B&workout_code=W`)).status, 400)
  assert.equal(queries.length, 0)
  result = { rows: [] }
  const response = await fetch(`${url}?plan_code=P&block_code=B&workout_code=W`)
  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { error: 'Workout not found or not published.' })
})
