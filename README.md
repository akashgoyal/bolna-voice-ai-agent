# Vijay Sales CareCall — Inbound AI Voice Support (hackathon MVP)

An inbound Hindi/Hinglish voice assistant for Vijay Sales mobile-phone customers. **Bolna** runs the voice agent, telephony, and conversation. A small FastAPI + SQLite backend provides the agent's tools and records calls from Bolna webhooks. A React dashboard shows what happened.

```
Caller ──► Bolna number ──► Bolna agent (Hinglish, KB, prompt)
                               │ custom functions (HTTPS)
                               ▼
                 FastAPI /tools/*  ──► SQLite (customers, purchases, cases, calls)
Bolna webhook ──► /integrations/bolna/webhook        ▲
                                     React dashboard ─┘ (/dashboard/summary, /calls, /cases, /customers)
```

All customers and purchases are **synthetic**. Seeded calls and cases are tagged **DEMO**. Only records written by the Bolna webhook or created by the live agent are tagged **LIVE · Bolna**.

## Run locally
```bash
cp .env.example .env            # set TOOL_TOKEN, WEBHOOK_TOKEN, DEMO_CALLER_NUMBER (your phone)
python3.12 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
cd backend && ../.venv/bin/uvicorn main:app --port 8000     # API on :8000 (creates carecall.db + seed)
cd frontend && npm install && npm run dev                   # dashboard on :5173
cloudflared tunnel --url http://localhost:8000              # or ngrok; put the https URL in PUBLIC_URL
```
After changing `DEMO_CALLER_NUMBER`, delete `backend/carecall.db` so the seed runs again.

## Live Bolna setup (created via the Bolna MCP)
- Agent **Vijay Sales CareCall**, id `a2ddb115-0119-43f3-89c2-d04b0a1ca351`: gpt-4.1-mini, Sarvam saaras:v4 (hi) transcriber, Sarvam bulbul:v4-flash voice "Aparna", 3 custom functions, webhook set, post-call extractions `phone_model`, `issue_category`, `call_outcome`.
- Knowledge base (URL `/kb`) rag_id `1c48a8e4-fa6f-44b6-a316-232bd37b44c8`. Attach it in the dashboard: Agent > LLM > Knowledge base.
- Tool and webhook token auth is **off** for the demo (synthetic data only). To enable it, set `TOOL_TOKEN` / `WEBHOOK_TOKEN` in `.env`, then add `Bearer <TOOL_TOKEN>` as each function's API token and `?token=<WEBHOOK_TOKEN>` to the webhook URL in Bolna.
- The quick-tunnel URL changes every time cloudflared restarts. When it does, update the 3 function URLs, the webhook and the KB source in Bolna (or ask Claude to do it with the Bolna MCP).
- No phone number yet: buy or assign one under *Phone numbers* and select this agent for inbound calls.

## Configure Bolna manually (alternative)
1. **Create agent**: Free-flowing agent, language Hindi (or multilingual/Hinglish). Pick a Hindi-capable voice and transcriber (for example Deepgram/Sarvam ASR, ElevenLabs/Sarvam TTS).
2. **Prompt**: paste the welcome message and system prompt from [`bolna/agent_prompt.md`](bolna/agent_prompt.md).
3. **Knowledge base**: add `PUBLIC_URL/kb` as a URL source (or upload a PDF of that page), then attach it to the agent.
4. **Functions**: run `.venv/bin/python bolna/render_functions.py` and paste each of the 3 JSON blocks into *Agent > Functions > Add custom function*.
5. **Analytics**: paste the extraction prompt from `agent_prompt.md`. Set the webhook URL to `PUBLIC_URL/integrations/bolna/webhook?token=WEBHOOK_TOKEN`.
6. **Inbound**: buy or assign a phone number under *Phone numbers* and set this agent as its **inbound** agent.

If you connected the Bolna MCP in Claude Desktop, you can instead ask Claude to create or update the agent from these files.

## Website callback demo
Open http://localhost:5173/support: a demo Vijay Sales-style Customer Care page (clearly labelled as a hackathon demo). The customer types the issue in a line or two plus a mobile number and submits. The backend (`POST /support/request`) asks Bolna to call them, passing `callback_name`, `callback_phone` and `callback_issue` so Asha opens with "you wrote on our website that…". Follow the call on the dashboard's **Live Call** tab. Calls are limited to one per number every 2 minutes and `MAX_CALLS_PER_DAY` (default 30), because each call uses Bolna balance.

## Demo script
Call the Bolna number from `DEMO_CALLER_NUMBER`. To verify, give your registered number and order last-4 `0425` (Galaxy S24).
1. **Product help**: "Mera phone slow charge ho raha hai, fast charging kaise on karu?" The agent verifies you, searches the KB for Galaxy S24, and answers with the 25W / Fast charging steps.
2. **Safety escalation**: "Phone ki battery phool gayi hai aur garam ho rahi hai." The agent gives the stop-and-unplug safety steps, creates a **critical** case, and reads out the case ID. Open the dashboard's **Service Cases** tab to see the **LIVE · Bolna** case within 5 seconds. The call appears under **Calls** when the webhook fires.

Other seeded customers: 9800000001/0421 (Galaxy S24), 9800000002/0422 (iPhone 15), 9800000003/0423 (Redmi Note 13 Pro 5G), 9800000004/0424 (OnePlus 12R).

## API
| Endpoint | Purpose |
|---|---|
| `POST /tools/get_customer_context` | Verify the caller (phone + order last-4) and return the purchase. Nothing is disclosed before verification. |
| `POST /tools/search_mobile_knowledge` | Model-specific approved answers; returns `found:false` so the agent says it can't confirm |
| `POST /tools/create_service_case` | Creates a case for verified callers only; safety categories are forced to `critical` |
| `POST /integrations/bolna/webhook` | Upserts the call (status, duration, transcript, recording, extracted model/category/outcome) |
| `GET /dashboard/summary`, `/calls`, `/cases`, `/customers` | Dashboard data (phone numbers masked) |
| `GET /kb` | Approved KB as HTML, for Bolna's knowledge base |

Tool calls require `Authorization: Bearer $TOOL_TOKEN`.

## Notes / next steps
- The KB content in `backend/knowledge.json` is sample content. Check it against official manuals before a real deployment.
- Possible next steps: per-model PDF manuals in the Bolna KB, linking cases to Bolna execution IDs, and a human-transfer number in Bolna for live handoff.
