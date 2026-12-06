import { Resend } from 'resend';

const resendApiKey = process.env.RESEND_API_KEY;
const personalEmail = process.env.PERSONAL_EMAIL;

const ALLOWED_ORIGINS = new Set([
  'https://mithunkumar-qa.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

// 1 notification per IP per 30 minutes per warm serverless instance
const DEDUP_WINDOW_MS = 30 * 60 * 1000;
const recentVisitors = new Map();

const BOT_UA_REGEX =
  /bot|crawl|spider|slurp|lighthouse|headless|facebookexternalhit|linkedinbot|whatsapp|twitterbot|discordbot|slackbot|telegrambot|applebot|bingpreview|google-inspectiontool|pagespeed|curl|wget|python-requests|axios|postman/i;

function isDuplicateVisit(ip) {
  const now = Date.now();
  const lastSeen = recentVisitors.get(ip);
  if (lastSeen && now - lastSeen < DEDUP_WINDOW_MS) {
    return true;
  }
  recentVisitors.set(ip, now);

  if (recentVisitors.size > 500) {
    for (const [key, ts] of recentVisitors.entries()) {
      if (now - ts >= DEDUP_WINDOW_MS) {
        recentVisitors.delete(key);
      }
    }
  }
  return false;
}

function parseUserAgent(ua = '') {
  const isTablet = /iPad|Tablet|PlayBook|Silk/i.test(ua);
  const isMobile = !isTablet && /Mobile|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const device = isTablet ? 'Tablet' : isMobile ? 'Mobile' : 'Desktop';

  let os = 'Unknown OS';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Unknown Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return { device, os, browser };
}

function decodeHeader(val) {
  if (!val || typeof val !== 'string') return '';
  try {
    return decodeURIComponent(val).trim();
  } catch {
    return val.trim();
  }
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

  const userAgent = req.headers['user-agent'] || '';
  if (!userAgent || BOT_UA_REGEX.test(userAgent)) {
    return res.status(200).json({ skipped: 'bot' });
  }

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null) ||
    req.socket?.remoteAddress ||
    'unknown';

  if (isDuplicateVisit(clientIp)) {
    return res.status(200).json({ skipped: 'recent' });
  }

  if (!resendApiKey || !personalEmail) {
    return res.status(200).json({ skipped: 'unconfigured' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const pageUrl = typeof body.url === 'string' ? body.url.slice(0, 300) : 'https://mithunkumar-qa.vercel.app/';
  const referrer = typeof body.referrer === 'string' && body.referrer.trim()
    ? body.referrer.trim().slice(0, 300)
    : 'Direct / Bookmark';
  const screen = typeof body.screen === 'string' ? body.screen.slice(0, 40) : 'Unknown';

  // Extract Vercel geolocation headers
  const country = decodeHeader(req.headers['x-vercel-ip-country']) || 'Unknown';
  const region = decodeHeader(req.headers['x-vercel-ip-country-region']);
  const city = decodeHeader(req.headers['x-vercel-ip-city']);
  const timezone = decodeHeader(req.headers['x-vercel-ip-timezone']) || 'UTC';
  const locationText = [city, region, country].filter(Boolean).join(', ');

  const { device, os, browser } = parseUserAgent(userAgent);
  const visitedAtIst = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  try {
    const resend = new Resend(resendApiKey);
    const { subject, html } = buildVisitEmail({
      locationText,
      referrer,
      device,
      os,
      browser,
      screen,
      pageUrl,
      visitedAtIst,
      timezone,
    });

    const emailResult = await resend.emails.send({
      from: 'Portfolio Visitor <onboarding@resend.dev>',
      to: personalEmail,
      subject,
      html,
    });

    if (emailResult.error) {
      console.error('Resend Visitor Email Error:', emailResult.error);
      return res.status(500).json({ error: 'Failed to send visitor notification.' });
    }

    return res.status(200).json({ notified: true });
  } catch (error) {
    console.error('Visitor Notify Error:', error);
    return res.status(500).json({ error: 'Failed to record visit.' });
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function buildVisitEmail({
  locationText,
  referrer,
  device,
  os,
  browser,
  screen,
  pageUrl,
  visitedAtIst,
  timezone,
}) {
  const safeLocation = escapeHtml(locationText || 'Unknown Location');
  const safeReferrer = escapeHtml(referrer || 'Direct / Bookmark');
  const safeDevice = escapeHtml(`${device} · ${os} · ${browser}`);
  const safeScreen = escapeHtml(screen || 'Unknown');
  const safePageUrl = escapeHtml(pageUrl || 'https://mithunkumar-qa.vercel.app/');
  const safeTime = escapeHtml(`${visitedAtIst} (${timezone})`);

  const subject = `👀 Portfolio Visit from ${locationText || 'Unknown'} (${device} · ${browser})`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Portfolio Visitor Alert</title>
</head>
<body style="margin:0;padding:0;background-color:#070b14;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f8fafc;-webkit-font-smoothing:antialiased;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color:#070b14;padding:36px 16px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width:580px;background-color:#111827;border:1px solid #1e293b;border-radius:14px;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,0.45);">
          <tr>
            <td height="5" style="background:linear-gradient(90deg,#06b6d4 0%,#10b981 100%);"></td>
          </tr>
          <tr>
            <td style="padding:26px 32px;border-bottom:1px solid #1e293b;">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="font-size:18px;font-weight:700;color:#f8fafc;letter-spacing:-0.02em;">
                    Mithun QA Portfolio
                  </td>
                  <td align="right">
                    <span style="display:inline-block;font-size:11px;font-weight:600;color:#34d399;background-color:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);padding:4px 10px;border-radius:9999px;letter-spacing:0.04em;text-transform:uppercase;">
                      Visitor Alert
                    </span>
                  </td>
                </tr>
              </table>
              <p style="margin:8px 0 0 0;font-size:13px;color:#94a3b8;">
                Someone just viewed your live portfolio website.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px 12px 32px;">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td width="48%" style="background-color:#0b1120;border:1px solid #1e293b;border-radius:10px;padding:14px 16px;vertical-align:top;">
                    <div style="font-size:11px;font-weight:600;color:#38bdf8;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">Location</div>
                    <div style="font-size:14px;font-weight:700;color:#f8fafc;line-height:1.35;">${safeLocation}</div>
                  </td>
                  <td width="4%"></td>
                  <td width="48%" style="background-color:#0b1120;border:1px solid #1e293b;border-radius:10px;padding:14px 16px;vertical-align:top;">
                    <div style="font-size:11px;font-weight:600;color:#34d399;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">Source / Referrer</div>
                    <div style="font-size:14px;font-weight:700;color:#f8fafc;line-height:1.35;word-break:break-word;">${safeReferrer}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 32px 26px 32px;">
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color:#0b1120;border:1px solid #1e293b;border-radius:10px;padding:16px 20px;">
                <tr>
                  <td style="padding:7px 14px 7px 0;width:140px;font-size:12px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;white-space:nowrap;">Device &amp; Browser</td>
                  <td style="padding:7px 0;font-size:13px;color:#e2e8f0;font-weight:500;">${safeDevice}</td>
                </tr>
                <tr>
                  <td style="padding:7px 14px 7px 0;font-size:12px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;white-space:nowrap;">Screen Size</td>
                  <td style="padding:7px 0;font-size:13px;color:#e2e8f0;">${safeScreen}</td>
                </tr>
                <tr>
                  <td style="padding:7px 14px 7px 0;font-size:12px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;white-space:nowrap;">Visited Page</td>
                  <td style="padding:7px 0;font-size:13px;color:#38bdf8;word-break:break-all;">${safePageUrl}</td>
                </tr>
                <tr>
                  <td style="padding:7px 14px 7px 0;font-size:12px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;white-space:nowrap;">Time (IST)</td>
                  <td style="padding:7px 0;font-size:13px;color:#cbd5e1;">${safeTime}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 28px 32px;text-align:center;">
              <a href="https://vercel.com/mithunkumarn12/mithun-portfolio/analytics" style="display:inline-block;background:linear-gradient(90deg,#06b6d4 0%,#10b981 100%);color:#06121a;text-decoration:none;padding:11px 24px;font-size:13px;font-weight:700;border-radius:8px;">
                Open Vercel Analytics
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background-color:#0b1120;border-top:1px solid #1e293b;text-align:center;font-size:11px;color:#64748b;">
              Automated visitor alert · To mute alerts on your own device, visit with <strong>?notrack=1</strong>.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}
