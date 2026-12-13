import { useState, useEffect } from 'react'
import type { Result } from './workload'

const colors = ['#65ea88', '#67cfd1', '#e8bf74', '#b9a2ff', '#ff9979', '#e7a0cf', '#c1de7e', '#86afff', '#dbd4b7', '#98dad0']

export function Strip({ cpu, ids, length = cpu.length, tick, seek }: {
  cpu: (string | null)[]; ids: string[]; length?: number; tick?: number; seek?: (t: number) => void
}) {
  const segments: { pid: string | null; start: number; end: number }[] = []
  cpu.forEach((pid, start) => {
    const last = segments.at(-1)
    if (last && last.pid === pid) last.end++
    else segments.push({ pid, start, end: start + 1 })
  })
  return <div className="trace-strip" onClick={seek ? e => {
    const box = e.currentTarget.getBoundingClientRect()
    seek(Math.min(cpu.length, Math.floor((e.clientX - box.left) / box.width * length)))
  } : undefined}>
    {segments.map(({ pid, start, end }) =>
      <span key={start} title={`${pid ?? 'Idle'} · [${start}, ${end})`}
        style={{ width: (end - start) / length * 100 + '%', background: pid ? colors[ids.indexOf(pid)] : '#343931' }}>
        {pid}
      </span>)}
    {tick !== undefined && <i style={{ left: tick / length * 100 + '%' }} />}
  </div>
}

export function Trace({ result }: {result: Result}) {
  const [tick, seek] = useState(0)
  const [playing, play] = useState(false)
  const [speed, setSpeed] = useState(1)
  const { metrics, timeline, processes } = result
  const end = metrics.ticks
  const ids = processes.map(p => p.pid)
  const step = timeline[tick]
  const events = timeline.slice(0, tick + 1).flatMap(s => s.events.map(event => ({ tick: s.tick, event })))
  useEffect(() => {
    if (!playing || tick >= end) return
    const id = window.setTimeout(() => seek(tick + 1), 650 / speed)
    return () => window.clearTimeout(id)
  }, [playing, tick, end, speed])
  function jump(t: number) {
    play(false)
    seek(t)
  }

  return <>
    <div className="lab-stats">
      {Object.entries({ 'Elapsed ticks': end, 'CPU busy': metrics.utilization + '%', 'Device busy': metrics.io_utilization + '%',
        'Page faults': metrics.faults, 'Mean turnaround': metrics.turnaround }).map(([key, value]) =>
        <div className="retro-panel" key={key}>{key}<strong>{value}</strong></div>)}
    </div>
    <section className="retro-panel">
      <h3>Execution timeline <span>Tick {tick} / {end}</span></h3>
      <div className="lab-lanes">
        <span>CPU</span>
        <Strip ids={ids} cpu={result.cpu} tick={tick} seek={jump}/>
        <span>I/O</span>
        <Strip ids={ids} cpu={timeline.slice(0, end).map(s => s.device[0]?.pid ?? null)} tick={tick} seek={jump}/>
      </div>
      <input aria-label="Timeline tick" type="range" min={0} max={end} value={tick} onChange={e => jump(+e.target.value)}/>
      <div className="lab-actions">
        <button className="primary" onClick={() => {
          if (tick === end) seek(0)
          play(!playing || tick === end)
        }}>{tick === end ? 'Replay' : playing ? 'Pause' : 'Play'}</button>
        <button disabled={!tick} onClick={() => jump(tick - 1)}>Back</button>
        <button disabled={tick === end} onClick={() => jump(tick + 1)}>Step +1</button>
        <button onClick={() => jump(0)}>Reset</button>
        <button onClick={() => jump(end)}>End</button>
        <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(+e.target.value)}>
          {[0.5, 1, 2, 4].map(n => <option value={n} key={n}>{n}×</option>)}
        </select>
      </div>
    </section>
    <div className="lab-grid">
      <section className="retro-panel">
        <h3>System state <span>{tick === end ? 'Complete' : step.cpu ? 'CPU · ' + step.cpu : 'CPU idle'}</span></h3>
        <p>Ready queue · {step.ready.join(' → ') || 'Empty'}</p>
        <p>Waiting for memory · {ids.filter(pid => step.states[pid] === 'Memory').join(', ') || 'None'}</p>
        <h4>Device queue</h4>
        {!step.device.length && <p>Idle</p>}
        {step.device.map((d, i) => <p key={d.pid}>{i ? 'Queued' : 'Active'} · {d.pid} · {d.page == null ? 'I/O' : 'page ' + d.page} · {d.remaining} ticks</p>)}
        <h4>Physical frames</h4>
        <div className="lab-frames">{step.frames.map((f, i) =>
          <div key={i} style={{ borderColor: f ? colors[ids.indexOf(f.pid)] : undefined }}>
            <small>F{i}</small>{f ? f.pid + ' · ' + (f.page ?? '—') : 'Free'}
          </div>)}</div>
        <p>Each cell shows its owner and page. A dash marks a reserved, empty frame.</p>
      </section>
      <section className="retro-panel">
        <h3>Event log <span>Newest first</span></h3>
        <div className="lab-events">{events.reverse().map((e, i) =>
          <button key={i} onClick={() => jump(e.tick)}>T{e.tick} · {e.event}</button>)}
          {!events.length && <p>Waiting for the first arrival.</p>}
        </div>
      </section>
    </div>
    <section className="retro-panel">
      <h3>Process totals <span>Times in ticks</span></h3>
      <div className="lab-scroll"><table>
        <thead><tr>{['PID','State now','CPU','Ready wait','RAM wait','Blocked','Response','Finish','Turnaround','Faults'].map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{processes.map(p => <tr key={p.pid}><td>{p.pid}</td><td>{step.states[p.pid]}</td>
          <td>{p.cpu}</td><td>{p.ready}</td><td>{p.admission}</td><td>{p.blocked}</td><td>{p.response}</td>
          <td>{p.completion}</td><td>{p.turnaround}</td><td>{p.faults}</td></tr>)}</tbody>
      </table></div>
    </section>
  </>
}
