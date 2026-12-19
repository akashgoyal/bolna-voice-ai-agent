"""Vijay Sales CareCall - minimal backend for Bolna tools, webhooks and the dashboard."""
import json, os, re, sqlite3, urllib.request, uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

HERE = Path(__file__).parent
load_dotenv(HERE.parent / ".env")
DB = os.getenv("DB_PATH", str(HERE / "carecall.db"))
TOOL_TOKEN = os.getenv("TOOL_TOKEN", "")
WEBHOOK_TOKEN = os.getenv("WEBHOOK_TOKEN", "")
KB = json.loads((HERE / "knowledge.json").read_text())
SAFETY = {"swollen_battery", "smoke_or_burning", "severe_overheating"}
BOLNA_API_KEY = os.getenv("BOLNA_API_KEY", "")
BOLNA_AGENT_ID = os.getenv("BOLNA_AGENT_ID", "")
ACTIVE = {}  # the call placed from the dashboard: {"id", "phone", "at"}

app = FastAPI(title="Vijay Sales CareCall")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ---------- db ----------
def db():
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    return c

def now(): return datetime.now(timezone.utc).isoformat(timespec="seconds")
def digits(p): return re.sub(r"\D", "", p or "")[-10:]
def mask(p):
    d = digits(p)
    return f"+91 {d[:2]}XXXXX{d[-3:]}" if len(d) == 10 else (p or "unknown")

SCHEMA = """
CREATE TABLE IF NOT EXISTS customers(phone TEXT PRIMARY KEY, name TEXT, source TEXT);
CREATE TABLE IF NOT EXISTS purchases(order_ref TEXT PRIMARY KEY, phone TEXT, brand TEXT, model TEXT,
  purchase_date TEXT, os TEXT, warranty_until TEXT, warranty_type TEXT);
CREATE TABLE IF NOT EXISTS cases(case_id TEXT PRIMARY KEY, phone TEXT, order_ref TEXT, model TEXT,
  category TEXT, problem TEXT, severity TEXT, status TEXT, created_at TEXT, source TEXT);
CREATE TABLE IF NOT EXISTS calls(id TEXT PRIMARY KEY, source TEXT, caller TEXT, started_at TEXT, status TEXT,
  duration REAL, model TEXT, category TEXT, outcome TEXT, transcript TEXT, recording_url TEXT, raw TEXT);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, call_id TEXT, ts TEXT, kind TEXT, text TEXT);
"""

def seed(c):
    if c.execute("SELECT 1 FROM customers").fetchone(): return
    custs = [("9800000001", "Rahul Sharma"), ("9800000002", "Priya Patel"),
             ("9800000003", "Amit Verma"), ("9800000004", "Sneha Iyer")]
    if (mine := digits(os.getenv("DEMO_CALLER_NUMBER"))):
        custs.append((mine, os.getenv("DEMO_CALLER_NAME", "Demo Caller")))
    c.executemany("INSERT INTO customers VALUES(?,?,'demo')", custs)
    p = [("VS10421", "9800000001", "Samsung", "Samsung Galaxy S24", "2026-11-28", "Android 14 / One UI 6.1", "2027-11-27", "1-year brand warranty"),
         ("VS10422", "9800000002", "Apple", "Apple iPhone 15", "2026-12-02", "iOS 17", "2027-12-01", "1-year Apple limited warranty"),
         ("VS10423", "9800000003", "Xiaomi", "Redmi Note 13 Pro 5G", "2026-10-15", "Android 13 / MIUI 14", "2027-10-14", "1-year brand + 6-month accessories"),
         ("VS10424", "9800000004", "OnePlus", "OnePlus 12R", "2026-12-10", "Android 14 / OxygenOS 14", "2027-12-09", "1-year brand warranty")]
    if mine: p.append(("VS10425", mine, "Samsung", "Samsung Galaxy S24", "2026-12-12", "Android 14 / One UI 6.1", "2027-12-11", "1-year brand warranty"))
    c.executemany("INSERT INTO purchases VALUES(?,?,?,?,?,?,?,?)", p)
    t = datetime.now(timezone.utc)
    ago = lambda h: (t - timedelta(hours=h)).isoformat(timespec="seconds")
    c.executemany("INSERT INTO calls VALUES(?, 'demo', ?,?,?,?,?,?,?,?,NULL,NULL)", [
        ("demo-call-1", "9800000002", ago(26), "completed", 142, "Apple iPhone 15", "charging", "resolved", "Asked about USB-C fast charging; answered from KB."),
        ("demo-call-2", "9800000003", ago(20), "completed", 231, "Redmi Note 13 Pro 5G", "severe_overheating", "escalated", "Phone very hot while idle; safety steps given, case created."),
        ("demo-call-3", "9800000001", ago(5), "completed", 98, "Samsung Galaxy S24", "setup", "resolved", "Data transfer via Smart Switch explained."),
    ])
    c.execute("INSERT INTO cases VALUES('VS-CASE-DEMO1','9800000003','VS10423','Redmi Note 13 Pro 5G','severe_overheating',"
              "'Phone gets very hot even when idle','critical','open',?, 'demo')", (ago(20),))

