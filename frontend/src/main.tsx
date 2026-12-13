import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { inBrowser, startEngine } from './services/transport'

const root = createRoot(document.getElementById('root')!)

function Startup({ failed = false }: { failed?: boolean }) {
  return <main className="min-h-screen grid place-items-center p-6">
    <div className="max-w-lg w-full space-y-4 border border-[#383d33] bg-[#11130e] p-7 rounded-md">
      <h1 className="text-[#39ff6a] font-bold tracking-widest">Ω OSIM // SYSTEMS CONSOLE</h1>
      {failed ? <>
        <p role="alert">Unable to start Python. Check your connection and use a browser with WebAssembly enabled.</p>
        <button className="cursor-pointer underline" onClick={() => location.reload()}>Reload simulator</button>
      </> : <>
        <p role="status" className="animate-pulse">Loading the simulation engine…</p>
        <p className="text-sm text-[#b2baae]">Python runs in this tab. The first visit downloads the runtime and may take a few seconds.</p>
      </>}
    </div>
  </main>
}

function renderConsole() {
  root.render(<StrictMode><App /></StrictMode>)
}

if (inBrowser) {
  root.render(<Startup />)
  startEngine().then(renderConsole).catch(() => root.render(<Startup failed />))
} else {
  renderConsole()
}
