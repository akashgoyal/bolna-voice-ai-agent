import { useEffect, useRef, useState } from 'react'
import './support.css'

const STEPS: Record<string, string> = {
  queued: 'Connecting you to Asha, our AI care assistant…', initiated: 'Dialling your number…', ringing: 'Your phone is ringing, please pick up 📞',
  'in-progress': "You're on the call with Asha 💬", completed: 'Call ended. Thanks for reaching out!',
  'call-disconnected': 'Call ended. Thanks for reaching out!', 'no-answer': "We couldn't reach you. Please try again in 2 minutes.",
  busy: 'Your line was busy. Please try again in 2 minutes.', failed: "The call couldn't be connected. Please try again.",
}
const DONE = ['completed', 'call-disconnected', 'no-answer', 'busy', 'failed', 'canceled', 'error']

const PHONES = [
  { name: 'Samsung Galaxy S24', tag: '6.2" 120Hz AMOLED · IP68 · Galaxy AI', price: 'Demo price ₹74,999', c1: '#c9b8e8', c2: '#7d6aa8' },
  { name: 'Apple iPhone 15', tag: '6.1" OLED · USB-C · 48MP camera', price: 'Demo price ₹69,900', c1: '#f6c9d3', c2: '#d98ba0' },
  { name: 'Redmi Note 13 Pro 5G', tag: '6.67" 1.5K AMOLED · 200MP · 67W', price: 'Demo price ₹24,999', c1: '#bfe3d0', c2: '#4f9a7a' },
  { name: 'OnePlus 12R', tag: '6.78" 120Hz · 100W SUPERVOOC', price: 'Demo price ₹39,999', c1: '#c7d6ef', c2: '#3c5f9e' },
]
const TOPICS = ['Colour looks different from the photo', 'Battery drains quickly', 'Brightness feels wrong', 'A feature seems missing', 'Phone feels warm', 'Charging is slow']