with db() as c:
    c.executescript(SCHEMA); seed(c)


# ---------- auth for Bolna tool calls ----------
def check_tool(auth):
    if TOOL_TOKEN and (auth or "").removeprefix("Bearer ").strip() != TOOL_TOKEN:
        raise HTTPException(401, "bad tool token")

def live_call_id(c):
    """Call a mid-call tool event belongs to: the dashboard-placed call, else the latest in-progress Bolna call."""
    if ACTIVE and datetime.now(timezone.utc) - ACTIVE["at"] < timedelta(minutes=45): return ACTIVE["id"]
    r = c.execute("SELECT id FROM calls WHERE source='bolna' AND status IN ('queued','ringing','in-progress','initiated') "
                  "ORDER BY started_at DESC LIMIT 1").fetchone()
    return r["id"] if r else None

def log(c, kind, text, call_id=None):
    if (cid := call_id or live_call_id(c)):
        c.execute("INSERT INTO events(call_id,ts,kind,text) VALUES(?,?,?,?)", (cid, now(), kind, text))

def verified_purchase(c, phone, order_ref_last4):
    """Caller is verified only if registered phone AND last 4 chars of an order ref match."""
    d, ref = digits(phone), (order_ref_last4 or "").strip().upper()[-4:]
    if len(ref) < 4: return None
    rows = c.execute("SELECT p.*, cu.name FROM purchases p JOIN customers cu ON cu.phone=p.phone "
                     "WHERE substr(p.order_ref,-4)=?", (ref,)).fetchall()
    # On outbound calls Bolna's caller ID is the agent's own number, so also accept the number this call is connected to.
    live = ACTIVE.get("phone") or (c.execute("SELECT caller FROM calls WHERE source='bolna' AND status='in-progress' "
                                             "ORDER BY started_at DESC LIMIT 1").fetchone() or [None])[0]
    for cand in filter(None, (d, digits(live))):
        if (r := next((r for r in rows if r["phone"] == cand), None)): return r
    # Speech-to-text often mishears one digit: allow a single wrong digit when the order last-4 matches exactly.
    near = [r for r in rows if len(d) == 10 and sum(a != b for a, b in zip(r["phone"], d)) == 1]
    return near[0] if len(near) == 1 else None


# ---------- Bolna tools ----------
class CtxIn(BaseModel):
    phone: str
    order_ref_last4: str = ""

@app.post("/tools/get_customer_context")
def get_customer_context(b: CtxIn, authorization: str | None = Header(None)):
    check_tool(authorization)
    with db() as c:
        r = verified_purchase(c, b.phone, b.order_ref_last4)
        log(c, "verify", f"Verification {'passed' if r else 'failed'}" + (f": {r['name']}, {r['model']}" if r else ""))
        if not r:
            known = c.execute("SELECT 1 FROM customers WHERE phone=?", (digits(b.phone),)).fetchone()
            return {"verified": False, "message": "Could not verify. Ask for the registered mobile number and last 4 characters of the order reference." if known
                    else "No purchase found for this number. Ask for the registered mobile number."}
        return {"verified": True, "customer_name": r["name"], "order_ref": r["order_ref"], "brand": r["brand"], "model": r["model"],
                "os": r["os"], "purchase_date": r["purchase_date"], "warranty": f'{r["warranty_type"]}, valid until {r["warranty_until"]}'}

