const { test, expect } = require('@playwright/test')
const load = name => require('../dist/' + name + '.js')
const document = (type, data) => ({ v: 2, type, mode: 'edit', theme: 'crimson', enc: false, data })

test('packed unified codec round trips four strict source-only documents', () => {
  const Workspace = load('workspace')
  for (const type of ['note', 'diff', 'calc', 'board']) {
    const original = document(type, 'One shared buffer 雪 🧪\n# rem-base: 20\n- [ ] Task')
    expect(Workspace.validateDocument(original)).toEqual(original)
    expect(Workspace.validateDocument(original)).not.toBe(original)
    expect(Workspace.decodeDocument(Workspace.encodeDocument(original))).toEqual(original)
    expect(Object.keys(JSON.parse(Workspace.encodeDocument(original))).sort()).toEqual(['data', 'enc', 'mode', 'theme', 'type', 'v'])
    for (const extra of [{ drafts: {} }, { results: [42] }, { variables: [] }, { workspace: 'board' }]) {
      expect(() => Workspace.validateDocument({ ...original, ...extra })).toThrow()
    }
  }
  const original = document('note', 'Text')
  for (const changed of [{ type: 'unknown' }, { mode: 'admin' }, { theme: '__proto__' }, { enc: true }, { data: {} }]) {
    expect(() => Workspace.validateDocument({ ...original, ...changed })).toThrow()
  }
  expect(() => Workspace.decodeDocument(JSON.stringify({ ...original, type: 'unknown' }))).toThrow()
  expect(Workspace.decodeDocument('Legacy 雪\0font-size: 21px')).toMatchObject({ type: 'note', data: 'Legacy 雪' })
  for (const literal of ['{"text":"literal JSON"}', '{"workspace":"project config"}']) {
    expect(Workspace.decodeDocument(literal)).toMatchObject({ type: 'note', data: literal })
  }
})

test('packed diff preserves exact lines, deterministic ties, and bounded comparisons', () => {
  const Diff = load('diff')
  expect(Diff.compareLines('same', 'same')).toMatchObject({ added: 0, removed: 0, unchanged: 1, limited: false })
  expect(Diff.compareLines('same\nold', 'same\nnew')).toMatchObject({ added: 1, removed: 1, unchanged: 1, limited: false })
  expect(Diff.compareLines('same\n', 'same\n')).toMatchObject({ unchanged: 2 })
  expect(Diff.compareLines('', '')).toMatchObject({ added: 0, removed: 0, unchanged: 1 })
  expect(Diff.compareLines('a\nb', 'b\na').rows[0].type).toBe('remove')
  const malicious = '<img src=x onerror=alert(1)> 雪'
  expect(JSON.stringify(Diff.compareLines(malicious, malicious))).toContain(malicious)
  expect(Diff.compareLines('x'.repeat(10001), 'x')).toMatchObject({ limited: true, rows: [] })
  expect(Diff.compareLines(Array(501).fill('a').join('\n'), 'a')).toMatchObject({ limited: true, rows: [] })
  expect(Diff.compareLines('x'.repeat(100001), '')).toMatchObject({ limited: true, rows: [] })
  expect(Diff.compareLines(Array(500).fill('a').join('\n'), Array(500).fill('b').join('\n'))).toMatchObject({ limited: true, rows: [] })
})

test('packed diff source operations preserve canonical and alternate boundaries', () => {
  const Diff = load('diff')
  for (const boundary of ['\n---HASHPAD_DIFF---\n', '\n===\n']) {
    const source = 'Before 雪' + boundary + 'After\n'
    expect(Diff.splitDiff(source)).toMatchObject({ left: 'Before 雪', right: 'After\n' })
    expect(Diff.replaceDiffSide(source, 'right', 'Changed')).toBe('Before 雪' + boundary + 'Changed')
    expect(Diff.replaceDiffSide(source, 'left', 'New')).toBe('New' + boundary + 'After\n')
  }
  expect(Diff.splitDiff('Unsplit source')).toMatchObject({ left: 'Unsplit source', right: '' })
  expect(Diff.replaceDiffSide('Unsplit source', 'left', 'Changed')).toBe('Changed')
  expect(Diff.replaceDiffSide('Unsplit source', 'right', 'New')).toBe('Unsplit source\n---HASHPAD_DIFF---\nNew')
})

