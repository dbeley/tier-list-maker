// Parsing of LLM output. Pure functions: no network, no DOM — unit tested.

const MAX_ITEMS = 80

function stripFences(text) {
  return String(text || '')
    .replace(/^\s*```(?:json)?/i, '')
    .replace(/```\s*$/i, '')
    .trim()
}

function firstJsonBlock(text) {
  const s = stripFences(text)
  // already pure JSON
  if (/^[[{]/.test(s)) return s
  // otherwise grab the outermost array/object
  const startArr = s.indexOf('[')
  const startObj = s.indexOf('{')
  const start = [startArr, startObj].filter((i) => i >= 0).sort((a, b) => a - b)[0]
  if (start === undefined) return null
  const open = s[start]
  const close = open === '[' ? ']' : '}'
  let depth = 0
  for (let i = start; i < s.length; i++) {
    if (s[i] === open) depth++
    else if (s[i] === close) {
      depth--
      if (depth === 0) return s.slice(start, i + 1)
    }
  }
  return null
}

function cleanName(value) {
  return String(value ?? '')
    .replace(/^[\s\-*•\d.)]+/, '')
    .replace(/[*_`"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
}

function cleanQuery(value) {
  return String(value ?? '')
    .replace(/[*_`"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
}

function fromEntry(entry) {
  if (typeof entry === 'string') {
    const name = cleanName(entry)
    return name ? { name, query: name } : null
  }
  if (entry && typeof entry === 'object') {
    const name = cleanName(entry.name ?? entry.title ?? entry.label ?? entry.item)
    if (!name) return null
    const query = cleanQuery(entry.query ?? entry.search ?? entry.imageQuery ?? '') || name
    return { name, query }
  }
  return null
}

/**
 * Parse a model answer into [{ name, query }].
 * Accepts: {"items":[...]}, [...], {"list":[...]}, numbered lines, bullet lists.
 */
export function parseItemList(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return []

  const out = []
  const seen = new Set()
  const push = (entry) => {
    const item = fromEntry(entry)
    if (!item) return
    const key = item.name.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(item)
  }

  const block = firstJsonBlock(text)
  if (block) {
    try {
      const parsed = JSON.parse(block)
      const list = Array.isArray(parsed)
        ? parsed
        : parsed.items || parsed.list || parsed.data || parsed.results || null
      if (Array.isArray(list)) {
        list.forEach(push)
      } else if (parsed && typeof parsed === 'object') {
        // {"Ubuntu": "...", "Debian": "..."} style
        Object.keys(parsed).forEach((k) => push(k))
      }
    } catch {
      /* fall through to line parsing */
    }
  }

  if (out.length === 0) {
    text
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-*•\d.)]+\s*/, '').trim())
      .filter((line) => line && line.length <= 60 && !/[{}[\]]/.test(line))
      .forEach(push)
  }

  return out.slice(0, MAX_ITEMS)
}
