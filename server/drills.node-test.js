import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import express from 'express'
import { registerDrillRoutes } from './drills.js'

let server
let url
let queries = []
let rows = []

before(async () => {
  const app = express()
  registerDrillRoutes(app, {
    async query(sql, values) {
      queries.push({ sql, values })
      return { rows }
    },
  })
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  url = `http://127.0.0.1:${server.address().port}/api/drills`
})

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
})

test('lists drills in the requested category', async () => {
  queries = []
  rows = [{ drill_code: 'pick-drill', category: 'ergo' }]
  const response = await fetch(`${url}?category=ergo`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), rows)
  assert.deepEqual(queries[0].values, ['ergo'])
  assert.match(queries[0].sql, /WHERE category = \$1 ORDER BY sort_order/)
  assert.equal((await fetch(`${url}?category=invalid`)).status, 400)
  assert.equal((await fetch(`${url}?category=ergo&category=on-the-water`)).status, 400)
  assert.equal(queries.length, 1)
})

test('resolves a drill by code and distinguishes missing and invalid codes', async () => {
  queries = []
  rows = [{ drill_code: 'pick-drill', title: 'Pick Drill' }]
  let response = await fetch(`${url}/pick-drill`)
  assert.deepEqual(await response.json(), rows[0])
  assert.deepEqual(queries[0].values, ['pick-drill'])
  rows = []
  response = await fetch(`${url}/missing`)
  assert.equal(response.status, 404)
  response = await fetch(`${url}/INVALID`)
  assert.equal(response.status, 400)
  assert.equal(queries.length, 2)
})
