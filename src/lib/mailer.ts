import nodemailer from 'nodemailer';

export interface EmailSendResult {
  configured: boolean;
  sent: boolean;
  error?: string;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export async function sendPerdanaEmail(params: {
  to: string | string[];
  subject: string;
  html: string;
}): Promise<EmailSendResult> {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, '').trim();
  const resendApiKey = process.env.RESEND_API_KEY?.trim();

  const recipients = (Array.isArray(params.to) ? params.to : [params.to])
    .map((e) => String(e || '').trim())
    .filter((e) => e.includes('@'));

  if (recipients.length === 0) {
    return {
      configured: Boolean((smtpUser && smtpPass) || resendApiKey),
      sent: false,
      error: 'Tidak ada alamat email tujuan.',
    };
  }

  if (smtpUser && smtpPass) {
    try {
      const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
      const port = Number(process.env.SMTP_PORT || '465');
      const secure = port === 465;
      const fromEmail =
        process.env.OTP_FROM_EMAIL?.trim() || `PERDANA KPU Sukabumi <${smtpUser}>`;

      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user: smtpUser, pass: smtpPass },
      });

      await transporter.sendMail({
        from: fromEmail,
        to: recipients.join(', '),
        subject: params.subject,
        html: params.html,
      });

      return { configured: true, sent: true };
    } catch (err) {
      return {
        configured: true,
        sent: false,
        error: err instanceof Error ? err.message : 'Gagal mengirim email via SMTP.',
      };
    }
  }

  if (resendApiKey) {
    try {
      const fromEmail =
        process.env.OTP_FROM_EMAIL?.trim() || 'PERDANA KPU Sukabumi <onboarding@resend.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: recipients,
          subject: params.subject,
          html: params.html,
        }),
      });
      if (res.ok) return { configured: true, sent: true };
      const errText = await res.text();
      return { configured: true, sent: false, error: errText };
    } catch (err) {
      return {
        configured: true,
        sent: false,
        error: err instanceof Error ? err.message : 'Gagal mengirim email via Resend.',
      };
    }
  }

  // 3. Fallback otomatis: gunakan SMTP aktif yang sudah terpasang di SIMKAS (aman via integration key)
  const simkasUrl = process.env.SIMKAS_API_URL?.trim();
  const simkasKey = process.env.SIMKAS_INTEGRATION_KEY?.trim();
  if (simkasUrl && simkasKey) {
    try {
      const target = `${simkasUrl.replace(/\/$/, '')}/api/integration/email`;
      const res = await fetch(target, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-integration-key': simkasKey,
        },
        body: JSON.stringify({
          to: recipients,
          subject: params.subject,
          html: params.html,
          fromName: 'PERDANA KPU Sukabumi',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.sent) {
        return { configured: true, sent: true };
      }
      return {
        configured: Boolean(json.configured),
        sent: false,
        error: json.message || 'Gagal mengirim email melalui relay SMTP SIMKAS.',
      };
    } catch (err) {
      return {
        configured: true,
        sent: false,
        error: err instanceof Error ? err.message : 'Gagal menghubungi relay SMTP SIMKAS.',
      };
    }
  }

  return { configured: false, sent: false };
}

export async function sendPerdanaNotificationEmail(params: {
  to: string[];
  badge: string;
  badgeColor?: string;
  title: string;
  subject: string;
  rows: [string, string][];
  actionUrl?: string;
  actionLabel?: string;
  footerNote?: string;
}): Promise<EmailSendResult> {
  // Hindari alamat dummy bawaan (@kpu.go.id palsu) bila tidak aktif — tetap kirim ke email riil
  const validRecipients = Array.from(
    new Set(
      params.to
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e.includes('@') && e.includes('.') && !e.endsWith('@kpu.go.id'))
    )
  );

  if (validRecipients.length === 0) {
    return { configured: false, sent: false };
  }

  const badgeColor = params.badgeColor || '#811317';
  const rowsHtml = params.rows
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:12px;width:36%;vertical-align:top">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:12px;font-weight:600;vertical-align:top">${escapeHtml(val)}</td>
        </tr>
      `
    )
    .join('');

  const actionHtml =
    params.actionUrl && params.actionLabel
      ? `<div style="margin-top:16px"><a href="${params.actionUrl}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#811317;color:#ffffff;font-size:12px;font-weight:700;text-decoration:none">${params.actionLabel}</a></div>`
      : '';

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#0f172a;background:#ffffff">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:#811317;text-transform:uppercase;border-bottom:2px solid #811317;padding-bottom:10px;margin-bottom:14px">
        PERDANA — KPU Kabupaten Sukabumi
      </div>
      <div style="display:inline-block;padding:3px 10px;border-radius:999px;background:${badgeColor};color:#ffffff;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase">
        ${escapeHtml(params.badge)}
      </div>
      <h2 style="margin:10px 0 14px;font-size:17px;color:#0f172a">${escapeHtml(params.title)}</h2>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">
        <tbody>${rowsHtml}</tbody>
      </table>
      ${actionHtml}
      ${
        params.footerNote
          ? `<p style="margin-top:14px;font-size:12px;color:#475569;line-height:1.5">${params.footerNote}</p>`
          : ''
      }
      <div style="margin-top:16px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b">
        Notifikasi otomatis dari PERDANA KPU Kabupaten Sukabumi • <a href="https://perdana-web.vercel.app/" style="color:#811317">Buka Aplikasi PERDANA</a>
      </div>
    </div>
  `;

  return sendPerdanaEmail({ to: validRecipients, subject: params.subject, html });
}
