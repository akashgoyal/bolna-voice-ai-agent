# CareCall demo recording script (about 4 minutes)

## Before you hit record
- [ ] Backend running and the tunnel up (`curl <PUBLIC_URL>/dashboard/summary` returns JSON)
- [ ] Dashboard open at http://localhost:5173 on the **Overview** tab
- [ ] Bolna agent page open in a second tab, knowledge base attached, Call tab timeouts raised
- [ ] Your phone on speaker, close to the mic, with notifications silenced
- [ ] Screen recorder capturing system audio + mic (QuickTime: File > New Screen Recording, Options > Microphone)
- [ ] Order last-4 for your number: **0425** (Samsung Galaxy S24)

> Honesty note: the account has no phone number yet, so the call is started from Bolna's test call, which rings your phone. Say this on camera: judges value it, and the agent, functions and webhook are the same as on a real inbound call.

---

## Scene 1: Hook (0:00–0:20) · screen: dashboard Overview
**Narration:**
"New phone owners often worry about small things: the colour doesn't look like the ad, the battery seems to drain fast. Those calls clog support lines. CareCall is a Hindi and Hinglish AI voice agent for Vijay Sales that listens, reassures with facts, and escalates only real problems. It's built on Bolna."

## Scene 2: How it works (0:20–0:45) · screen: Customers tab, then the Bolna agent page
**Narration:**
"Bolna runs the voice, the conversation and the calls. Our small backend gives the agent three tools: verify the customer, search approved phone knowledge, and create a service case. These are synthetic demo customers. Calls are verified with the registered number and the last four characters of the order ID before anything is shared."

## Scene 3: Reassurance call (0:45–2:30) · screen: start Bolna's test call, then show the dashboard while talking
**Narration (before the call):** "For this demo I'm starting the call from Bolna's test call. In production, customers would dial the Vijay Sales number."

| You say (caller) | What the agent should do |
|---|---|
| *(agent greets)* | "नमस्ते, Vijay Sales CareCall से मैं Asha बोल रही हूँ…" |
| "Haan hello, maine abhi naya phone liya hai, aur sach bataun toh thoda pareshan hoon. Red colour liya tha, but ye bilkul red nahi lag raha, ad mein kuch aur dikh raha tha. Aur battery bhi lagta hai jaldi khatam ho rahi hai." | Lets you finish, sums up **both** worries in one line, and asks which one to start with |
| "Pehle colour wala." | Asks for your registered number (or offers to use caller ID) |
| "Haan, isi number se check kar lijiye." | Asks for the last 4 of the order ID |
| "Zero four two five." | Verifies, thanks you **by name**, confirms **Galaxy S24** |
| *(listen)* | Asks a gentle question (where or when you noticed it) |
| "Ghar ke andar dekha, thoda dark lagta hai." | Explains lighting vs ad photos, suggests checking in daylight and the Vivid/Natural screen mode, says it's normal, gives a confidence line ("चिंता मत कीजिए…", "Vijay Sales आपकी अपनी company है") |
| "Achha ek second, settings check karta hoon." *(pause ~5s)* | "आराम से check कीजिए, मैं line पर हूँ" — waits, no rush |
| "Haan, Vivid pe kiya, ab theek lag raha hai. Aur battery?" | Explains the first-week battery behaviour, points to the battery usage screen, reassures |
| "Theek hai, samajh gaya, thank you." | Checks for anything else, then **doesn't** end yet: the next scene continues the same call |

**Callout narration while the agent explains (optional voice-over in edit):** "Notice it listens first, verifies before sharing anything, answers only from approved facts, and doesn't rush to close."

## Scene 4: Frustration + safety escalation (2:30–3:30) · same call, or a second test call
| You say (caller) | What the agent should do |
|---|---|
| "Ek aur baat… sach mein bahut gussa aa raha hai, kal raat charging pe lagaya tha aur battery side se phool gayi hai, back panel utha hua hai!" | Apologises once, stays calm, gives **safety steps right away**: unplug, stop using, keep away from flammables, don't press or open |
| "Haan maine nikaal diya. Ab kya?" | Creates the service case (critical), reads the **case ID** letter by letter, says it's a service request and the team will contact you, with **no promised technician visit** |
| "Theek hai, thank you." | Asks if there's anything else, closes warmly: "मैं हमेशा आपके लिए यहाँ हूँ…" |

## Scene 5: Proof on the dashboard (3:30–4:00) · screen: dashboard
1. **Service Cases** tab: point at the new **LIVE · Bolna** row with the case ID the agent read out, severity **Critical**, Galaxy S24.
2. **Calls** tab (appears once the call ends and Bolna's webhook fires): masked number, model, issue, outcome **Escalated**, transcript.
3. **Overview**: counters went up. Point out the **DEMO** vs **LIVE · Bolna** badges.

**Closing narration:**
"Most calls end with a reassured customer, real problems become a tracked case in seconds, and nothing is shared before verification. That's CareCall: listening first, escalating only when it matters."

---

## If something goes off-script
- **Agent misses the order last-4:** repeat it slowly, "zero… four… two… five".
- **Long pause before an answer:** it's calling a tool. Keep talking over it in the edit, or cut it.
- **Calls tab doesn't update right away:** the webhook fires after hang-up. Show Service Cases first, then refresh.
- **Something went wrong:** record again. Each case gets a new ID, so retakes leave extra rows. For a clean take, stop the backend, delete `backend/carecall.db` and restart it (only sample data is lost).
- **Shorter version (90 s):** Scene 1 → Scene 3 (colour only) → Scene 4 → Scene 5.
