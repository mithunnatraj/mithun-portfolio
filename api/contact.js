import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const resendApiKey = process.env.RESEND_API_KEY;
const personalEmail = process.env.PERSONAL_EMAIL;

const ALLOWED_ORIGINS = new Set([
  'https://mithunkumar-qa.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

// Lightweight per-instance sliding-window rate limiter (max 5 submissions per 10 mins per IP)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const rateLimitStore = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const timestamps = rateLimitStore.get(ip) || [];
  const recent = timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);

  if (recent.length >= RATE_MAX_REQUESTS) {
    rateLimitStore.set(ip, recent);
    return true;
  }

  recent.push(now);
  rateLimitStore.set(ip, recent);

  // Prevent unbounded growth on long-lived warm instances
  if (rateLimitStore.size > 500) {
    for (const [key, times] of rateLimitStore.entries()) {
      if (times.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        rateLimitStore.delete(key);
      }
    }
  }
  return false;
}

const EMAIL_REGEX = /^[^\s@<>()[\]\\.,;:\s@"]+(\.[^\s@<>()[\]\\.,;:\s@"]+)*@[^\s@<>()[\]\\.,;:\s@"]+\.[^\s@<>()[\]\\.,;:\s@"]{2,}$/;

function sanitizeHeaderValue(str) {
  return str.replace(/[\r\n]+/g, ' ').trim();
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return res.status(403).end();
    }
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return res.status(403).json({ error: 'Forbidden origin.' });
  }

  // Rate limiting by client IP
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null) ||
    req.socket?.remoteAddress ||
    'unknown';

  if (isRateLimited(clientIp)) {
    return res.status(429).json({
      error: 'Too many requests. Please wait a few minutes before sending another message.',
    });
  }

  // Validate server configuration
  if (!supabaseUrl || !supabaseServiceKey || !resendApiKey || !personalEmail) {
    console.error('Missing required server environment variables.');
    return res.status(500).json({ error: 'Contact service is temporarily unavailable.' });
  }

  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Invalid request payload.' });
  }

  // Silent honeypot trap for automated bots
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return res.status(200).json({ success: true, message: 'Message recorded and email sent!' });
  }

  const rawName = typeof body.name === 'string' ? sanitizeHeaderValue(body.name) : '';
  const rawEmail = typeof body.email === 'string' ? sanitizeHeaderValue(body.email) : '';
  const rawSubject = typeof body.subject === 'string' ? sanitizeHeaderValue(body.subject) : '';
  const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

  if (!rawName || !rawEmail || !rawMessage) {
    return res.status(400).json({ error: 'Name, email, and message are required fields.' });
  }

  if (rawName.length > 100 || rawEmail.length > 254 || rawSubject.length > 150 || rawMessage.length > 3000) {
    return res.status(400).json({ error: 'One or more fields exceed the allowed length.' });
  }

  if (!EMAIL_REGEX.test(rawEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  try {
    // 1. Save submission to Supabase DB (using service_role)
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { error: dbError } = await supabase
      .from('contact_messages')
      .insert([
        {
          name: rawName,
          email: rawEmail,
          subject: rawSubject || 'No Subject',
          message: rawMessage,
        },
      ]);

    if (dbError) {
      console.error('Supabase Database Error:', dbError);
      return res.status(500).json({ error: 'Failed to submit message. Please try again later.' });
    }

    // 2. Prepare HTML Email notification
    const emailSubject = rawSubject
      ? `Portfolio Message: ${rawSubject}`
      : `New Message from Portfolio: ${rawName}`;
    const mailtoHref = `mailto:${encodeURIComponent(rawEmail)}?subject=${encodeURIComponent(
      `Re: ${rawSubject || 'Portfolio Connection'}`
    )}`;

    const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Portfolio Message</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0b0f19; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #f8fafc; -webkit-font-smoothing: antialiased;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #0b0f19; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #151a26; border: 1px solid #1f2937; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);">
          <tr>
            <td height="6" style="background: linear-gradient(90deg, #3b82f6 0%, #8b5cf6 100%);"></td>
          </tr>
          <tr>
            <td style="padding: 30px 40px; border-bottom: 1px solid #1f2937; text-align: left;">
              <h1 style="margin: 0; font-size: 20px; font-weight: 700; color: #f8fafc; letter-spacing: -0.025em; display: inline-block;">
                Mithun Portfolio
              </h1>
              <span style="float: right; font-size: 12px; color: #94a3b8; background-color: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.2); padding: 4px 8px; border-radius: 9999px; margin-top: 4px; font-weight: 500;">
                New Message
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding: 40px 40px 30px 40px;">
              <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: #e2e8f0;">
                You received a new message from your portfolio website:
              </p>
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 30px; background-color: rgba(11, 15, 25, 0.5); border: 1px solid #1f2937; border-radius: 8px; padding: 20px;">
                <tr>
                  <td style="padding-bottom: 10px; width: 80px; font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em;">From:</td>
                  <td style="padding-bottom: 10px; font-size: 14px; color: #f8fafc; font-weight: 500;">${escapeHtml(rawName)}</td>
                </tr>
                <tr>
                  <td style="padding-bottom: 10px; font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em;">Email:</td>
                  <td style="padding-bottom: 10px; font-size: 14px; color: #3b82f6;"><a href="mailto:${escapeHtml(encodeURIComponent(rawEmail))}" style="color: #3b82f6; text-decoration: none;">${escapeHtml(rawEmail)}</a></td>
                </tr>
                <tr>
                  <td style="font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em;">Subject:</td>
                  <td style="font-size: 14px; color: #f8fafc; font-weight: 500;">${escapeHtml(rawSubject || 'No Subject')}</td>
                </tr>
              </table>
              <h3 style="margin: 0 0 12px 0; font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em;">Message:</h3>
              <div style="background-color: rgba(11, 15, 25, 0.5); border: 1px solid #1f2937; border-radius: 8px; padding: 20px; font-size: 14px; line-height: 1.6; color: #e2e8f0; white-space: pre-wrap; font-style: italic;">
                "${escapeHtml(rawMessage)}"
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding: 0 40px 40px 40px; text-align: center;">
              <a href="${escapeHtml(mailtoHref)}" style="display: inline-block; background: linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%); color: #ffffff; text-decoration: none; padding: 12px 28px; font-size: 14px; font-weight: 600; border-radius: 6px; box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);">
                Reply Directly via Email
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 40px; background-color: #0b0f19; border-top: 1px solid #1f2937; text-align: center; font-size: 12px; color: #94a3b8;">
              This notification was automatically sent from your Portfolio website.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    // 3. Send notification email using Resend
    const resend = new Resend(resendApiKey);
    const emailResult = await resend.emails.send({
      from: 'Portfolio Contact <onboarding@resend.dev>',
      to: personalEmail,
      subject: emailSubject,
      replyTo: rawEmail,
      html: htmlContent,
    });

    if (emailResult.error) {
      console.error('Resend API Error:', emailResult.error);
      return res.status(500).json({ error: 'Failed to submit message. Please try again later.' });
    }

    return res.status(200).json({ success: true, message: 'Message recorded and email sent!' });
  } catch (error) {
    console.error('Serverless Contact Endpoint Error:', error);
    return res.status(500).json({ error: 'Failed to submit message. Please try again later.' });
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
