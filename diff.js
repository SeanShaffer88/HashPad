(() => {
  const DELIMITER = '\n---HASHPAD_DIFF---\n'
  function splitDiff(text) {
    if (typeof text !== 'string') throw new Error('Diff input must be text.')
    const position = text.indexOf(DELIMITER)
    if (position >= 0) return {left: text.slice(0, position), right: text.slice(position + DELIMITER.length), delimiter: DELIMITER}
    const match = /(?:^|\n)===\r?\n/.exec(text)
    return match ? {left: text.slice(0, match.index), right: text.slice(match.index + match[0].length), delimiter: match[0]} : {left: text, right: '', delimiter: null}
  }
  function replaceDiffSide(text, side, value) {
    if (!['left', 'right'].includes(side) || typeof value !== 'string') throw new Error('Invalid diff edit.')
    const parts = splitDiff(text)
    if (!parts.delimiter && side === 'left') return value
    return (side === 'left' ? value : parts.left) + (parts.delimiter || DELIMITER) + (side === 'right' ? value : parts.right)
  }
  function compareLines(left, right) {
    if (typeof left !== 'string' || typeof right !== 'string') throw new Error('Diff inputs must be text.')
    if (left.length > 100000 || right.length > 100000) return {rows: [], added: 0, removed: 0, unchanged: 0, limited: true}
    const a = left.split('\n'), b = right.split('\n')
    const limited = left.length > 100000 || right.length > 100000 || a.length > 500 || b.length > 500 || (a.length + 1) * (b.length + 1) > 250000 || a.some(line => line.length > 10000) || b.some(line => line.length > 10000)
    if (limited) return {rows: [], added: 0, removed: 0, unchanged: 0, limited: true}
    const width = b.length + 1, table = new Uint16Array((a.length + 1) * width)
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i * width + j] = a[i] === b[j] ? 1 + table[(i + 1) * width + j + 1] : Math.max(table[(i + 1) * width + j], table[i * width + j + 1])
    const rows = []; let i = 0, j = 0, added = 0, removed = 0, unchanged = 0
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) { rows.push({type: 'equal', left: a[i++], right: b[j++]}); unchanged++ }
      else if (i < a.length && (j >= b.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) { rows.push({type: 'remove', left: a[i++], right: null}); removed++ }
      else { rows.push({type: 'add', left: null, right: b[j++]}); added++ }
    }
    return {rows, added, removed, unchanged, limited: false}
  }
  const api = {compareLines, splitDiff, replaceDiffSide, DELIMITER}; globalThis.HashDiff = api
  if (typeof module !== 'undefined') module.exports = api
})()
