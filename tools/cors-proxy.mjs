#!/usr/bin/env node
// Local mode for APIs that refuse browser requests.
//
// opencode.ai/zen/* answers 404 to the CORS preflight, so a page served from
// GitHub Pages cannot call it. Browsers also block https:// -> http://127.0.0.1
// unless the user grants the "local network access" permission. This script
// sidesteps both by serving the built app and the API from the same origin:
//
//   npm run build && npm run proxy     # then open http://127.0.0.1:8788/
//
// Everything is then same-origin: no CORS, no mixed content, no permission
// prompt. The API key is read from your environment (see loadKey) so it never
// has to be typed into the page, and it is never printed.

import http from 'node:http'
import { readFileSync, createReadStream, existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const distDir = resolve(process.env.DIST || join(here, '..', 'dist'))

const upstream = (process.env.UPSTREAM || 'https://opencode.ai/zen').replace(/\/+$/, '')
const port = Number(process.env.PORT || 8788)
const host = process.env.HOST || '127.0.0.1'
const apiPrefix = '/v1'

const APP_ORIGINS = (process.env.ALLOW_ORIGIN || 'https://dbeley.github.io')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

const KEY_VARS = ['OPENCODE_API_KEY', 'OPENCODE_GO_API_KEY', 'OPENCODE_ZEN_API_KEY']

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
}

function baseHeaders() {
  return {
    'Access-Control-Allow-Headers': 'authorization, content-type, x-api-key, accept',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Access-Control-Allow-Private-Network': 'true',
  }
}

function parseEnvFile(path) {
  const out = {}
  try {
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      if (line.trim().startsWith('#')) continue
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (!m) continue
      let value = m[2]
      if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1)
      out[m[1]] = value
    }
  } catch {
    /* no file */
  }
  return out
}

function loadKey() {
  for (const name of KEY_VARS) {
    if (process.env[name]) return { key: process.env[name], source: `$${name}` }
  }
  for (const file of [join(homedir(), '.hermes', '.env'), join(homedir(), '.config', 'hermes', '.env')]) {
    const env = parseEnvFile(file)
    for (const name of KEY_VARS) {
      if (env[name]) return { key: env[name], source: file }
    }
  }
  // OpenCode CLI credential store, if present
  for (const file of [
    join(homedir(), '.local', 'share', 'opencode', 'auth.json'),
    join(homedir(), '.config', 'opencode', 'auth.json'),
  ]) {
    try {
      const auth = JSON.parse(readFileSync(file, 'utf8'))
      for (const [provider, value] of Object.entries(auth)) {
        if (!/opencode/i.test(provider)) continue
        const key = value?.key || value?.access || value?.apiKey
        if (key) return { key, source: `${file} (${provider})` }
      }
    } catch {
      /* ignore */
    }
  }
  return { key: '', source: '' }
}

const { key: fallbackKey, source: keySource } = loadKey()

function originAllowed(origin) {
  if (!origin) return true // curl / scripts
  if (APP_ORIGINS.includes(origin)) return true
  return /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)
}

