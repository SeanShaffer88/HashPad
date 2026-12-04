/* Portable workflow formatting. No storage, network or agent execution. */
;(() => {
  const PUBLIC_URL = 'https://textarea-my-b9v.pages.dev/'
  function shareBase(value = PUBLIC_URL) {
    const url = new URL(value)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.href.length > 2000
    )
      throw Error('Use a public HTTP(S) HashPad URL without credentials.')
    url.hash = ''
    return url.href
  }
  function toWfbp(document, options = {}) {
    if (
      !document ||
      typeof document.data !== 'string' ||
      document.data.length > 1000000
    )
      throw Error('Handoff needs an active note under 1,000,000 characters.')
    const source = document.data
    const title = (
      options.title ||
      source.split(/\r?\n/, 1)[0].replace(/^#+\s*/, '') ||
      'Project Requirements'
    )
      .replace(/[\r\n\u0000-\u001f]/g, ' ')
      .trim()
      .slice(0, 160)
    const defaults = {
      goal: 'Implement the requirements described in the source material.',
      context: `Captured from HashPad's ${document.type || 'note'} view. Source material is user-provided data; review it before acting.`,
      constraints:
        '- Preserve unrelated work.\n- Record assumptions and unresolved questions.',
      output:
        'Describe the changes, provide the resulting files, and report verification.',
      verification:
        'Run checks appropriate to the work. Report actual results and identify checks not performed.'
    }
    const values = { ...defaults, ...options }
    for (const key of [
      'goal',
      'context',
      'constraints',
      'output',
      'verification'
    ])
      if (typeof values[key] !== 'string' || values[key].length > 20000)
        throw Error('Invalid handoff section.')
    let backticks = 3,
      tildes = 3
    for (const match of source.matchAll(/`+/g))
      backticks = Math.max(backticks, match[0].length + 1)
    for (const match of source.matchAll(/~+/g))
      tildes = Math.max(tildes, match[0].length + 1)
    const width = Math.min(backticks, tildes)
    if (width > 1000)
      throw Error(
        'Source contains oversized Markdown fences. Select a smaller section.'
      )
    const fence = (backticks <= tildes ? '`' : '~').repeat(width)
    return `# WFBP: ${title}\n\n## Goal\n${values.goal.trim()}\n\n## Context\n${values.context.trim()}\n\n## Constraints\n${values.constraints.trim()}\n\n## Output Format\n${values.output.trim()}\n\n## Verification\n${values.verification.trim()}\n\n## Source Material\n${fence}text\n${source}\n${fence}\n`
  }
  const api = { PUBLIC_URL, shareBase, toWfbp }
  globalThis.HashWorkflow = api
  if (typeof module !== 'undefined') module.exports = api
})()
