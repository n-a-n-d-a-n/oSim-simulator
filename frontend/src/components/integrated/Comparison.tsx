import { useState } from 'react'
import { labels, type Benchmark, type Metrics } from './workload'
import { Strip } from './Trace'

const columns = Object.keys(labels) as (keyof Metrics)[]

function Quiz({ rows }: { rows: Benchmark[] }) {
  const [answers, setAnswers] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const first = rows[0]
  const shortest = Math.min(...rows.map(r => r.metrics.ticks))
  const winners = rows.filter(r => r.metrics.ticks === shortest)
  const questions = [
    {
      prompt: 'Which policy finishes this workload in the fewest ticks?',
      options: [...rows.map(r => r.policy), 'Tie'],
      answer: winners.length > 1 ? 'Tie' : winners[0].policy,
      why: winners.map(r => r.policy).join(', ') + ' finished in ' + shortest + ' ticks. Compare the right edges of the traces.',
    },
    {
      prompt: `How many CPU ticks were idle under ${first.policy}?`,
      options: [...new Set([first.metrics.ticks, first.cpu.filter(p => !p).length, first.metrics.ticks + 1, 0])].sort((a, b) => a-b).map(String),
      answer: String(first.cpu.filter(p => !p).length),
      why: `Subtract the ${first.cpu.filter(Boolean).length} busy ticks from ${first.metrics.ticks} total ticks. Device work may overlap CPU execution.`,
    },
    {
      prompt: 'What happens to a process’s reserved frames while it waits for device I/O here?',
      options: ['Released to waiting jobs', 'Kept until termination', 'Moved to the end of RAM'],
      answer: 'Kept until termination',
      why: 'A blocked process keeps its partition. Another process can wait for memory even when the CPU is idle.',
    },
    {
      prompt: 'With two frames and references 1, 2, 1, 3, which page does LRU evict?',
      options: ['Page 1', 'Page 2', 'Page 3'],
      answer: 'Page 2',
      why: 'The second access to page 1 refreshes its last-use time. Page 2 is now least recently used.',
    },
  ]
  const question = questions[index]
  const score = answers.filter((answer, i) => questions[i].answer === answer).length
  return <section className="retro-panel">
    <h3>Knowledge check <span>Score {score} / {questions.length}</span></h3>
    <p className="question">{index + 1}. {question.prompt}</p>
    <div className="lab-actions">{question.options.map(choice =>
      <button key={choice} disabled={!!answers[index]} className={answers[index] && choice === question.answer ? 'correct' : answers[index] === choice ? 'incorrect' : ''}
        onClick={() => setAnswers([...answers, choice])}>{choice}</button>)}</div>
    {answers[index] && <div aria-live="polite">
      <p className="question">{answers[index] === question.answer ? 'Correct.' : 'Answer: ' + question.answer + '.'} {question.why}</p>
      {index < questions.length - 1 ? <button onClick={() => setIndex(index + 1)}>Next question</button> :
        <button onClick={() => { setAnswers([]); setIndex(0) }}>Try again</button>}
    </div>}
  </section>
}

export function Comparison({rows, ids, inspect}: {
  rows: Benchmark[]; ids: string[]; inspect: (policy: string) => void
}) {
  const maxTicks = Math.max(...rows.map(row => row.metrics.ticks))
  return <>
    <section className="retro-panel">
      <h3>Benchmark results <span>Same workload · one policy changes</span></h3>
      <div className="lab-scroll"><table>
        <thead><tr><th>Policy</th>{columns.map(k => <th key={k}>{labels[k]}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.policy}>
          <td><button title="Replay this run" onClick={() => inspect(row.policy)}>{row.policy} ↗</button></td>
          {columns.map(k => <td key={k}>{row.metrics[k]}</td>)}
        </tr>)}</tbody>
      </table></div>
      <p>Elapsed time and faults are totals. Wait, blocked, response and turnaround are per-process means in ticks. Select a policy to replay it.</p>
      <h4>CPU traces · 0 to {maxTicks} ticks</h4>
      {rows.map(row => <div key={row.policy} className="lab-compare-row">
        <span>{row.policy}</span><Strip cpu={row.cpu} ids={ids} length={maxTicks}/><span>{row.metrics.ticks}t</span>
      </div>)}
      <p>Grey segments show idle time. Empty space after a trace means the run has ended.</p>
    </section>
    <Quiz rows={rows}/>
  </>
}
