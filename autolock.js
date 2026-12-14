;(() => {
  // HashVault auto-lock timer. Pure timing logic. The host seals and locks.
  // Choice values are idle milliseconds. Zero means off. Off is the default.
  const CHOICES = [0, 60000, 300000, 900000, 1800000]
  const STORAGE_KEY = 'hashpad-vault-autolock-ms'
  function normalize(value) {
    const parsed = Number(value)
    return CHOICES.includes(parsed) ? parsed : 0
  }
  function loadChoice(storage) {
    try {
      return normalize(storage?.getItem(STORAGE_KEY))
    } catch {
      return 0
    }
  }
  function saveChoice(storage, value) {
    const choice = normalize(value)
    try {
      storage?.setItem(STORAGE_KEY, String(choice))
    } catch {
      /* Storage can fail in private contexts. The in-memory choice still works. */
    }
    return choice
  }
  function create(options = {}) {
    const setTimer = options.setTimeout || globalThis.setTimeout
    const clearTimer = options.clearTimeout || globalThis.clearTimeout
    const onLock =
      typeof options.onLock === 'function' ? options.onLock : () => {}
    let choice = normalize(options.choice)
    let handle = null
    let armed = false
    function disarm() {
      armed = false
      if (handle !== null) clearTimer(handle)
      handle = null
    }
    function arm() {
      disarm()
      if (!choice) return false
      armed = true
      handle = setTimer(() => {
        handle = null
        armed = false
        onLock()
      }, choice)
      return true
    }
    function activity() {
      if (armed && choice) return arm()
      return false
    }
    function setChoice(value) {
      choice = normalize(value)
      if (!choice) disarm()
      else if (armed) arm()
      return choice
    }
    return {
      arm,
      disarm,
      activity,
      setChoice,
      get choice() {
        return choice
      },
      get armed() {
        return armed
      }
    }
  }
  const api = {
    CHOICES,
    STORAGE_KEY,
    normalize,
    loadChoice,
    saveChoice,
    create
  }
  globalThis.HashAutoLock = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})()
