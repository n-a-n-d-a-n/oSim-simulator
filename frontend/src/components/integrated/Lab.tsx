import { useState, type FormEvent } from 'react'
import { Comparison } from './Comparison'
import { Trace } from './Trace'
import { policies, presets, simulate, type Config, type Dimension, type Input, type Benchmark, type Result } from './workload'
import './lab.css'

const dimensions: Record<Dimension, string> = {scheduler: 'CPU policy', allocator: 'Placement', pager: 'Replacement'}
const fields = ['pid', 'arrival', 'frames', 'priority', 'bursts', 'pages'] as const
const headings = ['Process', 'Arrival', 'Frames', 'Priority', 'CPU / I/O bursts', 'Page references']

export function Lab({compare, navigate}: {compare: boolean; navigate: (tab: 'integrated' | 'compare') => void}) {
  const [config, setConfig] = useState<Config>(presets['Shared device'])
  const [dimension, setDimension] = useState<Dimension>('scheduler')
  const [result, setResult] = useState<Result | null>(null)
  const [rows, setRows] = useState<Benchmark[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ids = config.processes.map(job => job.pid)

  function change(next: Config) {
    setConfig(next)
    setResult(null)
    setRows(null)
    setError('')
  }

  function updateJob(index: number, key: keyof Input, value: string) {
    const processes = config.processes.map((job, i) => i !== index ? job : {
      ...job, [key]: typeof job[key] === 'number' ? (value === '' ? NaN : Number(value)) : value,
    })
    change({...config, processes})
  }

  function addJob() {
    let id = 1
    while (ids.includes('P' + id)) id++
    change({...config, processes: [...config.processes,
      {pid: 'P' + id, arrival: 0, frames: 1, priority: 1, bursts: '4', pages: ''}]})
  }

  async function execute(input: Config, comparing: boolean) {
    setBusy(true)
    setError('')
    if (comparing) setRows(null)
    else setResult(null)
    try {
      const output = await simulate(input, comparing ? dimension : undefined)
      if (comparing) setRows(output)
      else setResult(output)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Cannot reach OSim.')
    } finally {
      setBusy(false)
    }
  }

  function inspect(policy: string) {
    const next = {...config, [dimension]: policy}
    change(next)
    navigate('integrated')
    void execute(next, false)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void execute(config, compare)
  }

  return <div className="lab">
    <form className="retro-panel" onSubmit={submit}>
      <fieldset disabled={busy}>
        <h3>{compare ? 'Compare & learn' : 'Integrated simulation'}<span>One CPU · Contiguous RAM · One FIFO device</span></h3>
        <div className="lab-actions">{Object.entries(presets).map(([name, preset]) =>
          <button type="button" key={name} aria-pressed={config === preset} onClick={() => {
            change(preset)
            setDimension(name === 'Page reuse' ? 'pager' : name === 'Fragmentation' ? 'allocator' : 'scheduler')
          }}>{name}</button>)}</div>
        <div className="lab-settings">
          {compare && <label>Compare<select value={dimension} onChange={e => {
            setDimension(e.target.value as Dimension)
            setRows(null)
          }}>{Object.entries(dimensions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
          {(Object.keys(dimensions) as Dimension[]).map(key => compare && key === dimension ? null :
            <label key={key}>{dimensions[key]}<select value={config[key]} onChange={e => change({...config, [key]: e.target.value})}>
              {policies[key].map(name => <option key={name}>{name}</option>)}
            </select></label>)}
          {(['memory','quantum','fault_cost'] as const).map((key,i) =>
            <label key={key}>{['RAM frames','RR quantum','Fault ticks'][i]}
              <input type="number" min="1" max={[32,50,10][i]} required value={Number.isNaN(config[key]) ? '' : config[key]}
                onChange={e => change({...config, [key]: e.target.valueAsNumber})}/>
            </label>)}
        </div>
        <div className="lab-scroll"><table className="lab-input">
          <thead><tr>{headings.map(label => <th key={label}>{label}</th>)}<th/></tr></thead>
          <tbody>{config.processes.map((job,i) => <tr key={i}>{fields.map((key, j) =>
            <td key={key}><input aria-label={headings[j] + ' row ' + (i+1)} type={typeof job[key] === 'number' ? 'number' : 'text'}
              required={key !== 'pages'} value={Number.isNaN(job[key]) ? '' : job[key]} placeholder={key === 'pages' ? 'Optional' : ''}
              onChange={e => updateJob(i,key,e.target.value)}/></td>)}
            <td><button type="button" aria-label={'Remove row ' + (i+1)} disabled={ids.length === 1}
              onClick={() => change({...config, processes: config.processes.filter((_, n) => n !== i)})}>×</button></td>
          </tr>)}</tbody>
        </table></div>
        <p>Enter space-separated durations. <b>3 4 3</b> means 3 CPU ticks, 4 I/O ticks, then 3 CPU ticks. Supply one page per CPU tick or leave the field empty. Lower priority numbers run first.</p>
        <div className="lab-actions">
          <button className="primary" type="submit">{busy ? 'Running…' : compare ? 'Compare policies' : 'Run simulation'}</button>
          <button type="button" disabled={ids.length >= 10} onClick={addJob}>+ Process</button>
          <button type="button" onClick={() => navigate(compare ? 'integrated' : 'compare')}>
            {compare ? 'Open simulation' : 'Compare workload'} ↗</button>
        </div>
      </fieldset>
      {error && <p className="lab-error" role="alert">{error}</p>}
    </form>
    {compare ? rows && <Comparison rows={rows} ids={ids} inspect={inspect}/> : result && <Trace result={result}/>}
  </div>
}
