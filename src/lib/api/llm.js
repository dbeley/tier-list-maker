// LLM provider layer for the "generate items" feature.
//
// A static GitHub Pages app can only call APIs that send CORS headers.
// These were verified from a browser: OpenRouter, Groq, DeepSeek, Mistral,
// Together, xAI, Gemini (OpenAI-compatible) and HuggingFace router work.
// opencode.ai/zen/* does NOT answer preflight requests, so it is listed for
// documentation but routed through the optional local proxy (npm run proxy).

import { parseItemList } from './llmParse.js'

export const LLM_PRESETS = [
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    modelHint: 'google/gemini-2.0-flash-001',
    keyUrl: 'https://openrouter.ai/keys',
    browserOk: true,
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    modelHint: 'llama-3.3-70b-versatile',
    keyUrl: 'https://console.groq.com/keys',
    browserOk: true,
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    modelHint: 'deepseek-chat',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    browserOk: true,
  },
  {
    id: 'mistral',
    label: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    modelHint: 'mistral-small-latest',
    keyUrl: 'https://console.mistral.ai/api-keys',
    browserOk: true,
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    modelHint: 'gemini-2.0-flash',
    keyUrl: 'https://aistudio.google.com/apikey',
    browserOk: true,
  },
  {
    id: 'together',
    label: 'Together AI',
    baseUrl: 'https://api.together.xyz/v1',
    modelHint: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    browserOk: true,
  },
  {
    id: 'hf',
    label: 'HuggingFace router',
    baseUrl: 'https://router.huggingface.co/v1',
    modelHint: '',
    keyUrl: 'https://huggingface.co/settings/tokens',
    browserOk: true,
  },
  {
    id: 'opencode',
    label: 'OpenCode Zen / Go',
    baseUrl: 'https://opencode.ai/zen/v1',
    modelHint: 'deepseek-v4-flash',
    keyUrl: 'https://opencode.ai/auth',
    browserOk: false,
    note:
      'opencode.ai refuses browser requests (no CORS headers), so this page cannot call it directly. ' +
      'Run "npm run proxy" and open the 127.0.0.1 URL it prints: that serves this app and the API ' +
      'on the same origin, using the key you already have locally.',
  },
  {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    baseUrl: '',
    modelHint: '',
    browserOk: true,
  },
]

export const PROXY_BASE_URL = 'http://127.0.0.1:8788/v1'

/**
 * When the app itself is served by `npm run proxy` (local mode), the API lives on
 * the same origin, so use a relative URL: no CORS, no mixed content, no
 * local-network permission prompt.
 */
export function defaultProxyBaseUrl() {
  if (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
    return `${location.origin}/v1`
  }
  return PROXY_BASE_URL
}

export function presetById(id) {
  return LLM_PRESETS.find((p) => p.id === id) || LLM_PRESETS[0]
}

export function normalizeBaseUrl(baseUrl) {
  return String(baseUrl || '').trim().replace(/\/+$/, '')
}

function chatUrl(baseUrl) {
  const base = normalizeBaseUrl(baseUrl)
  if (!base) throw new Error('Base URL is required')
  if (/\/chat\/completions$/.test(base)) return base
  return `${base}/chat/completions`
}

/** Human-readable error, especially for CORS (the #1 static-host failure). */
export function describeError(err) {
  if (!err) return 'Unknown error'
  if (err.name === 'AbortError') return 'Cancelled.'
  const msg = String(err.message || err)
  if (err instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(msg)) {
    return (
      'Network request blocked. Either the API does not accept browser requests (CORS), or the browser ' +
      'refused to reach a local address from this page. Easiest fix: run "npm run proxy" and open the ' +
      'http://127.0.0.1:8788/ URL it prints — the app and the API are then on one origin.'
    )
  }
  if (/401|403/.test(msg)) return `Authentication failed (${msg}). Check the API key.`
  if (/404/.test(msg)) return `Endpoint or model not found (${msg}). Check the base URL and model id.`
  if (/429/.test(msg)) return `Rate limited (${msg}). Wait a moment or pick another model.`
  return msg
}

async function readError(resp) {
  let detail = ''
  try {
    const text = await resp.text()
    try {
      const j = JSON.parse(text)
      detail = j.error?.message || j.message || j.error || text
    } catch {
      detail = text
    }
  } catch {
    /* ignore */
  }
  const err = new Error(`${resp.status} ${detail || resp.statusText}`.trim())
  err.status = resp.status
  return err
}

export async function listModels({ baseUrl, apiKey }, signal) {
  const base = normalizeBaseUrl(baseUrl)
  const resp = await fetch(`${base}/models`, {
    signal,
    headers: { Accept: 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
  })
  if (!resp.ok) throw await readError(resp)
  const data = await resp.json()
  const list = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []
  return list.map((m) => m.id || m.name).filter(Boolean).sort()
}

function buildPrompt({ topic, count, extra, language }) {
  const system =
    'You generate item lists for a tier list maker. ' +
    'Reply with strict JSON only: no prose, no markdown, no code fences.'
  const user = [
    `Topic: ${topic}`,
    `How many items: ${count}`,
    language ? `Language for the names: ${language}` : '',
    extra ? `Extra instructions: ${extra}` : '',
    '',
    'Return exactly this shape:',
    '{"items":[{"name":"Ubuntu","query":"ubuntu"}]}',
    '',
    'Rules:',
    '- "name" is what a person writes on the tier list (max 40 characters).',
    '- "query" is 1 to 3 words that will find its logo or official image (brand or product name, never the word "logo").',
    '- Items must be distinct, well known and directly relevant to the topic.',
    '- Order them from most to least famous.',
    '- Do not invent products and do not add a trailing explanation.',
  ]
    .filter((l) => l !== '')
    .join('\n')

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

/**
 * Ask the model for a list of items.
 * Returns { items: [{name, query}], raw }.
 */
export async function generateItems(options, { baseUrl, apiKey, model }, signal) {
  const url = chatUrl(baseUrl)
  const body = {
    model,
    messages: buildPrompt(options),
    temperature: 0.5,
  }

  const send = (payload) =>
    fetch(url, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify(payload),
    })

  let resp = await send({ ...body, response_format: { type: 'json_object' } })
  if (!resp.ok && (resp.status === 400 || resp.status === 404 || resp.status === 422)) {
    // some providers/models reject response_format: retry without it
    resp = await send(body)
  }
  if (!resp.ok) throw await readError(resp)

  const data = await resp.json()
  const choice = data?.choices?.[0]
  const content =
    choice?.message?.content ??
    choice?.text ??
    (typeof data?.output_text === 'string' ? data.output_text : '')

  if (!content) throw new Error('The model returned an empty answer.')

  const items = parseItemList(typeof content === 'string' ? content : JSON.stringify(content))
  if (!items.length) throw new Error('Could not read an item list from the model answer.')
  return { items, raw: content }
}
