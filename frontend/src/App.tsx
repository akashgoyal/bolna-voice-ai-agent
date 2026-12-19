import { useEffect, useState } from 'react'

type Row = Record<string, any>
type Tab = 'Overview' | 'Calls' | 'Service Cases' | 'Customers'
const TABS: Tab[] = ['Overview', 'Calls', 'Service Cases', 'Customers']

function useApi<T>(path: string, every = 5000) {
  const [data, setData] = useState<T | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    let on = true
    const load = () => fetch('/api' + path).then(r => r.json()).then(d => { if (on) { setData(d); setErr(false) } }).catch(() => on && setErr(true))
    load(); const t = setInterval(load, every)
    return () => { on = false; clearInterval(t) }
  }, [path])
  return { data, err }
}

const fmt = (s?: string) => (s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-')
const label = (s?: string) => (s ? s.replace(/_/g, ' ') : '-')
const Src = ({ s }: { s: string }) => <span className={`src ${s}`}>{s === 'bolna' ? 'LIVE · Bolna' : 'DEMO'}</span>
const Pill = ({ v }: { v?: string }) => <span className={`pill ${v ?? ''}`}>{label(v)}</span>

function Table({ cols, rows }: { cols: [string, (r: Row) => any][]; rows: Row[] }) {
  if (!rows.length) return <p className="empty">No records yet.</p>
  return (
    <div className="tablewrap"><table>
      <thead><tr>{cols.map(([h]) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{cols.map(([h, f]) => <td key={h} data-h={h}>{f(r)}</td>)}</tr>)}</tbody>
    </table></div>
  )
}

const callCols: [string, (r: Row) => any][] = [
  ['Source', r => <Src s={r.source} />], ['Caller', r => r.caller], ['Date / time', r => fmt(r.started_at)],
  ['Phone model', r => r.model ?? '-'], ['Issue', r => label(r.category)], ['Outcome', r => <Pill v={r.outcome ?? r.status} />],
]

function Overview() {
  const { data: s, err } = useApi<Row>('/dashboard/summary')
  if (err) return <p className="empty">Backend not reachable on :8000.</p>
  if (!s) return <p className="empty">Loading…</p>
  const cards = [['Total inbound calls', s.total_calls], ['Completed calls', s.completed_calls], ['Resolved queries', s.resolved], ['Escalated cases', s.escalated_cases]]
  return <>
    <div className="cards">{cards.map(([k, v]) => <div className="card" key={k}><div className="num">{v}</div><div className="lbl">{k}</div></div>)}</div>
    <p className="note">{s.live_calls ? `${s.live_calls} real Bolna call(s) received.` : 'No real Bolna calls yet — figures below include DEMO sample records only.'} Auto-refreshes every 5s.</p>
    <h3>Recent call activity</h3>
    <Table cols={callCols} rows={s.recent} />
  </>
}

function Calls() {
  const { data } = useApi<Row[]>('/calls')
  const cols = [...callCols, ['Transcript', (r: Row) => r.recording_url ? <a href={r.recording_url} target="_blank">Recording</a>
    : r.transcript ? <details><summary>View</summary><pre>{r.transcript}</pre></details> : '-'] as [string, (r: Row) => any]]
  return <Table cols={cols} rows={data ?? []} />
}

function Cases() {
  const { data } = useApi<Row[]>('/cases')
  return <Table rows={data ?? []} cols={[
    ['Source', r => <Src s={r.source} />], ['Case ID', r => <b>{r.case_id}</b>], ['Customer', r => r.customer ?? r.phone],
    ['Mobile model', r => r.model], ['Issue', r => <><div>{label(r.category)}</div><small>{r.problem}</small></>],
    ['Severity', r => <Pill v={r.severity} />], ['Status', r => <Pill v={r.status} />], ['Created', r => fmt(r.created_at)],
  ]} />
}

function Customers() {
  const { data } = useApi<Row[]>('/customers', 30000)
  return <>
    <p className="note">Synthetic demo customers. Callers verify with registered number + last 4 of order ref.</p>
    <Table rows={data ?? []} cols={[
      ['Customer', r => r.name], ['Phone', r => r.phone], ['Order ref', r => r.order_ref], ['Model', r => r.model],
      ['OS', r => r.os], ['Purchased', r => r.purchase_date], ['Warranty', r => `${r.warranty_type} (till ${r.warranty_until})`],
    ]} />
  </>
}

export default function App() {
  const [tab, setTab] = useState<Tab>('Overview')
  const View = { Overview, Calls, 'Service Cases': Cases, Customers }[tab]
  return (
    <div className="app">
      <aside>
        <div className="brand"><span className="logo">VS</span><div><b>CareCall</b><small>Vijay Sales · Mobile support</small></div></div>
        <nav>{TABS.map(t => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</nav>
        <div className="foot">Inbound AI voice · Hindi / Hinglish<br />Powered by Bolna</div>
      </aside>
      <main>
        <header><h1>{tab}</h1><span className="legend"><Src s="bolna" /> real calls &nbsp; <Src s="demo" /> sample data</span></header>
        <View />
      </main>
    </div>
  )
}
