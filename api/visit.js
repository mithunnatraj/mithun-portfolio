import { Resend } from 'resend';
import { buildVisitEmail } from './templates/visitEmail.js';
import { buildVisitEmail } from './templates/visitEmail.js';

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
    // 1. Send Email Alert via Resend using dedicated visitor template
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

    await resend.emails.send({
      from: 'Portfolio Visitor <onboarding@resend.dev>',
      to: personalEmail,
      subject,
      html,
    });

    return res.status(200).json({ notified: true });
  } catch (error) {
    console.error('Visitor Notify Error:', error);
    return res.status(500).json({ error: 'Failed to record visit.' });
  }
}