test('packed calculator supports relative percentages, safe variables, and unit conversions', () => {
  const Calc = load('calc')
  const sheet = Calc.evaluateSheet('$45 * 3 + 12%\n100 - 10%\nprice = $45\nprice * 3\n1440px in rem\n16MB in bytes\n16MiB in bytes\n12% * 50', { basePx: 16 })
  expect(sheet.results.map(result => result.error)).toEqual(Array(8).fill(null))
  expect(sheet.results[0].value).toBeCloseTo(151.2)
  expect(sheet.results[0]).toMatchObject({ unit: '$', text: '$151.20' })
  expect(sheet.results[1]).toMatchObject({ value: 90, unit: '' })
  expect(sheet.results[3]).toMatchObject({ value: 135, unit: '$' })
  expect(sheet.results[4]).toMatchObject({ value: 90, unit: 'rem' })
  expect(sheet.results[5]).toMatchObject({ value: 16000000, unit: 'bytes' })
  expect(sheet.results[6]).toMatchObject({ value: 16777216, unit: 'bytes' })
  expect(sheet.results[7].value).toBeCloseTo(6)
  expect(sheet.variables).toContainEqual({ name: 'price', value: 45, unit: '$' })
  expect(Calc.evaluateSheet('1440px in rem', { basePx: 32 }).results[0]).toMatchObject({ value: 45, unit: 'rem' })
})

test('packed calculator contains invalid lines and rejects code, dimensions, and budgets', () => {
  const Calc = load('calc')
  const invalid = ['1 / 0', '1px + 1MB', '1px in bytes', 'unknown + 1', '__proto__ = 3', 'constructor = 4', 'globalThis.alert(1)', '2 ** 3', '1e999']
  const sheet = Calc.evaluateSheet(invalid.concat('2 + 3').join('\n'), { basePx: 16 })
  for (const result of sheet.results.slice(0, invalid.length)) expect(result.error).toBeTruthy()
  expect(sheet.results.at(-1)).toMatchObject({ value: 5, error: null })
  expect(Calc.evaluateSheet('('.repeat(40) + '1' + ')'.repeat(40), { basePx: 16 }).results[0].error).toBeTruthy()
  expect(Calc.evaluateSheet('1+'.repeat(300) + '1', { basePx: 16 }).results[0].error).toBeTruthy()
  expect(Calc.evaluateSheet('1'.repeat(1001), { basePx: 16 }).results[0].error).toBeTruthy()
  expect(() => Calc.evaluateSheet('1', { basePx: Infinity })).toThrow()
  expect(() => Calc.evaluateSheet(Array(201).fill('1').join('\n'), { basePx: 16 })).toThrow()
})

test('packed Markdown board edits preserve unrelated source and reject stale task references', () => {
  const Board = load('board')
  const source = '# Plan\nIntro stays byte-for-byte.\n\n## Todo\n- [ ] First\n\n## Doing\n- [ ] Second\n\n## Done\n- [x] Third\n\nUnrelated footer.'
  const parsed = Board.parseMarkdown(source)
  expect(parsed.tasks.map(task => task.text)).toEqual(['First', 'Second', 'Third'])
  const first = parsed.tasks[0]
  expect(Board.patchMarkdown(source, first.id, { checked: true }, 'checklist')).toBe(source.replace('- [ ] First', '- [x] First'))
  const changed = source.replace('Intro', 'Introduction')
  expect(() => Board.patchMarkdown(changed, first.id, { checked: true }, 'checklist')).toThrow()
  const moved = Board.patchMarkdown(source, first.id, { column: 'done' }, 'kanban')
  expect(moved).toContain('Intro stays byte-for-byte.')
  expect(moved).toContain('Unrelated footer.')
  expect(Board.parseMarkdown(moved).tasks.find(task => task.text === 'First')).toMatchObject({ column: 'done', checked: true })
  expect(Board.patchMarkdown(source, first.id, { text: '<script>literal</script>' })).toContain('- [ ] <script>literal</script>')
  expect(Board.appendMarkdown(source, 'Added')).toContain('- [ ] Added')
  expect(() => Board.parseMarkdown(Array(201).fill('- [ ] Task').join('\n'))).toThrow()
  expect(() => Board.patchMarkdown(source, first.id, { text: 'line\nbreak' })).toThrow()
})

test('packed Markdown board preserves CRLF and plain checklist source', () => {
  const Board = load('board')
  const source = '# Checklist\r\nKeep this note.\r\n- [ ] Task\r\n- [x] Other\r\n'
  const task = Board.parseMarkdown(source).tasks[0]
  expect(Board.patchMarkdown(source, task.id, { checked: true }, 'checklist')).toBe(source.replace('- [ ] Task', '- [x] Task'))
})

test('unified codec measures UTF-8 and escaped JSON output before creating links', () => {
  const Workspace = load('workspace')
  expect(() => Workspace.encodeDocument(document('note', '雪'.repeat(1400000)))).toThrow()
  expect(() => Workspace.encodeDocument(document('note', '\u0000'.repeat(700000)))).toThrow()
})
