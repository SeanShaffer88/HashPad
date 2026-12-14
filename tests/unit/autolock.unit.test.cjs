// Unit tests for the HashVault auto-lock timer. Run with node:test.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const AutoLock = require('../../autolock.js')

function fakeTimers() {
  const pending = new Map()
  let next = 1
  return {
    pending,
    setTimeout(fn, ms) {
      const id = next++
      pending.set(id, { fn, ms })
      return id
    },
    clearTimeout(id) {
      pending.delete(id)
    },
    fireAll() {
      const due = [...pending.values()]
      pending.clear()
      for (const entry of due) entry.fn()
    }
  }
}

test('normalize accepts only listed choices and defaults to off', () => {
  assert.equal(AutoLock.normalize(0), 0)
  assert.equal(AutoLock.normalize('300000'), 300000)
  assert.equal(AutoLock.normalize(12345), 0)
  assert.equal(AutoLock.normalize('never'), 0)
  assert.equal(AutoLock.normalize(undefined), 0)
})

test('choice storage round trips and survives broken storage', () => {
  const map = new Map()
  const storage = {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value)
  }
  assert.equal(AutoLock.loadChoice(storage), 0)
  assert.equal(AutoLock.saveChoice(storage, 900000), 900000)
  assert.equal(AutoLock.loadChoice(storage), 900000)
  assert.equal(AutoLock.saveChoice(storage, 42), 0)
  const broken = {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('blocked')
    }
  }
  assert.equal(AutoLock.loadChoice(broken), 0)
  assert.equal(AutoLock.saveChoice(broken, 60000), 60000)
})

test('timer fires once, activity re-arms, disarm cancels, off never arms', () => {
  const timers = fakeTimers()
  let locks = 0
  const lock = AutoLock.create({
    choice: 60000,
    onLock: () => locks++,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout
  })
  assert.equal(lock.armed, false)
  assert.equal(lock.arm(), true)
  assert.equal(timers.pending.size, 1)
  assert.equal([...timers.pending.values()][0].ms, 60000)
  lock.activity()
  assert.equal(timers.pending.size, 1)
  timers.fireAll()
  assert.equal(locks, 1)
  assert.equal(lock.armed, false)
  lock.arm()
  lock.disarm()
  assert.equal(timers.pending.size, 0)
  timers.fireAll()
  assert.equal(locks, 1)
  lock.setChoice(0)
  assert.equal(lock.arm(), false)
  assert.equal(timers.pending.size, 0)
})
