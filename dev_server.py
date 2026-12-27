"""Local dev server for Dhaval Portfolio: serves static files + /api/send-email & /api/admin-auth using .env.local"""
import http.server
import json
import os
import hmac
import hashlib
import base64
import time
import urllib.request
import urllib.error

ROOT = os.path.dirname(os.path.abspath(__file__))

def load_env():
    env = {}
    p = os.path.join(ROOT, ".env.local")
    if os.path.exists(p):
        with open(p, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip()
    return env

ENV = load_env()

def sign_token(email, secret):
    exp = int((time.time() + 60 * 60 * 12) * 1000)
    payload = base64.urlsafe_b64encode(json.dumps({"email": email, "exp": exp}).encode()).decode().rstrip("=")
    sig = base64.urlsafe_b64encode(hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest()).decode().rstrip("=")
    return f"{payload}.{sig}"

def verify_token(token, secret):
    if not token or "." not in token:
        return None
    payload, sig = token.split(".", 1)
    expected = base64.urlsafe_b64encode(hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest()).decode().rstrip("=")
    if not hmac.compare_digest(sig, expected):
        return None
    pad = "=" * (-len(payload) % 4)
    data = json.loads(base64.urlsafe_b64decode(payload + pad).decode())
    if data.get("exp", 0) < time.time() * 1000:
        return None
    return data

def brevo_send(api_key, payload):
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": api_key,
            "content-type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"Brevo HTTP {e.code}: {body}")

class DevHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_json(self, code, obj):
        raw = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/api/admin-auth":
            auth = self.headers.get("Authorization", "")
            tok = auth.replace("Bearer ", "").strip()
            dec = verify_token(tok, ENV.get("ADMIN_SESSION_SECRET", "fallback"))
            if not dec:
                return self.send_json(401, {"ok": False})
            return self.send_json(200, {"ok": True, "email": dec["email"]})
        return super().do_GET()

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")

        if self.path == "/api/admin-auth":
            em = body.get("email", "").strip().lower()
            pw = body.get("password", "")
            if em == ENV.get("ADMIN_EMAIL", "").lower() and hmac.compare_digest(pw, ENV.get("ADMIN_PASSWORD", "")):
                tok = sign_token(em, ENV.get("ADMIN_SESSION_SECRET", "fallback"))
                return self.send_json(200, {"ok": True, "token": tok, "email": em})
            return self.send_json(401, {"ok": False, "error": "Invalid email or password."})

        if self.path == "/api/send-email":
            api_key = ENV.get("BREVO_API_KEY", "")
            sender_email = ENV.get("BREVO_SENDER_EMAIL", "sonidhaval2468@gmail.com")
            sender_name = ENV.get("BREVO_SENDER_NAME", "Dhaval Soni")
            name = body.get("name", "").strip()
            email = body.get("email", "").strip()
            service = body.get("service", "General Enquiry")
            scope = body.get("scope", "Not specified")
            timeline = body.get("timeline", "Flexible")
            notes = body.get("notes", "").strip()
            org = body.get("org", "")
            location = body.get("location", "Unknown")
            device = body.get("device", "Unknown")

            if not name or not email or not notes:
                return self.send_json(400, {"ok": False, "error": "Missing required fields."})
            try:
                v_res = brevo_send(api_key, {
                    "sender": {"name": sender_name, "email": sender_email},
                    "to": [{"email": email, "name": name}],
                    "subject": "We received your message — Dhaval Soni",
                    "htmlContent": f"<div style='font-family:Arial,sans-serif;max-width:560px;padding:24px;background:#0a0a0a;color:#fff;border-radius:14px;'><h2 style='color:#D4FF38;'>Hi {name},</h2><p>Your message has arrived in my system for <strong>{service}</strong>. I will respond shortly!</p><p style='color:#aaa;font-size:13px;'>— Dhaval Soni</p></div>",
                })
                o_res = brevo_send(api_key, {
                    "sender": {"name": "Portfolio Contact", "email": sender_email},
                    "to": [{"email": sender_email, "name": sender_name}],
                    "replyTo": {"email": email, "name": name},
                    "subject": f"New Enquiry: {service} — {name}",
                    "htmlContent": f"<h3>New Enquiry from {name} ({email})</h3><p><b>Company:</b> {org}<br><b>Service:</b> {service}<br><b>Scope:</b> {scope}<br><b>Timeline:</b> {timeline}<br><b>Location/Device:</b> {location} / {device}</p><p>{notes}</p>",
                })
                return self.send_json(200, {
                    "ok": True,
                    "visitorMessageId": v_res.get("messageId"),
                    "ownerMessageId": o_res.get("messageId"),
                })
            except Exception as exc:
                return self.send_json(500, {"ok": False, "error": str(exc)})

        return self.send_json(404, {"error": "Not found"})

if __name__ == "__main__":
    print("Serving Dhaval Portfolio + /api/* on http://127.0.0.1:8095")
    http.server.ThreadingHTTPServer(("127.0.0.1", 8095), DevHandler).serve_forever()
