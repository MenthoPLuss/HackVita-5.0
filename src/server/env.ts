import "server-only";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().optional(),
  APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SITE_URL: z.string().optional(),
  SESSION_SECRET: z.string().min(16).default("dev-only-session-secret-change-me"),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/)
    .default("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
  REQUIRE_ADMIN_MFA: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  PAYMENT_PROVIDER: z.enum(["sandbox", "razorpay"]).default("sandbox"),
  PAYMENT_MODE: z.enum(["sandbox", "live"]).default("sandbox"),
  PAYMENT_LIVE_MODE_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  PAYMENT_WEBHOOK_SECRET: z.string().default("sandbox-webhook-secret-dev-only"),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

  EMAIL_PROVIDER: z.enum(["sink", "smtp", "resend"]).default("sink"),
  EMAIL_FROM_ADDRESS: z.string().email().default("no-reply@hackvita.local"),
  EMAIL_FROM_NAME: z.string().default("HackVita 5.0"),
  EMAIL_SINK_ADDRESS: z.string().email().optional(),
  SMTP_HOST: z.string().default("127.0.0.1"),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_WEBHOOK_SECRET: z.string().default("email-webhook-secret-dev-only"),

  CRON_SECRET: z.string().default("dev-only-cron-secret"),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv && process.env.NODE_ENV !== "test") return cachedEnv;
  const parsed = envSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL || undefined,
    APP_URL: process.env.APP_URL || "http://localhost:3000",
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
    SESSION_SECRET: process.env.SESSION_SECRET || undefined,
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || undefined,
    REQUIRE_ADMIN_MFA: process.env.REQUIRE_ADMIN_MFA || undefined,
    PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER || undefined,
    PAYMENT_MODE: process.env.PAYMENT_MODE || undefined,
    PAYMENT_LIVE_MODE_ENABLED: process.env.PAYMENT_LIVE_MODE_ENABLED || undefined,
    PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET || undefined,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || undefined,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || undefined,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || undefined,
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || undefined,
    EMAIL_FROM_ADDRESS: process.env.EMAIL_FROM_ADDRESS || undefined,
    EMAIL_FROM_NAME: process.env.EMAIL_FROM_NAME || undefined,
    EMAIL_SINK_ADDRESS: process.env.EMAIL_SINK_ADDRESS || undefined,
    SMTP_HOST: process.env.SMTP_HOST || undefined,
    SMTP_PORT: process.env.SMTP_PORT || undefined,
    SMTP_USER: process.env.SMTP_USER || undefined,
    SMTP_PASS: process.env.SMTP_PASS || undefined,
    SMTP_SECURE: process.env.SMTP_SECURE || undefined,
    RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
    EMAIL_WEBHOOK_SECRET: process.env.EMAIL_WEBHOOK_SECRET || undefined,
    CRON_SECRET: process.env.CRON_SECRET || undefined,
  });

  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetEnvCacheForTest() {
  cachedEnv = null;
}
