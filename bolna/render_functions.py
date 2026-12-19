"""Print Bolna custom-function JSON (paste each into Agent > Functions > Add custom function).
Usage: python bolna/render_functions.py   (reads PUBLIC_URL and TOOL_TOKEN from .env)"""
import json, os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")
URL = os.getenv("PUBLIC_URL", "https://YOUR-TUNNEL.example").rstrip("/")
TOK = os.getenv("TOOL_TOKEN", "")

def fn(name, desc, props, req, wait_msg):
    param = {k: f"%({k})s" for k in props}
    return {"name": name, "description": desc, "pre_call_message": wait_msg,
            "parameters": {"type": "object", "properties": props, "required": req},
            "key": "custom_task",
            "value": {"method": "POST", "param": param, "url": f"{URL}/tools/{name}", "api_token": f"Bearer {TOK}"}}

s = lambda d: {"type": "string", "description": d}
FUNCS = [
    fn("get_customer_context", "Verify the caller and fetch their Vijay Sales mobile purchase (model, OS, warranty). Call before sharing any purchase detail.",
       {"phone": s("Caller's registered 10-digit mobile number"), "order_ref_last4": s("Last 4 characters of the order reference")},
       ["phone", "order_ref_last4"], "Ek second, main aapki details check kar rahi hoon."),
    fn("search_mobile_knowledge", "Search approved Vijay Sales mobile knowledge for the exact phone model. Use for setup, battery, charging, connectivity, performance questions.",
       {"model": s("Exact phone model, e.g. Samsung Galaxy S24"), "query": s("Customer question in English keywords")},
       ["query"], "Ek pal, main jaankari dekh rahi hoon."),
    fn("create_service_case", "Create a service request for an unresolved or safety issue. Only confirm to caller if success=true with a case_id.",
       {"phone": s("Verified registered mobile number"), "order_ref_last4": s("Last 4 characters of order reference"),
        "issue_category": s("charging|battery|swollen_battery|smoke_or_burning|severe_overheating|connectivity|performance|display|other"),
        "problem": s("One-line description of the customer's problem"), "severity": s("low|medium|high|critical")},
       ["phone", "order_ref_last4", "issue_category", "problem", "severity"], "Main aapki service request register kar rahi hoon, kripya line par bane rahiye."),
]

if __name__ == "__main__":
    for f in FUNCS:
        print(f"\n===== {f['name']} =====\n{json.dumps(f, indent=2, ensure_ascii=False)}")
