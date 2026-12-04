/* Pure, bounded text operations. No DOM, storage, network or code evaluation. */
;(() => {
  const MAX = 1000000
  function bounded(text) {
    if (typeof text !== 'string' || text.length > MAX)
      throw Error('Tool input exceeds 1,000,000 characters.')
    return text
  }
  const lines = (text) => bounded(text).split(/\r?\n/)
  function csv(text, delimiter) {
    bounded(text)
    if (!delimiter) {
      const first = text.split(/\r?\n/, 1)[0]
      const counts = new Map([
        [',', 0],
        ['\t', 0],
        [';', 0]
      ])
      let quoted = false
      for (let i = 0; i < first.length; i++) {
        if (first[i] === '"') {
          if (quoted && first[i + 1] === '"') i++
          else quoted = !quoted
        } else if (!quoted && counts.has(first[i]))
          counts.set(first[i], counts.get(first[i]) + 1)
      }
      delimiter = [...counts].sort((a, b) => b[1] - a[1])[0][0]
    }
    if (![',', '\t', ';', '|'].includes(delimiter))
      throw Error('Unsupported delimiter.')
    if (delimiter === '|' || /^[ \t]*\|[^\n]*\|[ \t]*$/m.test(text)) {
      const sourceLines = lines(text)
      if (sourceLines.length > 5001) throw Error('Grid limit: 5,000 rows.')
      const rows = sourceLines.filter(
        (line) =>
          line.trim() &&
          !/^\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)+\|?$/.test(line.trim())
      )
      if (rows.some((row) => row.length > 200))
        throw Error('Grid limit: 200 columns.')
      return rows.map((line) =>
        line
          .trim()
          .replace(/^\| | \|$/g, '')
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((cell) => cell.trim())
      )
    }
    const rows = []
    let row = [],
      field = '',
      quote = false,
      closed = false
    for (let i = 0; i < text.length; i++) {
      const c = text[i]
      if (quote) {
        if (c === '"' && text[i + 1] === '"') {
          field += '"'
          i++
        } else if (c === '"') {
          quote = false
          closed = true
        } else field += c
      } else if (c === '"' && !field && !closed) quote = true
      else if (c === delimiter) {
        row.push(field)
        field = ''
        closed = false
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++
        row.push(field)
        rows.push(row)
        row = []
        field = ''
        closed = false
      } else {
        if (closed || c === '"') throw Error('Invalid CSV quoting.')
        field += c
      }
      if (rows.length > 5000 || row.length > 200)
        throw Error('Grid limit: 5,000 rows and 200 columns.')
    }
    if (quote) throw Error('Unclosed CSV quote.')
    if (field || row.length || !rows.length) {
      row.push(field)
      rows.push(row)
    }
    if (rows.some((row) => row.length > 200))
      throw Error('Grid limit: 200 columns.')
    return rows
  }
  function writeCSV(rows, delimiter = ',') {
    return rows
      .map((row) =>
        row
          .map((cell) => {
            const value = String(cell)
            return /["\r\n]/.test(value) || value.includes(delimiter)
              ? '"' + value.replace(/"/g, '""') + '"'
              : value
          })
          .join(delimiter)
      )
      .join('\n')
  }
  function markdownTable(rows) {
    if (!rows.length) return ''
    const width = Math.max(...rows.map((row) => row.length))
    const row = (cells) =>
      '| ' +
      Array.from({ length: width }, (_, i) =>
        String(cells[i] || '')
          .replace(/\|/g, '&#124;')
          .replace(/\r?\n/g, ' ')
      ).join(' | ') +
      ' |'
    return [
      row(rows[0]),
      row(Array(width).fill('---')),
      ...rows.slice(1).map(row)
    ].join('\n')
  }
  function json(text) {
    try {
      return JSON.parse(bounded(text))
    } catch (error) {
      const match = error.message.match(/position (\d+)/)
      if (!match) throw Error(error.message)
      const at = match ? Number(match[1]) : 0
      const before = text.slice(0, at).split('\n')
      throw Error(
        `${error.message} (line ${before.length}, column ${before.at(-1).length + 1})`
      )
    }
  }
  function sortKeys(value, depth = 0) {
    if (depth > 100) throw Error('JSON nesting exceeds 100 levels.')
    if (Array.isArray(value)) return value.map((v) => sortKeys(v, depth + 1))
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, sortKeys(value[key], depth + 1)])
      )
    return value
  }
  function pointer(value, path) {
    if (!path) return value
    if (!path.startsWith('/')) throw Error('JSON Pointer must start with /.')
    for (const part of path.slice(1).split('/')) {
      const key = part.replace(/~1/g, '/').replace(/~0/g, '~')
      if (!value || !Object.hasOwn(value, key))
        throw Error('Pointer not found.')
      value = value[key]
    }
    return value
  }
  function base64(text) {
    let raw = ''
    for (const byte of new TextEncoder().encode(text))
      raw += String.fromCharCode(byte)
    return btoa(raw)
  }
  function unbase64(text) {
    const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
    return new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(raw, (c) => c.charCodeAt(0))
    )
  }
  function entities(text) {
    return text.replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        })[c]
    )
  }
  function unentities(text) {
    return text.replace(
      /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
      (all, key) => {
        if (key[0] === '#') {
          const n =
            key[1].toLowerCase() === 'x'
              ? parseInt(key.slice(2), 16)
              : Number(key.slice(1))
          return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all
        }
        return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[key] || all
      }
    )
  }
  function config(text) {
    let section = ''
    const entries = [],
      seen = new Set(),
      duplicates = []
    for (const [i, line] of lines(text).entries()) {
      if (/^\s*[#;]/.test(line) || !line.trim()) continue
      const heading = line.match(/^\s*\[([^\]]+)\]\s*$/)
      if (heading) {
        section = heading[1]
        continue
      }
      const match = line.match(/^\s*(?:export\s+)?([^=:#\s]+)\s*[=:]\s*(.*)$/)
      if (!match) continue
      const key = (section ? section + '.' : '') + match[1]
      if (seen.has(key)) duplicates.push(key)
      seen.add(key)
      entries.push({ key, value: match[2], line: i + 1 })
    }
    return { entries, duplicates }
  }
  function redact(text) {
    return lines(text)
      .map((line) => {
        if (/^[ \t]*[#;]/.test(line)) return line
        const at = line.search(/[=:]/)
        if (at < 1) return line
        const rest = line.slice(at + 1)
        if (!rest.trim()) return line
        return line.slice(0, at + 1) + rest.match(/^[ \t]*/)[0] + '[REDACTED]'
      })
      .join('\n')
  }
  function cleanURLs(text) {
    return lines(text)
      .map((line) =>
        line.replace(/https?:\/\/[^\s<>"']+/g, (value) => {
          const url = new URL(value)
          for (const key of [...url.searchParams.keys()])
            if (/^(utm_.+|fbclid|gclid|msclkid)$/i.test(key))
              url.searchParams.delete(key)
          return url.href
        })
      )
      .join('\n')
  }
  function inspectURL(text) {
    const url = new URL(text.trim())
    if (!['http:', 'https:'].includes(url.protocol))
      throw Error('Use an HTTP(S) URL.')
    return {
      protocol: url.protocol,
      host: url.host,
      path: url.pathname,
      query: [...url.searchParams],
      fragment: url.hash
    }
  }
  function textStats(text) {
    const words = bounded(text).match(/[\p{L}\p{N}_]+/gu) || [],
      counts = new Map()
    for (const word of words) {
      const k = word.toLowerCase()
      counts.set(k, (counts.get(k) || 0) + 1)
    }
    const ls = lines(text)
    return {
      characters: [...text].length,
      utf8Bytes: new TextEncoder().encode(text).length,
      words: words.length,
      lines: ls.length,
      duplicateLines: ls.length - new Set(ls).size,
      lineEndings: {
        crlf: (text.match(/\r\n/g) || []).length,
        lf: (text.match(/(?<!\r)\n/g) || []).length
      },
      frequencies: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 100)
    }
  }
  function unicode(text) {
    return {
      normalization: {
        NFC: text === text.normalize('NFC'),
        NFD: text === text.normalize('NFD')
      },
      characters: [...bounded(text)].slice(0, 2000).map((c) => ({
        character: /\s|[\u200b-\u200f\ufeff]/u.test(c) ? JSON.stringify(c) : c,
        code:
          'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')
      }))
    }
  }
  function token(text) {
    bounded(text)
    if (/^Basic\s+/i.test(text.trim())) {
      const decoded = unbase64(text.trim().replace(/^Basic\s+/i, '')),
        split = decoded.indexOf(':')
      if (split < 0)
        throw Error('Basic authorization must decode to user:password.')
      return {
        warning:
          'Decoded credentials are plaintext. No identity or server was verified.',
        scheme: 'Basic',
        username: decoded.slice(0, split),
        password: decoded.slice(split + 1)
      }
    }
    const value = text
      .replace(/^Bearer\s+/i, '')
      .trim()
      .split('.')
    if (value.length !== 3)
      throw Error('Expected JWT header.payload.signature.')
    const claims = json(unbase64(value[1]))
    return {
      warning: 'Signature NOT VERIFIED. Claims are untrusted.',
      header: json(unbase64(value[0])),
      claims,
      expires:
        typeof claims.exp === 'number'
          ? new Date(claims.exp * 1000).toISOString()
          : null
    }
  }
  function time(text, zone = 'UTC') {
    const trimmed = text.trim(),
      number = Number(trimmed)
    const date = /^-?\d+(?:\.\d+)?$/.test(trimmed)
      ? new Date(Math.abs(number) < 1e11 ? number * 1000 : number)
      : new Date(trimmed)
    if (!Number.isFinite(date.getTime()))
      throw Error('Use an ISO date or Unix timestamp.')
    return {
      iso: date.toISOString(),
      unixSeconds: date.getTime() / 1000,
      unixMilliseconds: date.getTime(),
      zone,
      local: new Intl.DateTimeFormat('en-US', {
        dateStyle: 'full',
        timeStyle: 'long',
        timeZone: zone
      }).format(date)
    }
  }
  function template(text, values) {
    const names = [
      ...new Set(
        [...bounded(text).matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)].map((m) => m[1])
      )
    ]
    if (names.length > 100)
      throw Error('Template limit: 100 distinct variables.')
    return {
      names,
      missing: names.filter(
        (name) => !Object.hasOwn(values, name) || !String(values[name]).length
      ),
      text: text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (all, key) =>
        Object.hasOwn(values, key) ? String(values[key]) : all
      )
    }
  }
  const transforms = {
    'Trim Lines': (text) =>
      lines(text)
        .map((l) => l.trim())
        .join('\n'),
    'Sort A–Z': (text) =>
      lines(text)
        .sort((a, b) => a.localeCompare(b))
        .join('\n'),
    'Dedupe Lines': (text) => [...new Set(lines(text))].join('\n'),
    'JSON Format': (text) => JSON.stringify(json(text), null, 2),
    'JSON Minify': (text) => JSON.stringify(json(text)),
    'JSON Sort Keys': (text) => JSON.stringify(sortKeys(json(text)), null, 2),
    'JSONL To Array': (text) =>
      JSON.stringify(
        lines(text)
          .filter((l) => l.trim())
          .map(json),
        null,
        2
      ),
    'Array To JSONL': (text) => {
      const value = json(text)
      if (!Array.isArray(value)) throw Error('Expected array.')
      return value.map((v) => JSON.stringify(v)).join('\n')
    },
    'Base64 Encode': base64,
    'Base64 Decode': unbase64,
    'Base64url Encode': (text) =>
      base64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    'Base64url Decode': unbase64,
    'URL Encode': encodeURIComponent,
    'URL Decode': decodeURIComponent,
    'HTML Escape': entities,
    'HTML Unescape': unentities,
    'UTF-8 To Hex': (text) =>
      [...new TextEncoder().encode(text)]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join(''),
    'Hex To UTF-8': (text) => {
      const hex = text.replace(/\s/g, '')
      if (!/^(?:[\da-f]{2})*$/i.test(hex)) throw Error('Use byte pairs.')
      return new TextDecoder('utf-8', { fatal: true }).decode(
        Uint8Array.from(hex.match(/../g) || [], (b) => parseInt(b, 16))
      )
    },
    'Normalize NFC': (text) => text.normalize('NFC'),
    'Normalize LF': (text) => text.replace(/\r\n?/g, '\n'),
    'Clean Tracking URLs': cleanURLs,
    'Dedupe URLs': (text) => {
      const seen = new Set()
      return lines(text)
        .filter((line) => {
          const match = line.match(/https?:\/\/[^\s<>"']+/)
          const key = match ? new URL(match[0]).href : line
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        .join('\n')
    },
    'Redact Config Values': redact,
    'CSV To Markdown': (text) => markdownTable(csv(text)),
    'Table To CSV': (text) => writeCSV(csv(text, '|')),
    'CSV To TSV': (text) => writeCSV(csv(text), '\t'),
    'TSV To CSV': (text) => writeCSV(csv(text, '\t')),
    Uppercase: (text) => text.toUpperCase(),
    Lowercase: (text) => text.toLowerCase(),
    'JSON Escape': (text) => JSON.stringify(text),
    'JSON Unescape': (text) => {
      const value = json(text)
      if (typeof value !== 'string') throw Error('Expected JSON string.')
      return value
    }
  }
  function recipe(text, steps) {
    bounded(text)
    if (!Array.isArray(steps) || steps.length > 20)
      throw Error('Use at most 20 steps.')
    for (const step of steps) {
      if (!Object.hasOwn(transforms, step))
        throw Error('Unknown transform: ' + step)
      text = bounded(transforms[step](text))
    }
    return text
  }
  async function sha256(input) {
    if (!globalThis.crypto?.subtle) throw Error('SHA-256 needs Web Crypto.')
    const data =
      typeof input === 'string'
        ? new TextEncoder().encode(bounded(input))
        : input
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  }
  const api = {
    csv,
    writeCSV,
    markdownTable,
    json,
    sortKeys,
    pointer,
    base64,
    unbase64,
    entities,
    unentities,
    config,
    redact,
    cleanURLs,
    inspectURL,
    textStats,
    unicode,
    token,
    time,
    template,
    transforms,
    recipe,
    sha256,
    bounded
  }
  globalThis.HashTools = api
  if (typeof module !== 'undefined') module.exports = api
})()