class KbIn(BaseModel):
    model: str = ""
    query: str

@app.post("/tools/search_mobile_knowledge")
def search_mobile_knowledge(b: KbIn, authorization: str | None = Header(None)):
    check_tool(authorization)
    words = set(re.findall(r"[a-z0-9]+", b.query.lower()))
    m = b.model.lower()
    hits = []
    for e in KB:
        if e["model"] != "all" and m and e["model"].lower() not in m and m not in e["model"].lower(): continue
        score = len(words & set(e["keywords"]))
        if score: hits.append((score, e))
    hits.sort(key=lambda x: -x[0])
    with db() as c:
        log(c, "knowledge", f'Searched "{b.query}" for {b.model or "any model"}: '
            + (", ".join(e["topic"].replace("_", " ") for _, e in hits[:2]) or "no approved answer"))
    if not hits:
        return {"found": False, "message": "No approved answer for this model/question. Say you cannot confirm and offer a service case."}
    return {"found": True, "results": [{"model": e["model"], "os": e["os"], "topic": e["topic"], "answer": e["answer"]} for _, e in hits[:2]]}

class CaseIn(BaseModel):
    phone: str
    order_ref_last4: str
    issue_category: str  # charging|battery|swollen_battery|smoke_or_burning|severe_overheating|connectivity|performance|display|other
    problem: str
    severity: str = "medium"  # low|medium|high|critical

@app.post("/tools/create_service_case")
def create_service_case(b: CaseIn, authorization: str | None = Header(None)):
    check_tool(authorization)
    with db() as c:
        r = verified_purchase(c, b.phone, b.order_ref_last4)
        if not r:
            log(c, "case", "Case NOT created: caller not verified")
            return {"success": False, "message": "Caller not verified; case NOT created. Do not tell the caller a case exists."}
        sev = "critical" if b.issue_category in SAFETY else b.severity
        cid = "VS-CASE-" + uuid.uuid4().hex[:6].upper()
        c.execute("INSERT INTO cases VALUES(?,?,?,?,?,?,?,?,?, 'bolna')",
                  (cid, r["phone"], r["order_ref"], r["model"], b.issue_category, b.problem, sev, "open", now()))
        log(c, "case", f"Case {cid} created ({sev}): {b.problem}")
    return {"success": True, "case_id": cid, "status": "open", "severity": sev,
            "note": "This is a service request, not a technician appointment. The service team will contact the customer."}