export default function Support() {
  const [f, setF] = useState({ name: '', phone: '', model: '', issue: '', consent: false })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [callId, setCallId] = useState<string | null>(null)
  const [status, setStatus] = useState('queued')
  const [q, setQ] = useState('')
  const care = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!callId) return
    const t = setInterval(() => fetch(`/api/calls/${callId}/live`).then(r => r.json()).then(d => d.status && setStatus(d.status)).catch(() => {}), 2500)
    return () => clearInterval(t)
  }, [callId])

  const goCare = (patch: Partial<typeof f> = {}) => { setF(x => ({ ...x, ...patch })); care.current?.scrollIntoView({ behavior: 'smooth' }) }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true)
    const issue = f.model ? `[${f.model}] ${f.issue}` : f.issue
    const r = await fetch('/api/support/request', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: f.name, phone: f.phone, issue, consent: f.consent }) })
    const d = await r.json().catch(() => ({})); setBusy(false)
    if (r.ok) { setCallId(d.call_id); setStatus('queued') } else setErr(d.detail ?? 'Something went wrong, please try again.')
  }
  const done = DONE.includes(status)
  const shown = PHONES.filter(p => p.name.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="st">
      <div className="st-demo">Hackathon demo · original design, not the official Vijay Sales website · synthetic data</div>

      <header className="st-head">
        <div className="st-brand"><span className="st-mark">VS</span><div><b>Vijay Sales</b><small>CareCall demo</small></div></div>
        <div className="st-search"><span>🔍</span><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search phones in this demo" /></div>
        <div className="st-icons"><span>📍 Mumbai 400001</span><span>👤 Account</span><span>🛒 Cart</span></div>
      </header>
      <nav className="st-cats">{['Mobiles', 'Laptops', 'Televisions', 'Audio', 'Appliances', 'Accessories'].map(c => <span key={c}>{c}</span>)}
        <button onClick={() => goCare()}>Customer Care</button></nav>
      <div className="st-offers"><span>⚡ Callback in seconds with CareCall</span><span>🗣️ Hindi · Hinglish · English</span><span>🛡️ Order details shared only after verification</span></div>

      <section className="st-hero">
        <div className="st-hero-txt">
          <p className="st-kicker">New phone, small worries?</p>
          <h1>Talk to Asha.<br />She'll call you back.</h1>
          <p>Colour looks different? Battery feels quick to drain? Tell us in a line, and our AI care assistant calls you within seconds to listen, explain and help.</p>
          <button onClick={() => goCare()}>Get a callback</button>
        </div>
        <div className="st-hero-art" aria-hidden>
          {PHONES.slice(0, 3).map((p, i) => <div key={p.name} className={`st-ph st-ph${i}`} style={{ background: `linear-gradient(150deg, ${p.c1}, ${p.c2})` }}><i /></div>)}
          <div className="st-bubble">"नमस्ते, मैं Asha बोल रही हूँ 😊"</div>
        </div>
      </section>

      <section className="st-sec">
        <div className="st-sechead"><h2>Phones in this demo</h2><span>Bought one of these? We're here to help.</span></div>
        <div className="st-grid">
          {shown.map(p => (
            <article key={p.name} className="st-card">
              <div className="st-card-art"><div className="st-ph sm" style={{ background: `linear-gradient(150deg, ${p.c1}, ${p.c2})` }}><i /></div></div>
              <h3>{p.name}</h3><p>{p.tag}</p><b>{p.price}</b>
              <button onClick={() => goCare({ model: p.name })}>Get help with this phone</button>
            </article>
          ))}
          {!shown.length && <p className="st-empty">No demo phone matches "{q}".</p>}
        </div>
      </section>

      <section className="st-sec st-care" ref={care}>
        <div className="st-care-info">
          <h2>Customer Care</h2>
          <p>Pick what's on your mind or write it in your own words. Asha listens first, answers from approved product facts, and raises a service request if something really needs checking.</p>
          <div className="st-chips">{TOPICS.map(t => <button key={t} className={f.issue === t ? 'on' : ''} onClick={() => setF({ ...f, issue: t })}>{t}</button>)}</div>
          <ol className="st-how"><li><b>Tell us</b> your issue and number</li><li><b>Pick up</b> Asha's call within seconds</li><li><b>Verify</b> with your order ID's last 4 characters</li><li><b>Relax</b>: real issues become a tracked service request</li></ol>
        </div>

        <div className="st-form">
          {!callId ? (
            <form onSubmit={submit}>
              <h3>Request a callback</h3>
              <label>Your name<input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Akash" maxLength={60} /></label>
              <label>Mobile number<div className="st-phone"><span>+91</span>
                <input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="10-digit mobile number" inputMode="numeric" required /></div></label>
              <label>Your phone<select value={f.model} onChange={e => setF({ ...f, model: e.target.value })}>
                <option value="">Select (optional)</option>{PHONES.map(p => <option key={p.name}>{p.name}</option>)}</select></label>
              <label>What's the issue?<textarea value={f.issue} onChange={e => setF({ ...f, issue: e.target.value })} maxLength={280} rows={3} required
                placeholder="e.g. My red phone doesn't look as red as the photo, and the battery seems to drain fast." /></label>
              <label className="st-consent"><input type="checkbox" checked={f.consent} onChange={e => setF({ ...f, consent: e.target.checked })} />
                I agree to receive a call from the CareCall AI assistant on this number.</label>
              {err && <p className="st-err">{err}</p>}
              <button disabled={busy || f.phone.length !== 10 || !f.consent}>{busy ? 'Connecting…' : 'Call me now'}</button>
            </form>
          ) : (
            <div className="st-status">
              <div className={`st-ring ${done ? 'off' : ''}`}>📞</div>
              <h3>{done ? 'Thank you!' : "We're calling you"}</h3>
              <p className="st-step">{STEPS[status] ?? `Call status: ${status}`}</p>
              <p className="st-hint">Keep your <b>order ID's last 4 characters</b> handy for verification.</p>
              {done && <button onClick={() => { setCallId(null); setF({ ...f, issue: '' }) }}>Raise another request</button>}
            </div>
          )}
        </div>
      </section>

      <footer className="st-foot">
        <div><b>CareCall demo</b><p>An AI voice care assistant concept built on Bolna for a hackathon. Product prices and data on this page are illustrative only.</p></div>
        <div><b>Help</b><p>Callback support<br />Service requests<br />Warranty basics</p></div>
        <div><b>Shop</b><p>Mobiles<br />Laptops<br />Audio</p></div>
      </footer>
    </div>
  )
}
