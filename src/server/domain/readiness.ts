import "server-only";
import type { ServerEnv } from "@/server/env";
import type { eventSettings } from "@/server/db/schema";

export type EventSettingsRow = typeof eventSettings.$inferSelect;

export interface ReadinessResult {
  ready: boolean;
  missing: string[];
}

export function evaluateRegistrationReadiness(settings: EventSettingsRow): ReadinessResult {
  const missing: string[] = [];

  if (!settings.exactDatesDisplay?.trim() && (!settings.eventStartAt || !settings.eventEndAt)) {
    missing.push("Confirmed event dates / schedule");
  }
  if (!settings.registrationCloseAt) {
    missing.push("Registration closing deadline");
  }
  if (!settings.eligibility?.trim()) {
    missing.push("Participant eligibility criteria");
  }
  if (settings.inPersonEnabled && !settings.venue?.trim()) {
    missing.push("In-person venue at Jorhat Engineering College");
  }
  if (settings.remoteEnabled && !settings.remotePlatform?.trim()) {
    missing.push("Remote participation platform");
  }
  if (!settings.privacyPolicyMarkdown?.trim()) {
    missing.push("Organizer-approved Privacy Policy");
  }
  if (!settings.termsMarkdown?.trim()) {
    missing.push("Organizer-approved Terms & Conditions");
  }
  if (settings.minTeamSize < 1 || settings.maxTeamSize < settings.minTeamSize) {
    missing.push("Valid team size bounds");
  }
  if (settings.feeRequired) {
    if (!settings.feeAmountPaise || settings.feeAmountPaise <= 0) {
      missing.push("Approved INR registration fee amount");
    }
    if (settings.feeCurrency !== "INR") {
      missing.push("INR currency confirmation");
    }
    if (!settings.refundPolicyMarkdown?.trim()) {
      missing.push("Organizer-approved Refund & Cancellation Policy");
    }
  }

  return { ready: missing.length === 0, missing };
}

export function evaluateLivePaymentReadiness(settings: EventSettingsRow, env: ServerEnv): ReadinessResult {
  const missing: string[] = [];

  if (!settings.merchantAccountConfirmed) {
    missing.push("Organizer merchant account confirmation");
  }
  if (!settings.livePaymentsApproved) {
    missing.push("Organizer live-payments approval toggle");
  }
  if (!settings.feeRequired || !settings.feeAmountPaise || settings.feeAmountPaise <= 0) {
    missing.push("Confirmed registration fee (feeRequired + positive INR amount)");
  }
  if (settings.feeCurrency !== "INR") {
    missing.push("INR currency confirmation");
  }
  if (!settings.refundPolicyMarkdown?.trim()) {
    missing.push("Organizer-approved Refund & Cancellation Policy");
  }
  if (env.PAYMENT_PROVIDER !== "razorpay") {
    missing.push("PAYMENT_PROVIDER=razorpay configured");
  }
  if (env.PAYMENT_MODE !== "live" || !env.PAYMENT_LIVE_MODE_ENABLED) {
    missing.push("PAYMENT_MODE=live and PAYMENT_LIVE_MODE_ENABLED=true");
  }
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_ID.startsWith("rzp_live_")) {
    missing.push("Live Razorpay Key ID (rzp_live_*)");
  }
  if (!env.RAZORPAY_KEY_SECRET) {
    missing.push("RAZORPAY_KEY_SECRET");
  }
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    missing.push("RAZORPAY_WEBHOOK_SECRET");
  }

  return { ready: missing.length === 0, missing };
}

export type CheckoutEligibility =
  | { state: "free" }
  | { state: "ready_paid"; amountPerUnitPaise: number; currency: "INR"; feeBasis: "per_team" | "per_participant" }
  | { state: "fee_unset_blocked"; reason: string }
  | { state: "registration_closed"; reason: string };

export function evaluateCheckoutState(settings: EventSettingsRow, now = new Date()): CheckoutEligibility {
  if (!settings.registrationOpen) {
    return { state: "registration_closed", reason: "Registration is currently closed." };
  }
  if (settings.registrationOpenAt && now < settings.registrationOpenAt) {
    return { state: "registration_closed", reason: "Registration window has not opened yet." };
  }
  if (settings.registrationCloseAt && now > settings.registrationCloseAt) {
    return { state: "registration_closed", reason: "Registration deadline has passed." };
  }
  if (!settings.feeRequired) {
    return { state: "free" };
  }
  if (!settings.feeAmountPaise || settings.feeAmountPaise <= 0 || settings.feeCurrency !== "INR") {
    return {
      state: "fee_unset_blocked",
      reason: "Registration fee is required but has not been confirmed by organizers yet. Checkout is blocked.",
    };
  }
  return {
    state: "ready_paid",
    amountPerUnitPaise: settings.feeAmountPaise,
    currency: "INR",
    feeBasis: settings.feeBasis,
  };
}
