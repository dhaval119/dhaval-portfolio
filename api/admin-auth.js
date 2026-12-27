import crypto from "crypto";

function signToken(email, secret) {
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12h session
  const payload = Buffer.from(JSON.stringify({ email, exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPass = process.env.ADMIN_PASSWORD || "";
  const secret = process.env.ADMIN_SESSION_SECRET || "fallback-change-me";

  if (req.method === "GET") {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const decoded = verifyToken(token, secret);
    if (!decoded) return res.status(401).json({ ok: false });
    return res.status(200).json({ ok: true, email: decoded.email });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!adminEmail || !adminPass) {
    return res.status(500).json({ error: "ADMIN_EMAIL / ADMIN_PASSWORD not configured." });
  }

  const { email = "", password = "" } = req.body || {};
  const emailOk = email.trim().toLowerCase() === adminEmail;
  const pA = Buffer.from(String(password));
  const pB = Buffer.from(String(adminPass));
  const passOk = pA.length === pB.length && crypto.timingSafeEqual(pA, pB);

  if (!emailOk || !passOk) {
    return res.status(401).json({ ok: false, error: "Invalid email or password." });
  }

  const token = signToken(adminEmail, secret);
  return res.status(200).json({ ok: true, token, email: adminEmail });
}
