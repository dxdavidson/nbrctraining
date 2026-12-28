import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import express from 'express'
import { registerAdminDrillRoutes } from './adminDrills.js'
import { requireImportToken } from './importAuth.js'

const drill = {
  drill_code: 'pick-drill', category: 'ergo', title: 'Pick Drill',
  description: '**Arms only**', video_url: 'https://youtu.be/example', sort_order: 10,
}
let server
let url
let queries = []
let result = { rows: [] }
let originalToken

before(async () => {
  originalToken = process.env.IMPORT_TOKEN
  process.env.IMPORT_TOKEN = 'test-token'
  const app = express()
  registerAdminDrillRoutes(app, {
    async query(sql, values) {
      queries.push({ sql, values })
      if (result instanceof Error) throw result
      return result
    },
  }, requireImportToken)
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  url = `http://127.0.0.1:${server.address().port}/api/admin/drills`
})

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  if (originalToken === undefined) delete process.env.IMPORT_TOKEN
  else process.env.IMPORT_TOKEN = originalToken
})

function call(path = '', method = 'GET', body, token = 'test-token') {
  return fetch(`${url}${path}`, {
    method,
    headers: { 'X-Import-Token': token, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

test('requires authentication for all drill operations', async () => {
  queries = []
  for (const [path, method, body] of [['', 'GET'], ['', 'POST', drill], ['/pick-drill', 'PUT', drill], ['/pick-drill', 'DELETE']]) {
    assert.equal((await call(path, method, body, 'wrong')).status, 401)
  }
  assert.equal(queries.length, 0)
})

test('lists, creates, edits and deletes drills using parameterized queries', async () => {
  queries = []
  result = { rows: [drill] }
  let response = await call()
  assert.deepEqual(await response.json(), [drill])
  assert.match(queries[0].sql, /ORDER BY category, sort_order/)
  response = await call('', 'POST', drill)
  assert.equal(response.status, 201)
  assert.deepEqual(await response.json(), drill)
  assert.deepEqual(queries[1].values, Object.values(drill))
  response = await call('/pick-drill', 'PUT', { ...drill, category: 'on-the-water', title: ' Catch ' })
  assert.equal(response.status, 200)
  assert.deepEqual(queries[2].values, ['pick-drill', 'on-the-water', 'Catch', '**Arms only**', 'https://youtu.be/example', 10])
  response = await call('/pick-drill', 'DELETE')
  assert.equal(response.status, 204)
  assert.deepEqual(queries[3].values, ['pick-drill'])
})

test('rejects invalid input and prevents changing stable drill codes', async () => {
  queries = []
  for (const value of [
    { ...drill, drill_code: 'Bad Code' },
    { ...drill, category: 'other' },
    { ...drill, title: ' ' },
    { ...drill, description: null },
    { ...drill, video_url: 'javascript:alert(1)' },
    { ...drill, video_url: 'https://[' },
    { ...drill, video_url: 'HTTP://example.com' },
    { ...drill, sort_order: 1.5 },
    { ...drill, sort_order: 2147483648 },
  ]) {
    assert.equal((await call('', 'POST', value)).status, 400)
  }
  assert.equal((await call('/pick-drill', 'PUT', { ...drill, drill_code: 'new-code' })).status, 400)
  assert.equal((await call('/BAD', 'DELETE')).status, 400)
  assert.equal(queries.length, 0)
})

test('reports duplicate and missing drills without hiding database failures', async () => {
  result = Object.assign(new Error('duplicate'), { code: '23505' })
  assert.equal((await call('', 'POST', drill)).status, 409)
  result = { rows: [] }
  assert.equal((await call('/pick-drill', 'PUT', drill)).status, 404)
  assert.equal((await call('/pick-drill', 'DELETE')).status, 404)
})
