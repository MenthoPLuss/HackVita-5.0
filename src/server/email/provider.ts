import "server-only";
import { createHmac } from "node:crypto";
import nodemailer from "nodemailer";
import { getServerEnv } from "@/server/env";
import { safeEqualHex } from "@/server/security/crypto";

export interface SendEmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}

export interface SendEmailResult {
  provider: "sink" | "smtp" | "resend";
  messageId: string;
  sinkRecorded?: boolean;
}

export interface EmailProvider {
  readonly name: "sink" | "smtp" | "resend";
  send(payload: SendEmailPayload): Promise<SendEmailResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean;
}

class SinkEmailProvider implements EmailProvider {
  readonly name = "sink" as const;

  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    const id = `sink_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    if (process.env.NODE_ENV !== "test") {
      console.info(`[email-sink] id=${id} to=${payload.to} subject="${payload.subject}"`);
    }
    return { provider: "sink", messageId: id, sinkRecorded: true };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
    if (!signatureHeader) return false;
    const { EMAIL_WEBHOOK_SECRET } = getServerEnv();
    const expected = createHmac("sha256", EMAIL_WEBHOOK_SECRET).update(rawBody).digest("hex");
    return safeEqualHex(expected, signatureHeader);
  }
}

class SmtpEmailProvider implements EmailProvider {
  readonly name = "smtp" as const;

  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    const env = getServerEnv();
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
    const target = env.EMAIL_SINK_ADDRESS && env.NODE_ENV !== "production" ? env.EMAIL_SINK_ADDRESS : payload.to;
    const info = await transporter.sendMail({
      from: `"${env.EMAIL_FROM_NAME}" <${env.EMAIL_FROM_ADDRESS}>`,
      to: target,
      subject: target !== payload.to ? `[TEST SINK for ${payload.to}] ${payload.subject}` : payload.subject,
      html: payload.html,
      text: payload.text,
      headers: payload.headers,
    });
    return { provider: "smtp", messageId: info.messageId || `smtp_${Date.now()}` };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
    if (!signatureHeader) return false;
    const { EMAIL_WEBHOOK_SECRET } = getServerEnv();
    const expected = createHmac("sha256", EMAIL_WEBHOOK_SECRET).update(rawBody).digest("hex");
    return safeEqualHex(expected, signatureHeader);
  }
}

class ResendEmailProvider implements EmailProvider {
  readonly name = "resend" as const;

  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    const env = getServerEnv();
    if (!env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is missing.");
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${env.EMAIL_FROM_NAME} <${env.EMAIL_FROM_ADDRESS}>`,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        headers: payload.headers,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Resend API error (${res.status}): ${errBody.slice(0, 200)}`);
    }
    const data = (await res.json()) as { id?: string };
    return { provider: "resend", messageId: data.id || `resend_${Date.now()}` };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
    if (!signatureHeader) return false;
    const { EMAIL_WEBHOOK_SECRET } = getServerEnv();
    const expected = createHmac("sha256", EMAIL_WEBHOOK_SECRET).update(rawBody).digest("hex");
    return safeEqualHex(expected, signatureHeader);
  }
}

let testOverrideProvider: EmailProvider | null = null;

export function setEmailProviderForTest(provider: EmailProvider | null) {
  testOverrideProvider = provider;
}

export function getEmailProvider(): EmailProvider {
  if (testOverrideProvider) return testOverrideProvider;
  const { EMAIL_PROVIDER } = getServerEnv();
  if (EMAIL_PROVIDER === "smtp") return new SmtpEmailProvider();
  if (EMAIL_PROVIDER === "resend") return new ResendEmailProvider();
  return new SinkEmailProvider();
}
