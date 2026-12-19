import { useEffect, useState } from 'react'

type Row = Record<string, any>
type Tab = 'Overview' | 'Live Call' | 'Calls' | 'Service Cases' | 'Customers'
const TABS: Tab[] = ['Overview', 'Live Call', 'Calls', 'Service Cases', 'Customers']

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

const ICON: Record<string, string> = { status: '📞', request: '📝', verify: '🔐', knowledge: '📘', case: '🛠️' }
const ENDED = ['completed', 'call-disconnected', 'failed', 'no-answer', 'busy', 'canceled', 'error']

function Transcript({ text }: { text: string }) {
  const turns = text.split('\n').map(l => l.match(/^\s*(assistant|user|agent|bot|customer)\s*:\s*(.*)$/i)).filter(Boolean) as RegExpMatchArray[]
  if (!turns.length) return <pre className="tx-raw">{text}</pre>
  return <div className="chat">{turns.map((m, i) => {
    const me = /assistant|agent|bot/i.test(m[1])
    return <div key={i} className={`bubble ${me ? 'agent' : 'user'}`}><small>{me ? 'Asha (AI agent)' : 'Customer'}</small>{m[2]}</div>
  })}</div>
}

function LiveCall() {
  const [phone, setPhone] = useState('')
  const [callId, setCallId] = useState<string | null>(null)
  const [live, setLive] = useState<Row | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!callId) return
    let on = true
    const tick = () => fetch(`/api/calls/${callId}/live`).then(r => r.json()).then(d => on && setLive(d)).catch(() => {})
    tick(); const t = setInterval(tick, 2000)
    return () => { on = false; clearInterval(t) }
  }, [callId])
  const start = async () => {
    setBusy(true); setMsg(''); setLive(null)
    const r = await fetch('/api/calls/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) })
    const d = await r.json(); setBusy(false)
    if (r.ok) setCallId(d.call_id); else setMsg(d.detail ?? 'Could not start the call')
  }
  const ended = live && ENDED.includes(live.status)
  return <>
    <div className="callbar">
      <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="Customer mobile number (10 digits)" inputMode="tel" />
      <button onClick={start} disabled={busy || (!!live && !ended)}>{busy ? 'Calling…' : '📞 Call customer'}</button>
    </div>
    <p className="note">Places a real call through Bolna with the CareCall agent (uses Bolna balance). Live panel refreshes every 2s.</p>
    {msg && <p className="err">{msg}</p>}
    {live && <div className="live">
      <section className="panel">
        <div className="panelhead"><h3>Call {live.caller}</h3><Pill v={live.status} />{!ended && <span className="dot" />}</div>
        <p className="note">{live.model ? `${live.model} · ` : ''}{live.outcome ? `Outcome: ${label(live.outcome)}` : 'In progress'}</p>
        <h4>Live agent activity</h4>
        <ol className="timeline">{live.events.map((e: Row, i: number) =>
          <li key={i}><span>{ICON[e.kind] ?? '•'}</span><div><b>{e.text}</b><small>{fmt(e.ts)}</small></div></li>)}</ol>
      </section>
      <section className="panel">
        <h3>Transcript</h3>
        {live.transcript ? <Transcript text={live.transcript} />
          : <p className="note">{ended ? 'Waiting for Bolna to send the transcript…' : 'Bolna sends the full conversation text when the call ends. Agent activity on the left updates live during the call.'}</p>}
        {live.recording_url && <p><a href={live.recording_url} target="_blank">▶ Call recording</a></p>}
      </section>
    </div>}
  </>
}

export default function App() {
  const [tab, setTab] = useState<Tab>('Overview')
  const View = { Overview, 'Live Call': LiveCall, Calls, 'Service Cases': Cases, Customers }[tab]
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
