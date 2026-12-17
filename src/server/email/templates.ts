import "server-only";

export type TemplateCategory = "transactional" | "promotional";

export interface DefaultEmailTemplateDef {
  key: string;
  name: string;
  category: TemplateCategory;
  subjectTemplate: string;
  htmlTemplate: string;
  textTemplate: string;
  sampleData: Record<string, string>;
}

function wrapHtml(title: string, bodyHtml: string, footerNote: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:24px;background:#050006;color:#ffd6ec;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#10061a;border:1px solid #341a46;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;border-bottom:1px solid #22102f;background:#0a030d;">
        <span style="font-family:monospace;font-size:12px;letter-spacing:0.08em;color:#ff4aaa;text-transform:uppercase;">HACKVITA 5.0 · TECHNOVUS · JEC</span>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;border-top:1px solid #22102f;background:#0a030d;color:#9a7bab;font-size:12px;">
        ${footerNote}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export const DEFAULT_EMAIL_TEMPLATES: DefaultEmailTemplateDef[] = [
  {
    key: "email_verification",
    name: "Email Verification",
    category: "transactional",
    subjectTemplate: "Verify your HackVita 5.0 account email",
    htmlTemplate: wrapHtml(
      "Verify your email",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Verify your email address</h1>
       <p>Hi {{name}},</p>
       <p>Confirm your email address to activate your HackVita 5.0 participant account.</p>
       <p style="margin:20px 0;"><a href="{{verifyUrl}}" style="display:inline-block;padding:10px 18px;background:#ff1f8f;color:#000;font-weight:600;text-decoration:none;border-radius:999px;">Verify email</a></p>
       <p style="color:#9a7bab;font-size:13px;">This link expires in {{expiresHours}} hours. If you did not sign up, you can ignore this email.</p>`,
      "Essential account security email from HackVita 5.0.",
    ),
    textTemplate:
      "Hi {{name}},\n\nVerify your HackVita 5.0 account email by visiting:\n{{verifyUrl}}\n\nThis link expires in {{expiresHours}} hours.",
    sampleData: {
      name: "Sample Participant",
      verifyUrl: "https://example.org/verify-email?token=sample",
      expiresHours: "24",
    },
  },
  {
    key: "password_reset",
    name: "Password Reset",
    category: "transactional",
    subjectTemplate: "Reset your HackVita 5.0 password",
    htmlTemplate: wrapHtml(
      "Reset your password",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Password reset request</h1>
       <p>Hi {{name}},</p>
       <p>We received a request to reset the password for your HackVita 5.0 account.</p>
       <p style="margin:20px 0;"><a href="{{resetUrl}}" style="display:inline-block;padding:10px 18px;background:#ff1f8f;color:#000;font-weight:600;text-decoration:none;border-radius:999px;">Reset password</a></p>
       <p style="color:#9a7bab;font-size:13px;">This link expires in {{expiresMinutes}} minutes. If you did not request this, no change was made.</p>`,
      "Essential account security email from HackVita 5.0.",
    ),
    textTemplate:
      "Hi {{name}},\n\nReset your password here:\n{{resetUrl}}\n\nThis link expires in {{expiresMinutes}} minutes.",
    sampleData: {
      name: "Sample Participant",
      resetUrl: "https://example.org/reset-password?token=sample",
      expiresMinutes: "60",
    },
  },
  {
    key: "team_invite",
    name: "Team Invitation",
    category: "transactional",
    subjectTemplate: "You are invited to join {{teamName}} for HackVita 5.0",
    htmlTemplate: wrapHtml(
      "Team Invitation",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Team invitation: {{teamName}}</h1>
       <p>Hi,</p>
       <p><strong>{{inviterName}}</strong> invited you to join team <strong>{{teamName}}</strong> on HackVita 5.0.</p>
       <p style="margin:20px 0;"><a href="{{inviteUrl}}" style="display:inline-block;padding:10px 18px;background:#ff1f8f;color:#000;font-weight:600;text-decoration:none;border-radius:999px;">Review invitation</a></p>
       <p style="color:#9a7bab;font-size:13px;">Sign in or create an account with this email address to accept or decline before {{expiresAt}}.</p>`,
      "Transactional team collaboration email from HackVita 5.0.",
    ),
    textTemplate:
      "{{inviterName}} invited you to join team {{teamName}} on HackVita 5.0.\n\nReview invitation: {{inviteUrl}}\nExpires: {{expiresAt}}",
    sampleData: {
      teamName: "Team Prototype",
      inviterName: "Team Leader",
      inviteUrl: "https://example.org/teams/invite/sample",
      expiresAt: "2027-01-15",
    },
  },
  {
    key: "team_invite_response",
    name: "Team Invitation Response",
    category: "transactional",
    subjectTemplate: "{{responderEmail}} {{decision}} your HackVita 5.0 team invite",
    htmlTemplate: wrapHtml(
      "Team Invitation Update",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Team invitation {{decision}}</h1>
       <p>Hi {{leaderName}},</p>
       <p><strong>{{responderEmail}}</strong> has <strong>{{decision}}</strong> the invitation to join <strong>{{teamName}}</strong>.</p>`,
      "Transactional team update from HackVita 5.0.",
    ),
    textTemplate:
      "Hi {{leaderName}},\n\n{{responderEmail}} has {{decision}} your invitation to join {{teamName}}.",
    sampleData: {
      leaderName: "Team Leader",
      responderEmail: "teammate@example.org",
      decision: "accepted",
      teamName: "Team Prototype",
    },
  },
  {
    key: "registration_received",
    name: "Registration Received",
    category: "transactional",
    subjectTemplate: "HackVita 5.0 registration received ({{registrationCode}})",
    htmlTemplate: wrapHtml(
      "Registration Received",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Registration received</h1>
       <p>Hi {{name}},</p>
       <p>We received the HackVita 5.0 registration for <strong>{{teamName}}</strong> (Code: <code>{{registrationCode}}</code>).</p>
       <p><strong>Current status:</strong> {{status}}<br/><strong>Participation mode:</strong> {{mode}}</p>
       <p>{{nextSteps}}</p>`,
      "Transactional registration update from HackVita 5.0.",
    ),
    textTemplate:
      "Hi {{name}},\n\nRegistration received for {{teamName}} ({{registrationCode}}).\nStatus: {{status}}\nMode: {{mode}}\n\n{{nextSteps}}",
    sampleData: {
      name: "Team Leader",
      teamName: "Team Prototype",
      registrationCode: "HV5-1024",
      status: "awaiting_payment",
      mode: "in_person",
      nextSteps: "Complete registration payment in your dashboard to confirm your slot.",
    },
  },
  {
    key: "registration_confirmed",
    name: "Registration Confirmed",
    category: "transactional",
    subjectTemplate: "HackVita 5.0 registration confirmed ({{registrationCode}})",
    htmlTemplate: wrapHtml(
      "Registration Confirmed",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Registration confirmed</h1>
       <p>Hi {{name}},</p>
       <p>Your registration <code>{{registrationCode}}</code> for <strong>{{teamName}}</strong> is now <strong>CONFIRMED</strong>.</p>
       <p><strong>Mode:</strong> {{mode}}<br/><strong>Event timing:</strong> {{eventTiming}}</p>
       <p><a href="{{dashboardUrl}}" style="color:#ff7ac2;">Open participant dashboard</a></p>`,
      "Transactional registration confirmation from HackVita 5.0.",
    ),
    textTemplate:
      "Hi {{name}},\n\nYour registration {{registrationCode}} for {{teamName}} is CONFIRMED.\nMode: {{mode}}\nTiming: {{eventTiming}}\nDashboard: {{dashboardUrl}}",
    sampleData: {
      name: "Team Leader",
      teamName: "Team Prototype",
      registrationCode: "HV5-1024",
      mode: "hybrid",
      eventTiming: "Early 2027",
      dashboardUrl: "https://example.org/dashboard",
    },
  },
  {
    key: "payment_receipt",
    name: "Payment Receipt",
    category: "transactional",
    subjectTemplate: "Payment receipt {{receiptNumber}} — HackVita 5.0",
    htmlTemplate: wrapHtml(
      "Payment Receipt",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Payment confirmed</h1>
       <p>Hi {{name}},</p>
       <p>Your payment for registration <code>{{registrationCode}}</code> has been verified.</p>
       <ul>
         <li><strong>Receipt:</strong> {{receiptNumber}}</li>
         <li><strong>Amount:</strong> {{amountDisplay}}</li>
         <li><strong>Order ID:</strong> {{orderId}}</li>
         <li><strong>Payment ID:</strong> {{paymentId}}</li>
         <li><strong>Paid at:</strong> {{paidAt}}</li>
       </ul>
       <p><a href="{{receiptUrl}}" style="color:#ff7ac2;">View printable receipt</a></p>`,
      "Transactional payment receipt from HackVita 5.0.",
    ),
    textTemplate:
      "Hi {{name}},\n\nPayment verified for {{registrationCode}}.\nReceipt: {{receiptNumber}}\nAmount: {{amountDisplay}}\nOrder ID: {{orderId}}\nPayment ID: {{paymentId}}\nReceipt URL: {{receiptUrl}}",
    sampleData: {
      name: "Team Leader",
      registrationCode: "HV5-1024",
      receiptNumber: "HV5-RCPT-0001",
      amountDisplay: "INR 400.00",
      orderId: "order_sandbox_123",
      paymentId: "pay_sandbox_123",
      paidAt: "2027-01-10T10:00:00Z",
      receiptUrl: "https://example.org/dashboard/receipt/sample",
    },
  },
  {
    key: "payment_failed",
    name: "Payment Failed / Retry",
    category: "transactional",
    subjectTemplate: "Payment unsuccessful for HackVita 5.0 ({{registrationCode}})",
    htmlTemplate: wrapHtml(
      "Payment Unsuccessful",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Payment could not be completed</h1>
       <p>Hi {{name}},</p>
       <p>A payment attempt for registration <code>{{registrationCode}}</code> did not succeed ({{reason}}).</p>
       <p>Your registration details remain saved. You can retry payment from your dashboard.</p>
       <p style="margin:20px 0;"><a href="{{retryUrl}}" style="display:inline-block;padding:10px 18px;background:#ff1f8f;color:#000;font-weight:600;text-decoration:none;border-radius:999px;">Retry payment</a></p>`,
      "Transactional payment notification from HackVita 5.0.",
    ),
    textTemplate:
      "Hi {{name}},\n\nPayment for {{registrationCode}} failed ({{reason}}).\nRetry in your dashboard: {{retryUrl}}",
    sampleData: {
      name: "Team Leader",
      registrationCode: "HV5-1024",
      reason: "Gateway authorization declined",
      retryUrl: "https://example.org/dashboard/payment",
    },
  },
  {
    key: "event_update",
    name: "Important Event Update",
    category: "transactional",
    subjectTemplate: "HackVita 5.0 Update: {{headline}}",
    htmlTemplate: wrapHtml(
      "Important Event Update",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">{{headline}}</h1>
       <p>Hi {{name}},</p>
       <div>{{message}}</div>`,
      "Operational update for HackVita 5.0 participants.",
    ),
    textTemplate: "Hi {{name}},\n\n{{headline}}\n\n{{message}}",
    sampleData: {
      name: "Participant",
      headline: "Schedule or venue update",
      message: "Updated event logistics will appear here once confirmed by organizers.",
    },
  },
  {
    key: "event_reminder",
    name: "Event Reminder",
    category: "promotional",
    subjectTemplate: "HackVita 5.0 Reminder: {{headline}}",
    htmlTemplate: wrapHtml(
      "Event Reminder",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">{{headline}}</h1>
       <p>Hi {{name}},</p>
       <div>{{message}}</div>`,
      "You received this optional reminder because you opted in. <a href=\"{{unsubscribeUrl}}\" style=\"color:#ff7ac2;\">Unsubscribe</a>",
    ),
    textTemplate:
      "Hi {{name}},\n\n{{headline}}\n\n{{message}}\n\nUnsubscribe: {{unsubscribeUrl}}",
    sampleData: {
      name: "Participant",
      headline: "HackVita 5.0 updates",
      message: "Stay tuned for upcoming dates and announcements.",
      unsubscribeUrl: "https://example.org/unsubscribe?token=sample",
    },
  },
  {
    key: "cancellation_refund",
    name: "Cancellation & Refund Update",
    category: "transactional",
    subjectTemplate: "Registration / Refund Update — {{registrationCode}}",
    htmlTemplate: wrapHtml(
      "Cancellation & Refund Update",
      `<h1 style="margin:0 0 12px;font-size:20px;color:#fff0f8;">Cancellation / refund status update</h1>
       <p>Hi {{name}},</p>
       <p>Registration <code>{{registrationCode}}</code> status: <strong>{{status}}</strong>.</p>
       <p>{{details}}</p>`,
      "Transactional cancellation/refund notice from HackVita 5.0.",
    ),
    textTemplate:
      "Hi {{name}},\n\nRegistration {{registrationCode}} status: {{status}}.\n{{details}}",
    sampleData: {
      name: "Team Leader",
      registrationCode: "HV5-1024",
      status: "cancelled",
      details: "Refund status and timeline details appear here.",
    },
  },
];

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderTemplateString(
  template: string,
  variables: Record<string, string>,
  options: { escapeValues: boolean },
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const raw = variables[key] ?? "";
    return options.escapeValues ? escapeHtml(raw) : raw;
  });
}
