// Only the Pages build replaces HTTP with a browser-local Python worker.
export const inBrowser = import.meta.env.MODE === 'pages'

let engine: Worker | undefined
let nextId = 0
const pending = new Map<number, { resolve: (response: Response) => void, reject: (error: Error) => void }>()

export function startEngine() {
  return new Promise<void>((resolve, reject) => {
    const base = new URL(import.meta.env.BASE_URL, document.baseURI)
    engine = new Worker(new URL('engine/worker.mjs', base), { type: 'module' })
    function fail() {
      const error = new Error('Simulation engine unavailable. Reload to retry.')
      engine?.terminate()
      engine = undefined
      reject(error)
      for (const task of pending.values()) task.reject(error)
      pending.clear()
    }
    engine.onerror = fail
    engine.onmessageerror = fail
    engine.onmessage = ({ data }) => {
      if (data.ready) return resolve()
      if (!data.id) return fail()
      const task = pending.get(data.id)
      pending.delete(data.id)
      if (data.error) task?.reject(new Error(data.error))
      else task?.resolve(Response.json(data.payload, { status: data.status }))
    }
  })
}

export function apiFetch(url: string, options?: RequestInit): Promise<Response> {
  if (!inBrowser) return fetch(url, options)
  return new Promise((resolve, reject) => {
    if (!engine) return reject(new Error('Reload to restart the simulation engine.'))
    const id = ++nextId
    pending.set(id, { resolve, reject })
    engine.postMessage({ id, url, method: options?.method ?? 'GET', body: options?.body ?? '' })
  })
}
