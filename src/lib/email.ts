import nodemailer from "nodemailer";

/**
 * Email delivery via Gmail SMTP.
 *
 * Requires:
 *   GMAIL_USER          — the sending Gmail address
 *   GMAIL_APP_PASSWORD  — 16-char Google App Password (no spaces)
 *
 * GMAIL_FROM is optional; defaults to GMAIL_USER.
 *
 * Get an App Password: https://myaccount.google.com/apppasswords
 * (Requires 2-Step Verification to be enabled.)
 */

let cachedTransporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    return null;
  }

  cachedTransporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  return cachedTransporter;
}

export type SendEmailParams = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Optional per-tenant display name shown as the sender. */
  fromName?: string;
};

export type SendEmailResult =
  | { ok: true; messageId: string }
  | { ok: false; error: string };

export async function sendEmail(params: SendEmailParams): Promise<SendEmailResult> {
  const transporter = getTransporter();

  if (!transporter) {
    return {
      ok: false,
      error:
        "GMAIL_USER or GMAIL_APP_PASSWORD not set. Email delivery disabled.",
    };
  }

  const from = process.env.GMAIL_FROM || process.env.GMAIL_USER!;
  const fromName = params.fromName || "ST ANTHONY BUILDERS EXIMPS COMPANY";

  try {
    const info = await transporter.sendMail({
      from: `"${fromName}" <${from}>`,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return { ok: true, messageId: info.messageId };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[email] send failed:", msg);
    return { ok: false, error: msg };
  }
}

export function emailConfigured(): boolean {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}
