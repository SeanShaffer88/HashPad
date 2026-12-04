(() => {
// Pure document helpers. No DOM access, storage, network, or background work.
const THEMES = ['crimson', 'gruvbox', 'paper']
const TEMPLATES = {
  prompt: '# AI Prompt Blueprint\n\n## Goal\nState the exact deliverable and target outcome.\n\n## Context\nDescribe the environment and relevant background.\n\n## Constraints\n- Hard rules / exclusions:\n\n## Output Format\nSpecify the sections, files, or code format.\n',
  blueprint: '# Project Blueprint\n\n## Goal\n\n## Context\n\n## Constraints\n\n## Output Format\n\n## Verification\n',
  links: '# Link Bundle\n\n[Repository] - https://github.com/SeanShaffer88/textarea\n[Documentation] - https://example.com\n',
  spec: '# Bug / Audit Spec\n\n## Target\nComponent or module name\n\n## Expected Behavior\n\n## Actual Behavior\n\n## Verification Steps\n1. Check edge cases and empty inputs.\n2. Verify offline and URL round trips.\n3. Confirm the expected result.\n',
  snippet: '# Snippet / Regex / JSON\n\n## Context\n\n## Snippet\n\n## Expected Output\n',
}

function encodePayload(state) {
  if (typeof state.text !== 'string') throw new Error('Document text must be a string.')
  const payload = {v: 1, mode: state.mode === 'view' ? 'view' : 'edit', theme: THEMES.includes(state.theme) ? state.theme : 'crimson', text: state.text}
  if (state.style) payload.style = state.style
  return JSON.stringify(payload)
}
function decodePayload(payload) {
  const parts = payload.split('\0')
  let state = {text: parts[0], style: parts[1] || '', theme: 'crimson', mode: 'edit'}
  if (parts.length > 2) {
    try {
      const metadata = JSON.parse(parts.slice(2).join('\0'))
      if (metadata.v === 1) {
        state.theme = THEMES.includes(metadata.theme) ? metadata.theme : 'crimson'
        state.mode = metadata.mode === 'view' || metadata.view === true ? 'view' : 'edit'
      }
    } catch { /* Invalid metadata does not discard legacy text or style. */ }
  } else if (parts.length === 1) {
    // Only the exact prototype envelope is special; arbitrary JSON notes stay literal.
    try {
      const value = JSON.parse(payload)
      if (value?.v === 1 && typeof value.text === 'string' && THEMES.includes(value.theme) && ['edit', 'view'].includes(value.mode)
          && Object.keys(value).every(key => ['v', 'text', 'theme', 'mode', 'style'].includes(key))) state = {...state, ...value, style: typeof value.style === 'string' ? value.style : ''}
    } catch { /* Plain-text document. */ }
  }
  return state
}

const cleanPrompt = text => text.trim()

function formatLinkBundle(text) {
  return text.split('\n').map(line => {
    const trimmed = line.trim()
    if (/^https?:\/\/\S+$/i.test(trimmed)) {
      try { return `[${new URL(trimmed).hostname}] - ${trimmed}` } catch { return line }
    }
    const match = trimmed.match(/^(?:[-*] )?\[?(.+?)\]?\s+-\s+(https?:\/\/\S+)$/i)
    return match ? `[${match[1]}] - ${match[2]}` : line
  }).join('\n')
}

function applyTextAction(text, action) {
  switch (action) {
    case 'trim': return text.split('\n').map(line => line.trim()).join('\n').trim()
    case 'sort': return text.split('\n').sort().join('\n')
    case 'dedupe': return [...new Set(text.split('\n'))].join('\n')
    case 'jsonPretty': return JSON.stringify(JSON.parse(text), null, 2)
    case 'jsonMin': return JSON.stringify(JSON.parse(text))
    case 'jsonEscape': return JSON.stringify(text)
    case 'jsonUnescape': {
      const value = JSON.parse(text)
      if (typeof value !== 'string') throw new Error('JSON Unescape requires a JSON string, including quotes.')
      return value
    }
    case 'regexEscape': return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    case 'links': return formatLinkBundle(text)
    case 'clear': return ''
    default: throw new Error('Unknown text action.')
  }
}

async function compress(text) {
  const stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function decompress(hash, maxBytes = 4000000) {
  if (![4000000, 6000000].includes(maxBytes)) throw new Error('Unsupported document limit.')
  if (hash.length > 2_000_000 || !/^[A-Za-z0-9_-]*={0,2}$/.test(hash)) throw new Error('Invalid or oversized share link.')
  const binary = atob(hash.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const chunks = []
  let length = 0
  try {
    while (true) {
      const {value, done} = await reader.read()
      if (done) break
      length += value.length
      if (length > maxBytes) { await reader.cancel(); throw new Error('Share link exceeds the document limit.') }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
  const result = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length }
  return new TextDecoder('utf-8', {fatal: true}).decode(result)
}

const api = {THEMES,TEMPLATES,encodePayload,decodePayload,cleanPrompt,formatLinkBundle,applyTextAction,compress,decompress};
globalThis.Scratchpad = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