# ---------- Bolna webhook ----------
@app.post("/integrations/bolna/webhook")
async def bolna_webhook(req: Request, token: str = Query("")):
    if WEBHOOK_TOKEN and token != WEBHOOK_TOKEN: raise HTTPException(401)
    p = await req.json()
    cid = p.get("id") or p.get("execution_id") or p.get("call_sid")
    if not cid: return {"ok": False, "reason": "no execution id"}
    tel = p.get("telephony_data") or {}
    ext = p.get("extracted_data") or {}
    if isinstance(ext, str):
        try: ext = json.loads(ext)
        except ValueError: ext = {}
    # dispositions may arrive grouped by category or as {name: {"value": ...}}; flatten to name -> value
    flat = {}
    def walk(d):
        for k, v in (d.items() if isinstance(d, dict) else []):
            if isinstance(v, dict) and k not in ("phone_model", "issue_category", "call_outcome"): walk(v)
            else: flat[k] = (v.get("value") or v.get("objective") or v.get("subjective")) if isinstance(v, dict) else v
    walk(ext); ext = flat
    # outbound (dashboard or Bolna test call): the customer is the number dialled; inbound: the caller
    caller = (tel.get("to_number") if tel.get("call_type") == "outbound" else tel.get("from_number")) \
        or p.get("user_number") or (p.get("context_details") or {}).get("recipient_phone_number")
    outcome = ext.get("call_outcome")
    with db() as c:
        prev = c.execute("SELECT status FROM calls WHERE id=?", (cid,)).fetchone()
        if not prev or prev["status"] != p.get("status"): log(c, "status", f"Call {p.get('status')}", cid)
        if not outcome and p.get("status") == "completed":
            recent = c.execute("SELECT 1 FROM cases WHERE phone=? AND created_at>=?",
                               (digits(caller), (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat())).fetchone()
            outcome = "escalated" if recent else "completed"
        c.execute("""INSERT INTO calls VALUES(?, 'bolna', ?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET status=excluded.status, caller=coalesce(excluded.caller,caller), duration=coalesce(excluded.duration,duration),
            model=coalesce(excluded.model,model), category=coalesce(excluded.category,category),
            outcome=coalesce(excluded.outcome,outcome), transcript=coalesce(excluded.transcript,transcript),
            recording_url=coalesce(excluded.recording_url,recording_url), raw=excluded.raw""",
            (cid, digits(caller) or caller, p.get("created_at") or now(), p.get("status"),
             p.get("conversation_duration") or tel.get("duration"), ext.get("phone_model"), ext.get("issue_category"),
             outcome, p.get("transcript"), tel.get("recording_url"), json.dumps(p)[:50000]))
    return {"ok": True}


# ---------- dashboard ----------
@app.get("/dashboard/summary")
def get_dashboard_summary():
    with db() as c:
        q = lambda s, *a: c.execute(s, a).fetchone()[0]
        recent = c.execute("SELECT id,source,caller,started_at,model,category,outcome FROM calls ORDER BY started_at DESC LIMIT 5").fetchall()
        return {"total_calls": q("SELECT count(*) FROM calls"),
                "completed_calls": q("SELECT count(*) FROM calls WHERE status='completed'"),
                "resolved": q("SELECT count(*) FROM calls WHERE outcome='resolved'"),
                "escalated_cases": q("SELECT count(*) FROM cases"),
                "live_calls": q("SELECT count(*) FROM calls WHERE source='bolna'"),
                "recent": [dict(r, caller=mask(r["caller"])) for r in recent]}

@app.get("/calls")
def calls():
    with db() as c:
        rows = c.execute("SELECT id,source,caller,started_at,status,duration,model,category,outcome,transcript,recording_url FROM calls ORDER BY started_at DESC").fetchall()
    return [dict(r, caller=mask(r["caller"])) for r in rows]

@app.get("/cases")
def cases():
    with db() as c:
        rows = c.execute("SELECT k.*, cu.name customer FROM cases k LEFT JOIN customers cu ON cu.phone=k.phone ORDER BY created_at DESC").fetchall()
    return [dict(r, phone=mask(r["phone"])) for r in rows]

@app.get("/customers")
def customers():
    with db() as c:
        rows = c.execute("SELECT cu.name, cu.phone, cu.source, p.* FROM customers cu JOIN purchases p ON p.phone=cu.phone").fetchall()
    return [dict(r, phone=mask(r["phone"])) for r in rows]

@app.get("/kb", response_class=HTMLResponse)
def kb_page():
    """Plain page of approved KB content - can be added to Bolna's knowledge base as a URL."""
    order = sorted(KB, key=lambda e: (e["model"] == "all", e["model"], e["topic"]))
    body = "".join(f"<h2>{'All Vijay Sales mobile phones' if e['model'] == 'all' else e['model'] + ' (' + e['os'] + ')'}: "
                   f"{e['topic'].replace('_', ' ')}</h2><p>{e['answer']}</p>" for e in order)
    return f"<html><head><title>Vijay Sales CareCall Mobile KB</title></head><body><h1>Vijay Sales CareCall - Approved Mobile Knowledge</h1>{body}</body></html>"


# ---------- dashboard-placed calls + live view ----------
def bolna(method, path, body=None):
    req = urllib.request.Request("https://api.bolna.ai" + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {BOLNA_API_KEY}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read() or b"{}")

RECENT = []  # (time, phone) of calls placed, for a simple abuse limit on the public tunnel

def place_call(phone: str, user_data: dict, note: str):
    if not (BOLNA_API_KEY and BOLNA_AGENT_ID):
        raise HTTPException(400, "Set BOLNA_API_KEY and BOLNA_AGENT_ID in .env and restart the backend.")
    d = digits(phone)
    if len(d) != 10 or d[0] not in "6789": raise HTTPException(400, "Enter a valid 10-digit Indian mobile number.")
    t = datetime.now(timezone.utc)
    RECENT[:] = [(at, n) for at, n in RECENT if t - at < timedelta(days=1)]
    if any(n == d and t - at < timedelta(minutes=2) for at, n in RECENT):
        raise HTTPException(429, "We are already calling this number. Please wait 2 minutes before trying again.")
    if len(RECENT) >= int(os.getenv("MAX_CALLS_PER_DAY", "30")):
        raise HTTPException(429, "Daily demo call limit reached.")
    try:
        res = bolna("POST", "/call", {"agent_id": BOLNA_AGENT_ID, "recipient_phone_number": "+91" + d, "user_data": user_data})
    except urllib.error.HTTPError as e:
        body = e.read().decode()[:300]
        if "verified phone numbers" in body:
            raise HTTPException(400, "This demo can only call numbers verified in the Bolna account (trial limit). "
                                     "Verify this number in Bolna's dashboard, or use an already verified number.")
        raise HTTPException(502, f"Bolna refused the call: {body}")
    cid = res.get("execution_id") or res.get("id")
    if not cid: raise HTTPException(502, f"Unexpected Bolna response: {res}")
    RECENT.append((t, d))
    ACTIVE.update(id=cid, phone=d, at=t)
    with db() as c:
        c.execute("INSERT OR IGNORE INTO calls(id,source,caller,started_at,status) VALUES(?, 'bolna', ?, ?, 'queued')", (cid, d, now()))
        log(c, "status", note, cid)
    return cid

class StartIn(BaseModel):
    phone: str

@app.post("/calls/start")
def start_call(b: StartIn):
    """Ask Bolna to ring this number with the CareCall agent (a real call that uses Bolna balance)."""
    return {"call_id": place_call(b.phone, {"callback_issue": "none", "callback_name": "", "callback_phone": digits(b.phone)},
                                  "Call placed from dashboard, ringing the customer")}

class SupportIn(BaseModel):
    phone: str
    issue: str
    name: str = ""
    consent: bool = False

@app.post("/support/request")
def support_request(b: SupportIn):
    """Customer support form: Bolna calls the customer back with the issue they typed."""
    issue, name = " ".join(b.issue.split())[:300], " ".join(b.name.split())[:60]
    if not b.consent: raise HTTPException(400, "Please agree to receive the call.")
    if len(issue) < 5: raise HTTPException(400, "Please describe your issue in a line or two.")
    cid = place_call(b.phone, {"callback_issue": issue, "callback_name": name or "customer", "callback_phone": digits(b.phone)},
                     "Website support request received, calling the customer back")
    with db() as c:
        log(c, "request", f'Customer wrote: "{issue}"', cid)
    return {"call_id": cid}

@app.get("/calls/{cid}/live")
def live(cid: str):
    with db() as c:
        call = c.execute("SELECT id,caller,started_at,status,duration,model,category,outcome,transcript,recording_url FROM calls WHERE id=?", (cid,)).fetchone()
        if not call: raise HTTPException(404)
        call = dict(call)
        # Bolna finalises the transcript at call end; pull it (and status) from the execution if the webhook hasn't yet.
        if BOLNA_API_KEY and not call["transcript"]:
            try:
                ex = bolna("GET", f"/executions/{cid}")
                st, tr = ex.get("status"), ex.get("transcript")
                if st and st != call["status"]: log(c, "status", f"Call {st}", cid)
                c.execute("UPDATE calls SET status=coalesce(?,status), transcript=coalesce(?,transcript) WHERE id=?", (st, tr, cid))
                call.update(status=st or call["status"], transcript=tr or call["transcript"])
            except Exception:
                pass
        if call["status"] in ("completed", "call-disconnected", "failed", "no-answer", "busy", "canceled", "error") and ACTIVE.get("id") == cid:
            ACTIVE.clear()
        events = [dict(r) for r in c.execute("SELECT ts,kind,text FROM events WHERE call_id=? ORDER BY id", (cid,))]
    return dict(call, caller=mask(call["caller"]), events=events)
