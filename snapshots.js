;(() => {
  // Local snapshot storage. User-requested only. No network access.
  function database() {
    return new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(Error('Local snapshots are unavailable in this browser.'))
        return
      }
      const req = indexedDB.open('hashpad-snapshots', 1)
      req.onupgradeneeded = () =>
        req.result.createObjectStore('snapshots', { keyPath: 'id' })
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(Error('Could not open local snapshots.'))
      req.onblocked = () =>
        reject(Error('Snapshot database is blocked by another tab.'))
    })
  }
  async function store(action, value) {
    const db = await database()
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(
            'snapshots',
            action === 'list' ? 'readonly' : 'readwrite'
          ),
          table = tx.objectStore('snapshots')
        let req
        if (action === 'list') req = table.getAll()
        else if (action === 'put') req = table.put(value)
        else req = table.delete(value)
        let result
        req.onsuccess = () => (result = req.result)
        tx.oncomplete = () => resolve(result)
        tx.onerror = () =>
          reject(Error('Snapshot storage failed or quota is full.'))
        tx.onabort = () => reject(Error('Snapshot storage was cancelled.'))
      })
    } finally {
      db.close()
    }
  }
  const api = { store }
  globalThis.HashSnapshots = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})()
