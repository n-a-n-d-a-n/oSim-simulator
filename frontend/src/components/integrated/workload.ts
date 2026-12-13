import { apiFetch } from '../../services/transport'
export const policies = {
  scheduler: ['FCFS', 'SJF', 'SRTF', 'RR', 'Priority'],
  allocator: ['First fit', 'Best fit', 'Worst fit'],
  pager: ['FIFO', 'LRU', 'Clock'],
}
export type Dimension = keyof typeof policies
export interface Input {
  pid: string
  arrival: number
  frames: number
  priority: number
  bursts: string
  pages: string
}
export interface Config {
  memory: number
  quantum: number
  fault_cost: number
  scheduler: string
  pager: string
  allocator: string
  processes: Input[]
}
export const presets: Record<string, Config> = {
  'Shared device': {
    memory: 6, scheduler: 'RR', quantum: 2, fault_cost: 2, pager: 'LRU', allocator: 'First fit',
    processes: [
      { pid: 'P1', arrival: 0, frames: 3, priority: 2, bursts: '3 4 3', pages: '0 1 0 2 0 3' },
      { pid: 'P2', arrival: 0, frames: 2, priority: 1, bursts: '5 2 2', pages: '' },
      { pid: 'P3', arrival: 2, frames: 3, priority: 3, bursts: '4', pages: '1 1 2 1' },
    ],
  },
  'Convoy effect': {
    memory: 6, scheduler: 'FCFS', quantum: 2, fault_cost: 2, pager: 'FIFO', allocator: 'First fit',
    processes: [
      { pid: 'P1', arrival: 0, frames: 2, priority: 3, bursts: '24', pages: '' },
      { pid: 'P2', arrival: 0, frames: 2, priority: 1, bursts: '3', pages: '' },
      { pid: 'P3', arrival: 0, frames: 2, priority: 2, bursts: '3', pages: '' },
    ],
  },
  'Page reuse': {
    memory: 2, scheduler: 'FCFS', quantum: 2, fault_cost: 2, pager: 'FIFO', allocator: 'First fit',
    processes: [{ pid: 'P1', arrival: 0, frames: 2, priority: 1, bursts: '6', pages: '1 2 1 3 1 3' }],
  },
  'Fragmentation': {
    memory: 10, scheduler: 'FCFS', quantum: 2, fault_cost: 2, pager: 'FIFO', allocator: 'First fit',
    processes: [
      { pid: 'P1', arrival: 0, frames: 5, priority: 1, bursts: '2', pages: '' },
      { pid: 'P2', arrival: 0, frames: 2, priority: 2, bursts: '1 5 1', pages: '' },
      { pid: 'P3', arrival: 2, frames: 3, priority: 3, bursts: '4', pages: '' },
      { pid: 'P4', arrival: 2, frames: 5, priority: 4, bursts: '1', pages: '' },
    ],
  },
}

export interface Tick {
  tick: number
  cpu: string | null
  ready: string[]
  states: Record<string, string>
  frames: ({ pid: string; page: number | null } | null)[]
  device: { pid: string; remaining: number; page: number | null }[]
  events: string[]
}
export const labels = {
  ticks: 'Elapsed', utilization: 'CPU %', io_utilization: 'I/O %', faults: 'Faults',
  ready: 'Ready wait', admission: 'RAM wait', blocked: 'Blocked', response: 'Response', turnaround: 'Turnaround',
}
export type Metrics = Record<keyof typeof labels, number>
export interface Benchmark {
  policy: string
  metrics: Metrics
  cpu: (string | null)[]
}
export interface Result extends Omit<Benchmark, 'policy'> {
  timeline: Tick[]
  processes: {pid: string; cpu: number; faults: number; ready: number; admission: number;
    blocked: number; response: number; completion: number; turnaround: number}[]
}

function numbers(value: string) {
  if (!value.trim()) return []
  if (!/^\d+(?:(?:\s*,\s*|\s+)\d+)*$/.test(value.trim())) {
    throw new Error('Use whole numbers separated by spaces or commas for bursts and pages.')
  }
  return value.trim().split(/[ ,]+/).map(Number)
}

export async function simulate(config: Config, dimension?: Dimension) {
  const processes = config.processes.map(job => ({
    ...job, bursts: numbers(job.bursts), pages: numbers(job.pages),
  }))
  const action = dimension ? 'compare?dimension=' + dimension : 'simulate'
  const response = await apiFetch('/api/v1/integrated/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...config, processes }),
  })
  if (!response.ok) {
    const error = await response.json()
    const messages = error.detail?.map((item: {loc: (string | number)[]; msg: string}) =>
      [...item.loc.slice(1), item.msg].join(' · '))
    throw new Error(messages?.join(' / ') || 'Simulation failed.')
  }
  return response.json()
}
