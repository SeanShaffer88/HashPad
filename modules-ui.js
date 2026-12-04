(() => {
  const {DELIMITER, splitDiff} = HashDiff
  function create(host) {
    const $ = id => document.getElementById(id), pane = $('workspacePane')
    let source = '', type = 'note', view = false, busy = false, layout = 'checklist', activeDrag = null
    const el = (tag, text, name) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (name) node.className = name; return node }
    function input(id, label, value, multiline = true) { const group = el('label', label, 'module-field'), field = el(multiline ? 'textarea' : 'input'); field.id = id; field.value = value; field.setAttribute('aria-label', label); field.readOnly = view || busy; group.append(field); return {group, field} }
    function action(label, fn, id) { const button = el('button', label, 'tool-btn'); if (id) button.id = id; button.disabled = view || busy; button.addEventListener('click', () => { if (!view && !busy) fn() }); return button }
    function update(value, rerender = false) { if (view || busy) return; source = value; host.changed(value); if (rerender) render({type, data: source, mode: view ? 'view' : 'edit'}) }
    function diff() {
      const parts = splitDiff(source), columns = el('div', undefined, 'module-columns'), left = input('diffLeft', 'Left / Before', parts.left), right = input('diffRight', 'Right / After', parts.right)
      const ignoreLabel=el('label','Ignore Whitespace '),ignore=el('input');ignore.type='checkbox';ignore.setAttribute('aria-label','Ignore Whitespace');ignoreLabel.append(ignore);pane.append(ignoreLabel)
      columns.append(left.group, right.group); pane.append(columns)
      const result = el('div'); result.id = 'diffResult'; result.setAttribute('aria-live', 'polite')
      function compare() { result.replaceChildren(); const comparison = HashDiff.compareLines(left.field.value, right.field.value); result.append(el('p', comparison.limited ? 'Comparison limit reached. Use shorter inputs (500 lines / 100,000 characters each).' : `${comparison.added} added · ${comparison.removed} removed · ${comparison.unchanged} unchanged`, 'hint')); for (const row of comparison.rows) { const line = el('div', undefined, 'diff-row diff-' + row.type); line.append(el('pre', (row.type === 'remove' ? '- ' : '  ') + (row.left ?? '')), el('pre', (row.type === 'add' ? '+ ' : '  ') + (row.right ?? ''))); result.append(line) } }
      const button = el('button', 'Compare', 'tool-btn'); button.id = 'diffCompare'; button.addEventListener('click', compare); pane.append(button, result)
      left.field.addEventListener('input', () => update(HashDiff.replaceDiffSide(source, 'left', left.field.value))); right.field.addEventListener('input', () => update(HashDiff.replaceDiffSide(source, 'right', right.field.value))); compare()
      ignore.onchange=()=>{const resultValue=HashDiff.compareLines(left.field.value,right.field.value,{ignoreWhitespace:ignore.checked});if(ignore.checked){result.replaceChildren();result.append(el('p',`${resultValue.added} added · ${resultValue.removed} removed · ${resultValue.unchanged} unchanged`, 'hint'));for(const row of resultValue.rows){const line=el('div',undefined,'diff-row diff-'+row.type);line.append(el('pre',row.left||''),el('pre',row.right||''));result.append(line)}}else compare()}
      let cursor=-1
      for(const [label,step]of [['Previous Change',-1],['Next Change',1]]){const nav=el('button',label,'tool-btn');nav.onclick=()=>{const changes=[...result.querySelectorAll('.diff-add,.diff-remove')];if(changes.length){cursor=(cursor+step+changes.length)%changes.length;changes[cursor].tabIndex=-1;changes[cursor].focus();changes[cursor].scrollIntoView({block:'nearest'})}};pane.append(nav)}
      pane.append(action('Apply Left To Right',()=>{update(HashDiff.replaceDiffSide(source,'right',left.field.value),true)}),action('Apply Right To Left',()=>{update(HashDiff.replaceDiffSide(source,'left',right.field.value),true)}))
      const copyPatch=el('button','Copy Unified Diff','tool-btn');copyPatch.onclick=()=>host.copy(HashDiff.unifiedDiff(left.field.value,right.field.value));pane.append(copyPatch)
    }
    function calc() {
      const columns = el('div', undefined, 'module-columns'), value = input('calcSource', 'Calculations', source), right = el('div'), match = source.match(/^# rem-base:\s*(\d+(?:\.\d+)?)\s*$/m), base = input('calcBasePx', 'Pixels per rem', match ? match[1] : '16', false)
      base.field.type = 'number'; base.field.min = '.1'; base.field.max = '1000'; base.field.step = '.1'; const results = el('div'); results.id = 'calcResults'; results.setAttribute('aria-live', 'polite'); right.append(base.group, results); columns.append(value.group, right); pane.append(columns)
      function evaluate() { results.replaceChildren(); try { const directives = value.field.value.match(/^# rem-base:.*$/gm) || []; if (directives.length > 1 || (directives.length && !/^# rem-base:\s*(\d+(?:\.\d+)?)\s*$/.test(directives[0]))) throw new Error('Use one valid # rem-base directive.'); base.field.value = directives.length ? directives[0].split(':')[1].trim() : '16'; const sheet = HashCalc.evaluateSheet(value.field.value, {basePx: Number(base.field.value)}); for (const row of sheet.results) results.append(el('pre', row.error ? `Line ${row.line}: ${row.error}` : row.text, row.error ? 'calc-error' : 'calc-result')) } catch (error) { results.append(el('p', error.message, 'calc-error')) } }
      value.field.addEventListener('input', () => { update(value.field.value); evaluate() })
      base.field.addEventListener('change', () => { const number = Number(base.field.value); if (!Number.isFinite(number) || number < .1 || number > 1000) { host.notify('rem base must be between 0.1 and 1000.'); return } const directive = '# rem-base: ' + number; value.field.value = /^# rem-base:.*$/m.test(value.field.value) ? value.field.value.replace(/^# rem-base:.*$/m, directive) : directive + '\n' + value.field.value; update(value.field.value); evaluate() }); evaluate()
      const copyResults=el('button','Copy Results','tool-btn');copyResults.onclick=()=>host.copy(HashCalc.evaluateSheet(value.field.value,{basePx:Number(base.field.value)}).results.map(row=>row.error?'Error: '+row.error:row.text).join('\n'));pane.append(copyResults)
      const chart=action('Chart Results',()=>{const rows=HashCalc.evaluateSheet(value.field.value,{basePx:Number(base.field.value)}).results.filter(row=>!row.error&&row.value!==null).map(row=>[row.source,row.value]);host.chart(HashTools.writeCSV([['Calculation','Value'],...rows]))});pane.append(chart)
    }
    function board() {
      const bar = el('div', undefined, 'board-add'), select = el('select'); select.id = 'boardLayout'; select.setAttribute('aria-label', 'Board Layout'); for (const name of ['checklist', 'kanban']) { const option = el('option', name === 'kanban' ? 'Kanban' : 'Checklist'); option.value = name; select.append(option) } select.value = layout; select.addEventListener('change', () => { layout = select.value; render({type, data: source, mode: view ? 'view' : 'edit'}) }); bar.append(select); pane.append(bar)
      const addition = input('boardTaskInput', 'New Task', '', false); addition.field.maxLength = 500
      const add = action('Add Task', () => { try { update(HashBoard.appendMarkdown(source, addition.field.value.trim()), true) } catch (error) { host.notify(error.message) } }, 'boardAddTask'); if (!view) { addition.group.append(add); pane.append(addition.group) }
      const tasks = el('div'); tasks.id = 'boardTasks'; tasks.className = layout === 'kanban' ? 'board-columns' : 'board-checklist'; pane.append(tasks)
      const filter=el('input');filter.placeholder='Filter Tasks, #tags Or !priority';filter.setAttribute('aria-label','Filter Tasks');pane.insertBefore(filter,tasks);const count=el('p',undefined,'hint');pane.insertBefore(count,tasks);filter.oninput=()=>{let visible=0;for(const card of tasks.querySelectorAll('.board-task')){card.hidden=!card.querySelector('.task-label').textContent.toLowerCase().includes(filter.value.toLowerCase());if(!card.hidden)visible++}count.textContent=`${visible} visible tasks`}
      let parsed
      try { parsed = HashBoard.parseMarkdown(source) } catch (error) { tasks.append(el('p', error.message)); return }
      function patch(id, value) { try { update(HashBoard.patchMarkdown(source, id, value, layout), true) } catch (error) { host.notify(error.message) } }
      for (const column of layout === 'kanban' ? ['todo', 'doing', 'done'] : ['all']) {
        const group = el('section'); if (column !== 'all') group.append(el('h2', ({todo: 'Todo', doing: 'Doing', done: 'Done'})[column]))
        if (!view && column !== 'all') {
          group.addEventListener('dragover', event => { if (event.dataTransfer.types.includes('application/x-hashpad-task')) event.preventDefault() })
          group.addEventListener('drop', event => { event.preventDefault(); const owned = activeDrag; activeDrag = null; if (!owned || busy || event.dataTransfer.files.length || event.dataTransfer.types.includes('text/html')) return; try { const value = JSON.parse(event.dataTransfer.getData('application/x-hashpad-task')); if (owned.source !== source || owned.id !== value.id || value.revision !== parsed.revision || !parsed.tasks.some(task => task.id === value.id)) return; patch(value.id, {column}) } catch { /* External drops are ignored. */ } })
        }
        const matches = parsed.tasks.filter(task => column === 'all' || task.column === column)
        if (!matches.length) group.append(el('p', 'No tasks. Use Add Task to begin.', 'hint'))
        for (const task of matches) {
          const card = el('div', undefined, 'board-task'); card.dataset.taskId = task.id; const label = el('label', undefined, 'task-label'), check = el('input'); check.type = 'checkbox'; check.checked = task.checked; check.disabled = view || busy; check.dataset.taskId = task.id; check.dataset.boardAction = 'check'; check.setAttribute('aria-label', 'Complete ' + task.text); check.addEventListener('change', () => { if (!view && !busy) patch(task.id, {checked: check.checked}) }); label.append(check, el('span', task.text)); card.append(label)
          if (!view) {
            card.draggable = layout === 'kanban'; card.addEventListener('dragstart', event => { if (busy) { event.preventDefault(); return } activeDrag = {id: task.id, source}; event.dataTransfer.setData('application/x-hashpad-task', JSON.stringify({id: task.id, revision: parsed.revision})); event.dataTransfer.effectAllowed = 'move' }); card.addEventListener('dragend', () => { activeDrag = null })
            const controls = el('div', undefined, 'task-controls')
            controls.append(action('Move Up',()=>patch(task.id,{move:-1})),action('Move Down',()=>patch(task.id,{move:1})))
            for (const target of ['todo', 'doing', 'done']) { const button = action('Move ' + ({todo: 'Todo', doing: 'Doing', done: 'Done'})[target], () => patch(task.id, {column: target})); button.dataset.taskId = task.id; button.dataset.boardAction = target; controls.append(button) }
            const edit = action('Edit', () => { const value = prompt('Edit task text', task.text); if (value !== null) patch(task.id, {text: value}) }); edit.dataset.taskId = task.id; edit.dataset.boardAction = 'edit'
            const remove = action('Delete', () => { if (confirm('Delete this task?')) patch(task.id, {remove: true}) }); remove.dataset.taskId = task.id; remove.dataset.boardAction = 'delete'; controls.append(edit, remove); card.append(controls)
          }
          group.append(card)
        }
        tasks.append(group)
      }
      count.textContent=`${parsed.tasks.length} tasks · ${parsed.tasks.filter(t=>t.checked).length} complete. Use #tags and !high / !medium / !low in task text.`
    }
    function render(doc) { pane.replaceChildren(); type = doc.type; source = doc.data; view = doc.mode === 'view'; pane.hidden = type === 'note'; if (type === 'diff') diff(); if (type === 'calc') calc(); if (type === 'board') board() }
    function disable(value) { busy = value; pane.querySelectorAll('input,textarea,select,button').forEach(node => { if (node.tagName === 'TEXTAREA' || (node.tagName === 'INPUT' && node.type !== 'checkbox')) node.readOnly = value || view; else node.disabled = value || view }) }
    function scrub() { source = ''; activeDrag = null; pane.replaceChildren(); pane.hidden = true }
    return {render, disable, scrub, capture: () => source}
  }
  globalThis.ModulesUI = {create, splitDiff, DELIMITER}
})()
