import { loadPyodide } from './pyodide.mjs'

async function start() {
  const indexURL = new URL('./', import.meta.url).href
  const [python, archive] = await Promise.all([
    loadPyodide({ indexURL }),
    fetch(new URL('osim.zip', indexURL)).then(response => {
      if (!response.ok) throw Error('Simulation package unavailable')
      return response.arrayBuffer()
    }),
  ])
  await python.loadPackage(['fastapi', 'idna'])
  python.unpackArchive(archive, 'zip')
  const request = python.runPython('from bridge import request\nrequest')
  self.onmessage = ({ data: { id, url, method, body } }) => {
    try {
      const [status, payload] = JSON.parse(request(url, method, body))
      self.postMessage({ id, status, payload })
    } catch (error) {
      console.error(error)
      self.postMessage({ id, error: 'Simulation failed. Check your workload and retry.' })
    }
  }
  self.postMessage({ ready: true })
}

start().catch(error => {
  console.error(error)
  self.postMessage({ error: 'Could not load the Python runtime.' })
})