function readBody(req) {
  return new Promise((resolve_, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve_(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function sendFile(res, filePath, headers, status = 200) {
  const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream'
  const size = statSync(filePath).size
  res.writeHead(status, {
    ...headers,
    'Content-Type': type,
    'Content-Length': size,
    'Cache-Control': filePath.endsWith('index.html') ? 'no-cache' : 'public, max-age=3600',
  })
  createReadStream(filePath).pipe(res)
}

function serveApp(req, res, headers) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  if (urlPath.includes('..')) {
    res.writeHead(403, { ...headers, 'Content-Type': 'text/plain' })
    res.end('forbidden')
    return
  }
  const relative = normalize(urlPath).replace(/^[/\\]+/, '')
  let filePath = join(distDir, relative)

  // never escape dist/
  if (!resolve(filePath).startsWith(distDir + sep) && resolve(filePath) !== distDir) {
    res.writeHead(403, { ...headers, 'Content-Type': 'text/plain' })
    res.end('forbidden')
    return
  }
  if (existsSync(filePath) && statSync(filePath).isFile()) {
    sendFile(res, filePath, headers)
    return
  }
  // SPA fallback — but a missing asset must 404, not return HTML
  const looksLikeFile = /\.[a-z0-9]{2,5}$/i.test(relative)
  const index = join(distDir, 'index.html')
  if (!looksLikeFile && existsSync(index)) {
    sendFile(res, index, headers)
    return
  }
  res.writeHead(404, { ...headers, 'Content-Type': 'text/plain' })
  res.end(existsSync(join(distDir, 'index.html')) ? 'not found' : 'dist/ not found — run "npm run build" first.')
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin
  const headers = baseHeaders()
  const path = (req.url || '/').split('?')[0]

  const isApi = path === apiPrefix || path.startsWith(apiPrefix + '/')

  if (isApi) {
    if (!originAllowed(origin)) {
      res.writeHead(403, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { message: `Origin ${origin} is not allowed by this proxy` } }))
      console.warn(`blocked ${origin || 'unknown origin'} ${req.method} ${req.url}`)
      return
    }
    if (origin) {
      headers['Access-Control-Allow-Origin'] = origin
      headers.Vary = 'Origin'
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, headers)
      res.end()
      return
    }
  } else if (req.method === 'GET' || req.method === 'HEAD') {
    serveApp(req, res, headers)
    return
  } else {
    res.writeHead(404, { ...headers, 'Content-Type': 'text/plain' })
    res.end('not found')
    return
  }

  const authorization = req.headers.authorization || (fallbackKey ? `Bearer ${fallbackKey}` : '')
  // UPSTREAM is the API root as documented (default https://opencode.ai/zen),
  // and the client calls /v1/... — so keep /v1 unless the upstream already has it.
  const suffix = upstream.endsWith('/v1') ? path.replace(/^\/v1/, '') : path
  const query = (req.url || '').includes('?') ? '?' + (req.url || '').split('?')[1] : ''
  const target = upstream + suffix + query

  try {
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req)

    const upstreamResp = await fetch(target, {
      method: req.method,
      headers: {
        'Content-Type': req.headers['content-type'] || 'application/json',
        ...(authorization ? { Authorization: authorization } : {}),
        ...(req.headers['x-api-key'] ? { 'x-api-key': req.headers['x-api-key'] } : {}),
        Accept: 'application/json',
        'User-Agent': 'tier-list-maker-local-proxy',
      },
      body,
    })

    const payload = Buffer.from(await upstreamResp.arrayBuffer())
    headers['Content-Type'] = upstreamResp.headers.get('content-type') || 'application/json'
    headers['Content-Length'] = payload.length
    res.writeHead(upstreamResp.status, headers)
    res.end(payload)
    console.log(`${req.method} ${req.url} -> ${upstreamResp.status}`)
  } catch (err) {
    headers['Content-Type'] = 'application/json'
    res.writeHead(502, headers)
    res.end(JSON.stringify({ error: { message: `Proxy could not reach ${target}: ${err.message}` } }))
    console.error(`failed ${req.method} ${req.url}: ${err.message}`)
  }
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} is already in use. Pick another one:\n` +
        `  PORT=8799 npm run proxy\n` +
        `then open http://127.0.0.1:8799/ instead.`,
    )
    process.exit(1)
  }
  throw err
})

server.listen(port, host, () => {
  const base = `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}`
  console.log('')
  console.log(`  Open  ${base}/`)
  console.log('')
  console.log(`  App        ${distDir}`)
  console.log(`  API        ${base}/v1  ->  ${upstream}`)
  console.log(`  API key    ${fallbackKey ? `found in ${keySource}` : 'none found — paste one in the app'}`)
  console.log(`  Origins    ${APP_ORIGINS.join(', ')} + localhost`)
  console.log('')
  console.log('  In the app: Generate with AI -> OpenCode Zen -> "Use local proxy".')
  console.log('  Ctrl+C to stop.')
})
