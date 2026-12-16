import nodemailer from 'nodemailer';

export interface EmailSendResult {
  configured: boolean;
  sent: boolean;
  error?: string;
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

  return { configured: false, sent: false };
}
