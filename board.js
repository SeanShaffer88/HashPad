(() => {
  const columns = ['todo', 'doing', 'done']
  function fail() { throw new Error('Invalid board data.') }
  function exact(value, keys) { if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key)) || keys.some(key => !Object.hasOwn(value, key))) fail() }
  function validateBoard(value) {
    exact(value, ['title', 'layout', 'tasks'])
    if (typeof value.title !== 'string' || value.title.length > 200 || !['checklist', 'kanban'].includes(value.layout) || !Array.isArray(value.tasks) || value.tasks.length > 200) fail()
    const ids = new Set()
    const tasks = value.tasks.map(task => {
      exact(task, ['id', 'text', 'column'])
      if (typeof task.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(task.id) || ids.has(task.id) || typeof task.text !== 'string' || !task.text.trim() || task.text.length > 500 || !columns.includes(task.column)) fail()
      ids.add(task.id)
      return {id: task.id, text: task.text, column: task.column}
    })
    return {title: value.title, layout: value.layout, tasks}
  }
  function addTask(board, text, id) { return validateBoard({...validateBoard(board), tasks: [...board.tasks, {id, text, column: 'todo'}]}) }
  function updateTask(board, id, patch) {
    const current = validateBoard(board)
    if (!patch || Object.keys(patch).some(key => !['text', 'column'].includes(key)) || !current.tasks.some(task => task.id === id)) fail()
    return validateBoard({...current, tasks: current.tasks.map(task => task.id === id ? {...task, ...patch} : task)})
  }
  function removeTask(board, id) { const current = validateBoard(board); if (!current.tasks.some(task => task.id === id)) fail(); return {...current, tasks: current.tasks.filter(task => task.id !== id)} }
  function revision(text) { let hash = 2166136261; for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619); return (hash >>> 0).toString(36) }
  function parseMarkdown(text) {
    if (typeof text !== 'string' || text.length > 200000) throw new Error('Board source is limited to 200,000 characters.')
    const lines = text.split('\n'), tasks = [], version = revision(text); let column = 'todo'
    lines.forEach((line, index) => {
      const heading = line.match(/^##\s+(Todo|To Do|Doing|Done)\s*$/i)
      if (heading) column = /^do(ing)$/i.test(heading[1]) ? 'doing' : /^done$/i.test(heading[1]) ? 'done' : 'todo'
      const task = line.replace(/\r$/, '').match(/^(\s*[-*]\s+\[)([ xX])(\]\s+)(.*)$/)
      if (task) { if (tasks.length >= 200 || task[4].length > 500) throw new Error('Board allows 200 tasks with 500 characters each.'); tasks.push({id: `task-${index}-${version}`, text: task[4], checked: task[2].toLowerCase() === 'x', column, line: index, prefix: task[1], suffix: task[3], ending: line.endsWith('\r') ? '\r' : ''}) }
    })
    return {source: text, lines, tasks, revision: version}
  }
  function patchMarkdown(text, id, patch, layout = 'checklist') {
    const parsed = parseMarkdown(text), task = parsed.tasks.find(item => item.id === id)
    if (!task) throw new Error('This task changed. Try again.')
    const lines = parsed.lines.slice()
    if (patch.move) {
      if (![-1,1].includes(patch.move)) throw new Error('Invalid task order.')
      const siblings=parsed.tasks.filter(item=>item.column===task.column),index=siblings.findIndex(item=>item.id===id),other=siblings[index+patch.move]
      if (!other) return text
      ;[lines[task.line],lines[other.line]]=[lines[other.line],lines[task.line]]
      return lines.join('\n')
    }
    if (patch.remove) { lines.splice(task.line, 1); return lines.join('\n') }
    let checked = patch.checked ?? task.checked, target = patch.column || task.column
    if (patch.column) checked = target === 'done'
    if (patch.checked !== undefined && layout === 'kanban') target = checked ? 'done' : task.column === 'done' ? 'todo' : task.column
    const textValue = patch.text ?? task.text
    if (typeof textValue !== 'string' || textValue.length > 500 || /[\r\n]/.test(textValue)) throw new Error('Task text must be one line, up to 500 characters.')
    const line = task.prefix + (checked ? 'x' : ' ') + task.suffix + textValue + task.ending
    if (target === task.column) { lines[task.line] = line; return lines.join('\n') }
    if (!columns.includes(target)) throw new Error('Invalid task column.')
    lines.splice(task.line, 1)
    const heading = target === 'todo' ? /^##\s+(Todo|To Do)\s*$/i : target === 'doing' ? /^##\s+Doing\s*$/i : /^##\s+Done\s*$/i
    const start = lines.findIndex(item => heading.test(item))
    if (start < 0) { if (lines.at(-1) !== '') lines.push(task.ending); lines.push('## ' + ({todo: 'Todo', doing: 'Doing', done: 'Done'})[target] + task.ending, line) }
    else { let end = start + 1; while (end < lines.length && !/^##\s/.test(lines[end])) end++; lines.splice(end, 0, line) }
    return lines.join('\n')
  }
  function appendMarkdown(text, taskText) {
    const parsed = parseMarkdown(text)
    if (parsed.tasks.length >= 200 || typeof taskText !== 'string' || !taskText.trim() || taskText.length > 500 || /[\r\n]/.test(taskText)) throw new Error('Enter a task on one line (500 characters maximum; 200 tasks).')
    const lines = parsed.lines.slice(), start = lines.findIndex(line => /^##\s+(Todo|To Do)\s*$/i.test(line))
    const ending = text.includes('\r\n') ? '\r' : '', line = '- [ ] ' + taskText + ending
    if (start < 0) { if (text && lines.at(-1) !== '') lines.push(ending); lines.push('## Todo' + ending, line) }
    else { let end = start + 1; while (end < lines.length && !/^##\s/.test(lines[end])) end++; lines.splice(end, 0, line) }
    return lines.join('\n')
  }
  const api = {validateBoard, addTask, updateTask, removeTask, parseMarkdown, patchMarkdown, appendMarkdown}
  globalThis.HashBoard = api
  if (typeof module !== 'undefined') module.exports = api
})()
