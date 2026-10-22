import { Resend } from "resend";

/**
 * Email delivery via Resend (https://resend.com).
 *
 * Requires env vars:
 *   RESEND_API_KEY — API key from https://resend.com/api-keys
 *   RESEND_FROM    — the sender address
 *                    On free tier without a verified domain, use
 *                    "onboarding@resend.dev" (limited: only delivers
 *                    to the email used to sign up with Resend).
 *                    After verifying a domain, use e.g.
 *                    "noreply@yourdomain.com".
 */

let cachedClient: Resend | null = null;

function getClient(): Resend | null {
  if (cachedClient) return cachedClient;
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  cachedClient = new Resend(key);
  return cachedClient;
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
  const client = getClient();

  if (!client) {
    return {
      ok: false,
      error: "RESEND_API_KEY not set. Email delivery disabled.",
    };
  }

  const fromAddress = process.env.RESEND_FROM || "onboarding@resend.dev";
  const fromName = params.fromName || "ST ANTHONY BUILDERS EXIMPS COMPANY";

  try {
    const result = await client.emails.send({
      from: `${fromName} <${fromAddress}>`,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });

    if (result.error) {
      console.error("[email] resend error:", result.error);
      return { ok: false, error: result.error.message };
    }

    return { ok: true, messageId: result.data?.id ?? "" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[email] send failed:", msg);
    return { ok: false, error: msg };
  }
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}
