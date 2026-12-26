import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import express from 'express'
import { registerAdminPlanRoutes } from './adminPlans.js'
import { requireImportToken } from './importAuth.js'

const id = '11111111-1111-4111-8111-111111111111'
const plan = { plan_code: 'P1', title: 'Plan', description: null, start_date: null, published: false }
const block = { plan_id: id, block_code: 'B1', title: 'Block', description: null, start_date: '2026-01-01', published: false }
let server
let url
let queries = []
let result = { rows: [] }
let originalToken

before(async () => {
  originalToken = process.env.IMPORT_TOKEN
  process.env.IMPORT_TOKEN = 'test-token'
  const app = express()
  registerAdminPlanRoutes(app, {
    async query(sql, values) {
      queries.push({ sql, values })
      if (result instanceof Error) throw result
      return result
    },
  }, requireImportToken)
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  url = `http://127.0.0.1:${server.address().port}/api/admin`
})

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  if (originalToken === undefined) delete process.env.IMPORT_TOKEN
  else process.env.IMPORT_TOKEN = originalToken
})

function call(path, method = 'GET', body, token = 'test-token') {
  return fetch(`${url}${path}`, {
    method,
    headers: { 'X-Import-Token': token, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

test('all admin operations require the import token before querying', async () => {
  queries = []
  for (const resource of ['plans', 'blocks']) {
    for (const [method, path, body] of [
      ['GET', `/${resource}`, undefined],
      ['POST', `/${resource}`, {}],
      ['PUT', `/${resource}/${id}`, {}],
      ['DELETE', `/${resource}/${id}`, undefined],
    ]) {
      assert.equal((await call(path, method, body, 'wrong')).status, 401)
    }
  }
  assert.equal(queries.length, 0)
  delete process.env.IMPORT_TOKEN
  assert.equal((await call('/plans')).status, 503)
  process.env.IMPORT_TOKEN = 'test-token'
})

test('lists unpublished records and creates, updates and deletes both resources', async () => {
  for (const [resource, value] of [['plans', plan], ['blocks', block]]) {
    queries = []
    result = { rows: [{ id, ...value }] }
    let response = await call(`/${resource}`)
    assert.deepEqual(await response.json(), [{ id, ...value }])
    assert.doesNotMatch(queries[0].sql, /WHERE.*published/i)
    response = await call(`/${resource}`, 'POST', value)
    assert.equal(response.status, 201)
    assert.deepEqual(await response.json(), { id, ...value })
    assert.match(queries[1].sql, /^INSERT INTO/)
    response = await call(`/${resource}/${id}`, 'PUT', value)
    assert.equal(response.status, 200)
    assert.equal(queries[2].values.at(-1), id)
    response = await call(`/${resource}/${id}`, 'DELETE')
    assert.equal(response.status, 204)
    assert.deepEqual(queries[3].values, [id])
    result = { rows: [] }
    assert.equal((await call(`/${resource}/${id}`, 'PUT', value)).status, 404)
    assert.equal((await call(`/${resource}/${id}`, 'DELETE')).status, 404)
  }
})

test('rejects invalid values and reports conflicts and missing parent plans', async () => {
  queries = []
  for (const [path, value] of [
    ['/plans', { ...plan, plan_code: ' ' }],
    ['/plans', { ...plan, start_date: '2026-02-30' }],
    ['/plans', { ...plan, published: 'false' }],
    ['/blocks', { ...block, plan_id: 'invalid' }],
  ]) {
    assert.equal((await call(path, 'POST', value)).status, 400)
  }
  assert.equal((await call('/plans/not-a-uuid', 'DELETE')).status, 400)
  assert.equal(queries.length, 0)
  result = Object.assign(new Error('duplicate'), { code: '23505' })
  assert.equal((await call('/plans', 'POST', plan)).status, 409)
  result = Object.assign(new Error('foreign key'), { code: '23503' })
  assert.equal((await call('/blocks', 'POST', block)).status, 400)
})
