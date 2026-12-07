#!/usr/bin/env node
// Minimal CORS proxy for OpenAI-compatible endpoints that refuse browser requests
// (OpenCode Zen / Go is one of them: it answers 404 to the CORS preflight).
//
// Usage:
//   node tools/cors-proxy.mjs                                  # -> opencode.ai/zen
//   UPSTREAM=https://api.example.com node tools/cors-proxy.mjs
//
// Then in the app: provider "Custom", base URL http://127.0.0.1:8788/v1
// Your API key is forwarded untouched; nothing is logged or stored.

import http from 'node:http'

const upstream = (process.env.UPSTREAM || 'https://opencode.ai/zen').replace(/\/+$/, '')
const port = Number(process.env.PORT || 8788)
const host = '127.0.0.1'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-api-key, accept',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS)
    res.end()
    return
  }

  const target = upstream + (req.url || '/')
  try {
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req)

    const upstreamResp = await fetch(target, {
      method: req.method,
      headers: {
        'Content-Type': req.headers['content-type'] || 'application/json',
        ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
        ...(req.headers['x-api-key'] ? { 'x-api-key': req.headers['x-api-key'] } : {}),
        Accept: 'application/json',
        'User-Agent': 'tier-list-maker-local-proxy',
      },
      body,
    })

    const payload = Buffer.from(await upstreamResp.arrayBuffer())
    res.writeHead(upstreamResp.status, {
      ...CORS,
      'Content-Type': upstreamResp.headers.get('content-type') || 'application/json',
      'Content-Length': payload.length,
    })
    res.end(payload)
    console.log(`${req.method} ${req.url} -> ${upstreamResp.status}`)
  } catch (err) {
    res.writeHead(502, { ...CORS, 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: { message: `Proxy could not reach ${target}: ${err.message}` } }))
    console.error(`failed ${req.method} ${req.url}: ${err.message}`)
  }
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} is already in use. Pick another one:\n` +
        `  PORT=8799 npm run proxy\n` +
        `then use http://127.0.0.1:8799/v1 as the base URL in the app.`,
    )
    process.exit(1)
  }
  throw err
})

server.listen(port, host, () => {
  console.log(`CORS proxy ready: http://${host}:${port}/v1 -> ${upstream}`)
  console.log('In the app: provider "Custom", base URL http://127.0.0.1:8788/v1, your own key and model id.')
  console.log('Ctrl+C to stop.')
})
