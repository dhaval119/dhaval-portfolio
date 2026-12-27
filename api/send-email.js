// Vercel Serverless Function: Sends Brevo auto-reply to visitor + alert to Dhaval
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || "sonidhaval2468@gmail.com";
  const senderName = process.env.BREVO_SENDER_NAME || "Dhaval Soni";

  if (!apiKey) {
    return res.status(500).json({ error: "BREVO_API_KEY is not configured in environment variables." });
  }

  try {
    const {
      name = "",
      email = "",
      org = "",
      service = "General Enquiry",
      scope = "Not specified",
      timeline = "Flexible",
      notes = "",
      location = "Unknown",
      device = "Unknown",
    } = req.body || {};

    if (!name.trim() || !email.trim() || !notes.trim()) {
      return res.status(400).json({ error: "Name, email, and project notes are required." });
    }

    const escapeHtml = (str) =>
      String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const sendBrevo = async (payload) => {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "accept": "application/json",
          "api-key": apiKey,
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(data.message || `Brevo HTTP ${r.status}`);
      }
      return data;
    };

    // 1) Auto-reply confirmation to the visitor
    const visitorHtml = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:580px;margin:0 auto;padding:32px 24px;background:#0A0A0A;color:#FFFFFF;border-radius:18px;">
        <div style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D4FF38;color:#0C1400;font-size:12px;font-weight:700;margin-bottom:18px;">
          Message Received
        </div>
        <h2 style="margin:0 0 12px;font-size:24px;letter-spacing:-0.03em;">Hi ${escapeHtml(name)},</h2>
        <p style="margin:0 0 16px;color:#CFCFC8;line-height:1.6;">
          Thank you for reaching out! Your message has arrived in my system for
          <strong style="color:#FFFFFF;">${escapeHtml(service)}</strong>, and I will review your brief and respond shortly.
        </p>
        <div style="background:#161616;border:1px solid #2A2A2A;border-radius:12px;padding:16px;margin-bottom:20px;font-size:13px;color:#B5B5AE;">
          <div><strong>Service:</strong> ${escapeHtml(service)}</div>
          <div><strong>Scope:</strong> ${escapeHtml(scope)}</div>
          <div><strong>Timeline:</strong> ${escapeHtml(timeline)}</div>
          <div style="margin-top:8px;"><strong>Your Notes:</strong><br/>${escapeHtml(notes).replace(/\n/g, "<br/>")}</div>
        </div>
        <p style="margin:0;font-size:13px;color:#8C8C86;">
          Best regards,<br/>
          <strong style="color:#D4FF38;">Dhaval Soni</strong> &middot; UI/UX Designer &amp; Developer (Gujarat, India)
        </p>
      </div>
    `;

    const visitorSend = sendBrevo({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: email.trim(), name: name.trim() }],
      subject: "We received your message — Dhaval Soni",
      htmlContent: visitorHtml,
    });

    // 2) Notification email to Dhaval
    const ownerHtml = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:580px;margin:0 auto;padding:28px 24px;background:#F4F4F2;color:#0A0A0A;border-radius:16px;">
        <h2 style="margin:0 0 14px;">New Portfolio Enquiry from ${escapeHtml(name)}</h2>
        <p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(email)}</p>
        <p style="margin:4px 0;"><strong>Company / URL:</strong> ${escapeHtml(org || "—")}</p>
        <p style="margin:4px 0;"><strong>Service:</strong> ${escapeHtml(service)}</p>
        <p style="margin:4px 0;"><strong>Scope:</strong> ${escapeHtml(scope)}</p>
        <p style="margin:4px 0;"><strong>Timeline:</strong> ${escapeHtml(timeline)}</p>
        <p style="margin:4px 0;"><strong>Location / Device:</strong> ${escapeHtml(location)} &middot; ${escapeHtml(device)}</p>
        <hr style="border:none;border-top:1px solid #DDD;margin:16px 0;" />
        <p style="margin:0;white-space:pre-wrap;">${escapeHtml(notes)}</p>
      </div>
    `;

    const ownerSend = sendBrevo({
      sender: { name: "Portfolio Contact", email: senderEmail },
      to: [{ email: senderEmail, name: senderName }],
      replyTo: { email: email.trim(), name: name.trim() },
      subject: `New Enquiry: ${service} — ${name}`,
      htmlContent: ownerHtml,
    });

    const [visitor, owner] = await Promise.allSettled([visitorSend, ownerSend]);
    const failed = [visitor, owner].find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    const visitorRes = visitor.value;
    const ownerRes = owner.value;

    return res.status(200).json({
      ok: true,
      visitorMessageId: visitorRes.messageId || null,
      ownerMessageId: ownerRes.messageId || null,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || "Email send failed" });
  }
}
