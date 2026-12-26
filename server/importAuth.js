import { timingSafeEqual } from 'node:crypto'

export function requireImportToken(req, res) {
  const configuredToken = process.env.IMPORT_TOKEN
  const suppliedToken = req.get('x-import-token')
  if (!configuredToken) {
    res.status(503).json({ error: 'CSV import is not configured on the server.' })
    return false
  }
  const configuredBytes = Buffer.from(configuredToken)
  const suppliedBytes = Buffer.from(suppliedToken ?? '')
  if (configuredBytes.length !== suppliedBytes.length || !timingSafeEqual(configuredBytes, suppliedBytes)) {
    res.status(401).json({ error: 'Invalid import token.' })
    return false
  }
  return true
}
