/* Pure, bounded line calculator. No JavaScript evaluation or browser side effects. */
(() => {
  const RESERVED = new Set(['in', '__proto__', 'prototype', 'constructor', 'toString', 'toLocaleString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__', 'eval', 'Function', 'NaN', 'Infinity'])
  const UNIT_DEFINITIONS = [
    ['px', 'length', 1], ['B', 'data', 1], ['byte', 'data', 1], ['bytes', 'data', 1],
    ['kB', 'data', 1000], ['MB', 'data', 1000000], ['GB', 'data', 1000000000],
    ['KiB', 'data', 1024], ['MiB', 'data', 1048576], ['GiB', 'data', 1073741824],
    ['ms', 'time', .001], ['s', 'time', 1], ['sec', 'time', 1], ['seconds', 'time', 1],
    ['min', 'time', 60], ['minutes', 'time', 60], ['h', 'time', 3600], ['hours', 'time', 3600], ['d', 'time', 86400], ['days', 'time', 86400],
  ]
  class SheetLimitError extends Error {}

  function fail(message) { throw new Error(message) }
  function finite(value) {
    if (!Number.isFinite(value)) fail('Result must be finite.')
    return Object.is(value, -0) ? 0 : value
  }
  function tokenize(source) {
    const tokens = []
    let offset = 0
    while (offset < source.length) {
      const rest = source.slice(offset)
      const space = rest.match(/^\s+/)
      if (space) { offset += space[0].length; continue }
      const number = rest.match(/^(?:0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/)
      const identifier = number ? null : rest.match(/^[A-Za-z_][A-Za-z0-9_]*/)
      if (number) tokens.push({type: 'number', value: finite(Number(number[0]))})
      else if (identifier) {
        if (identifier[0].length > 32) fail('Identifiers may have at most 32 characters.')
        tokens.push({type: 'name', value: identifier[0]})
      } else if ('+-*/()%=$'.includes(rest[0])) tokens.push({type: rest[0]})
      else fail('Unsupported character in expression.')
      if (tokens.length > 256) fail('Line exceeds the 256-token limit.')
      offset += number ? number[0].length : identifier ? identifier[0].length : 1
    }
    tokens.push({type: 'end'})
    return tokens
  }

  function parseLine(source, variables, units, step) {
    const tokens = tokenize(source)
    let position = 0, depth = 0
    const peek = () => tokens[position] || {type: 'end'}
    const take = () => { step(); return tokens[position++] || {type: 'end'} }
    const quantity = (value, dimension = '', unit = '', percentage = false) => ({value: finite(value), dimension, unit, percentage})
    function nested(parser) {
      if (++depth > 32) fail('Expression exceeds the nesting limit of 32.')
      try { return parser() } finally { depth-- }
    }
    function primary() {
      if (peek().type === '(') {
        take()
        const value = nested(additive)
        if (take().type !== ')') fail('Missing closing parenthesis.')
        return value
      }
      let currency = false
      if (peek().type === '$') { take(); currency = true }
      const token = take()
      if (token.type === 'number') {
        if (currency) return quantity(token.value, 'currency', '$')
        if (peek().type === 'name' && peek().value !== 'in') {
          const name = take().value
          const definition = units.get(name)
          if (!definition) fail('Unknown unit: ' + name + '.')
          return quantity(token.value * definition.factor, definition.dimension, name)
        }
        return quantity(token.value)
      }
      if (!currency && token.type === 'name') {
        if (RESERVED.has(token.value)) fail('Reserved identifier.')
        if (!variables.has(token.value)) fail('Unknown variable: ' + token.value + '.')
        return {...variables.get(token.value)}
      }
      fail('Expected a number, variable, or parenthesized expression.')
    }
    function unary() {
      if (peek().type === '+' || peek().type === '-') {
        const sign = take().type
        const value = nested(unary)
        return {...value, value: finite(sign === '-' ? -value.value : value.value)}
      }
      let value = primary()
      if (peek().type === '%') {
        take()
        if (value.dimension) fail('Percentages must be dimensionless.')
        value = quantity(value.value / 100, '', '', true)
        if (peek().type === '%') fail('Repeated percentage operators are not supported.')
      }
      return value
    }
    function multiplicative() {
      let left = unary()
      while (peek().type === '*' || peek().type === '/') {
        const operator = take().type, right = unary()
        if (operator === '/') {
          if (right.value === 0) fail('Division by zero.')
          if (!right.dimension) left = quantity(left.value / right.value, left.dimension, left.unit)
          else if (left.dimension && left.dimension === right.dimension) left = quantity(left.value / right.value)
          else fail('Compound units are not supported.')
        } else {
          if (left.dimension && right.dimension) fail('Compound units are not supported.')
          const typed = left.dimension ? left : right
          left = quantity(left.value * right.value, typed.dimension, typed.unit)
        }
      }
      return left
    }
    function additive() {
      let left = multiplicative()
      while (peek().type === '+' || peek().type === '-') {
        const operator = take().type, right = multiplicative()
        if (right.percentage) {
          const delta = left.value * right.value
          left = quantity(left.value + (operator === '+' ? delta : -delta), left.dimension, left.unit)
        } else {
          if (left.dimension !== right.dimension) fail('Addition and subtraction require compatible units.')
          left = quantity(left.value + (operator === '+' ? right.value : -right.value), left.dimension, left.unit)
        }
      }
      return left
    }
    let name = null
    if (tokens[0].type === 'name' && tokens[1]?.type === '=') {
      name = take().value; take()
      if (RESERVED.has(name)) fail('Reserved identifier.')
    }
    let result = additive()
    if (peek().type === 'name' && peek().value === 'in') {
      take()
      const target = take()
      const base = {hex:16,binary:2,octal:8,decimal:10}[target.value]
      if (base) {
        if (result.dimension || !Number.isSafeInteger(result.value)) fail('Base conversion requires a safe integer without units.')
        if (peek().type !== 'end') fail('Unexpected token after expression.')
        return {value:{...result,base},name}
      }
      const definition = target.type === 'name' ? units.get(target.value) : null
      if (!definition) fail('Unknown conversion unit.')
      if (definition.dimension !== result.dimension) fail('Conversion requires compatible units.')
      result = {...result, unit: target.value, percentage: false}
    }
    if (peek().type !== 'end') fail('Unexpected token after expression.')
    return {value: result, name}
  }

  function evaluateSheet(source, options = {}) {
    if (typeof source !== 'string' || !options || typeof options !== 'object' || Array.isArray(options)) fail('Invalid calculator input.')
    const basePx = options.basePx === undefined ? 16 : options.basePx
    if (!Number.isFinite(basePx) || basePx < .1 || basePx > 1000) fail('Base pixels per rem must be between 0.1 and 1000.')
    if (source.length > 200200) throw new SheetLimitError('Calculator sheet exceeds its size limit.')
    const lines = source.split('\n')
    if (lines.length > 200) throw new SheetLimitError('Calculator supports at most 200 lines.')
    const units = new Map(UNIT_DEFINITIONS.map(([name, dimension, factor]) => [name, {dimension, factor}]))
    units.set('rem', {dimension: 'length', factor: basePx})
    const variables = new Map(), results = []
    let operations = 0
    const step = () => { if (++operations > 10000) throw new SheetLimitError('Calculator sheet exceeds its 10,000-operation limit.') }
    const displayed = value => finite(value.value / (value.unit && value.unit !== '$' ? units.get(value.unit).factor : 1))
    const format = value => {
      const number = displayed(value)
      if (value.base) return (value.value < 0 ? '-' : '') + ({16:'0x',2:'0b',8:'0o',10:''})[value.base] + Math.abs(value.value).toString(value.base)
      if (value.unit === '$') return '$' + number.toFixed(2)
      const text = Number(number.toPrecision(12)).toString()
      return value.unit ? text + ' ' + value.unit : text
    }
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index]
      const result = {line: index + 1, source: line, value: null, unit: '', text: '', error: null}
      try {
        if (line.length > 1000) fail('Line exceeds the 1,000-character limit.')
        if (line.trim() && !line.trimStart().startsWith('#')) {
          const parsed = parseLine(line, variables, units, step), value = parsed.value
          result.value = displayed(value); result.unit = value.unit; result.text = format(value)
          if (parsed.name !== null) variables.set(parsed.name, {...value})
        }
      } catch (error) {
        if (error instanceof SheetLimitError) throw error
        result.error = error.message
      }
      results.push(result)
    }
    return {results, variables: [...variables].map(([name, value]) => ({name, value: displayed(value), unit: value.unit}))}
  }

  const api = {evaluateSheet}
  globalThis.HashCalc = api
  if (typeof module !== 'undefined') module.exports = api
})()
