import { useEffect, useState } from 'react'
import './support.css'

const STEPS: Record<string, string> = {
  queued: 'Connecting to our AI care assistant…', initiated: 'Dialling your number…', ringing: 'Your phone is ringing, please pick up 📞',
  'in-progress': 'You are on the call with Asha, our AI care assistant 💬', completed: 'Call ended. Thank you for contacting Vijay Sales CareCall!',
  'call-disconnected': 'Call ended. Thank you for contacting Vijay Sales CareCall!', 'no-answer': 'We could not reach you. Please try again in 2 minutes.',
  busy: 'Your line was busy. Please try again in 2 minutes.', failed: 'The call could not be connected. Please try again.',
}
const DONE = ['completed', 'call-disconnected', 'no-answer', 'busy', 'failed', 'canceled', 'error']

export default function Support() {
  const [f, setF] = useState({ name: '', phone: '', issue: '', consent: false })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [callId, setCallId] = useState<string | null>(null)
  const [status, setStatus] = useState('queued')

  useEffect(() => {
    if (!callId) return
    const t = setInterval(() => fetch(`/api/calls/${callId}/live`).then(r => r.json()).then(d => d.status && setStatus(d.status)).catch(() => {}), 2500)
    return () => clearInterval(t)
  }, [callId])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true)
    const r = await fetch('/api/support/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
    const d = await r.json().catch(() => ({})); setBusy(false)
    if (r.ok) { setCallId(d.call_id); setStatus('queued') } else setErr(d.detail ?? 'Something went wrong, please try again.')
  }
  const done = DONE.includes(status)

  return (
    <div className="vs">
      <div className="vs-demo">Hackathon demo · not the official Vijay Sales website · uses synthetic data</div>
      <header className="vs-top">
        <div className="vs-logo">VIJAY <b>SALES</b></div>
        <nav><span>Mobiles</span><span>Laptops</span><span>TVs</span><span>Appliances</span><span className="on">Customer Care</span></nav>
      </header>

      <section className="vs-hero">
        <div>
          <h1>Bought a phone from us?<br />We'll call you right back.</h1>
          <p>Tell us what's bothering you in a line or two. <b>Asha</b>, our Hindi and Hinglish AI care assistant, will call you within seconds, listen patiently and help. Real problems become a tracked service request.</p>
          <ul><li>📞 Instant callback, no waiting in a queue</li><li>🗣️ Talk in Hindi, Hinglish or English</li><li>🛡️ Your order details are shared only after verification</li></ul>
        </div>

        <div className="vs-card">
          {!callId ? (
            <form onSubmit={submit}>
              <h2>Request a callback</h2>
              <label>Your name<input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Akash" maxLength={60} /></label>
              <label>Mobile number<div className="vs-phone"><span>+91</span>
                <input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="10-digit mobile number" inputMode="numeric" required /></div></label>
              <label>What's the issue?<textarea value={f.issue} onChange={e => setF({ ...f, issue: e.target.value })} maxLength={300} rows={3} required
                placeholder="e.g. My new phone's red colour doesn't look like the photo, and the battery seems to drain fast." /></label>
              <label className="vs-consent"><input type="checkbox" checked={f.consent} onChange={e => setF({ ...f, consent: e.target.checked })} />
                I agree to receive a call from the Vijay Sales CareCall AI assistant on this number.</label>
              {err && <p className="vs-err">{err}</p>}
              <button disabled={busy || f.phone.length !== 10 || !f.consent}>{busy ? 'Connecting…' : 'Call me now'}</button>
            </form>
          ) : (
            <div className="vs-status">
              <div className={`vs-ring ${done ? 'off' : ''}`}>📞</div>
              <h2>{done ? 'Thank you!' : "We're calling you"}</h2>
              <p className="vs-step">{STEPS[status] ?? `Call status: ${status}`}</p>
              <p className="vs-hint">Asha may ask for the <b>last 4 characters of your order ID</b> to verify you.</p>
              {done && <button onClick={() => { setCallId(null); setF({ ...f, issue: '' }) }}>Raise another request</button>}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
