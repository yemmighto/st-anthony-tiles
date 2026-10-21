/**
 * Password reset email template.
 * Plain HTML, no external assets, works in every email client.
 */

export function passwordResetEmail(params: {
  name: string;
  businessName: string;
  primaryColor?: string;
  resetUrl: string;
  expiresInMinutes?: number;
}): { subject: string; html: string; text: string } {
  const {
    name,
    businessName,
    primaryColor = "#0F3D5C",
    resetUrl,
    expiresInMinutes = 60,
  } = params;

  const subject = `Reset your ${businessName} ERP password`;

  const text = [
    "Hello " + name + ",",
    "",
    "Someone (hopefully you) requested a password reset for your ${businessName} ERP account.",
    "",
    "To reset your password, click this link:",
    "",
    resetUrl,
    "",
    "This link expires in " + expiresInMinutes + " minutes. If you did not request a password reset, you can safely ignore this email.",
    "",
    `— ${businessName}`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Reset your password</title>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#101828;line-height:1.5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F7F8FA;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background:#FFFFFF;border-radius:16px;border:1px solid #E4E7EC;">
          <tr>
            <td style="padding:32px 32px 8px 32px;">
              <div style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${primaryColor};">${businessName}</div>
              <h1 style="margin:12px 0 0 0;font-size:22px;font-weight:700;color:#101828;">Reset your password</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 0 32px;color:#475467;font-size:14px;">
              Hello <strong style="color:#101828;">${name}</strong>,
            </td>
          </tr>
          <tr>
            <td style="padding:12px 32px 0 32px;color:#475467;font-size:14px;">
              We received a request to reset the password for your ERP account. Click the button below to choose a new password.
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:28px 32px 8px 32px;">
              <a href="${resetUrl}" style="display:inline-block;background:${primaryColor};color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:600;font-size:14px;">Reset password</a>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 0 32px;color:#667085;font-size:12px;">
              Or copy and paste this link into your browser:
            </td>
          </tr>
          <tr>
            <td style="padding:6px 32px 0 32px;">
              <div style="word-break:break-all;font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#0F3D5C;background:#F7F8FA;padding:10px 12px;border-radius:8px;border:1px solid #E4E7EC;">${resetUrl}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px 0 32px;">
              <hr style="border:none;border-top:1px solid #E4E7EC;margin:0;">
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 32px 32px;color:#667085;font-size:12px;">
              This link expires in <strong style="color:#101828;">${expiresInMinutes} minutes</strong>.
              If you did not request a password reset, you can ignore this email — your password has not been changed.
            </td>
          </tr>
        </table>
        <div style="max-width:520px;margin-top:16px;color:#98A2B3;font-size:11px;text-align:center;">
          This email was sent automatically by ${businessName} ERP.
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}
