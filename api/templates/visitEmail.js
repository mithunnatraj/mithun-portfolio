function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Dedicated HTML email template for portfolio visitor alerts.
 * Separated from contact-message templates for clean maintainability.
 */
export function buildVisitEmail({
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
          <!-- Top Cyan-Emerald Accent Bar -->
          <tr>
            <td height="5" style="background:linear-gradient(90deg,#06b6d4 0%,#10b981 100%);"></td>
          </tr>

          <!-- Header -->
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

          <!-- Quick Highlight Cards -->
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

          <!-- Detailed Metadata Table -->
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

          <!-- Action Button -->
          <tr>
            <td style="padding:0 32px 28px 32px;text-align:center;">
              <a href="https://mithunkumar-qa.vercel.app/" style="display:inline-block;background:linear-gradient(90deg,#06b6d4 0%,#10b981 100%);color:#06121a;text-decoration:none;padding:11px 24px;font-size:13px;font-weight:700;border-radius:8px;">
                Open Live Portfolio
              </a>
            </td>
          </tr>

          <!-- Footer -->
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
