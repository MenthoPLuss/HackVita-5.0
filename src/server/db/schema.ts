import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const userRoleEnum = pgEnum("user_role", ["participant", "organizer", "super_admin"]);

export const authTokenTypeEnum = pgEnum("auth_token_type", [
  "email_verify",
  "password_reset",
  "unsubscribe",
]);

export const participationModeEnum = pgEnum("participation_mode", ["in_person", "remote"]);

export const teamMemberRoleEnum = pgEnum("team_member_role", ["leader", "member"]);

export const teamInviteStatusEnum = pgEnum("team_invite_status", [
  "pending",
  "accepted",
  "declined",
  "revoked",
  "expired",
]);

export const registrationStatusEnum = pgEnum("registration_status", [
  "draft",
  "submitted",
  "awaiting_payment",
  "confirmed",
  "waitlisted",
  "cancelled",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "created",
  "pending",
  "captured",
  "failed",
  "cancelled",
  "refund_pending",
  "refunded",
]);

export const refundStatusEnum = pgEnum("refund_status", ["pending", "processed", "failed"]);

export const emailCategoryEnum = pgEnum("email_category", ["transactional", "promotional"]);

export const emailJobStatusEnum = pgEnum("email_job_status", [
  "queued",
  "sent",
  "delivered",
  "failed",
  "bounced",
  "complained",
  "suppressed",
]);

export const emailCampaignStatusEnum = pgEnum("email_campaign_status", [
  "draft",
  "approved",
  "scheduled",
  "sending",
  "completed",
  "cancelled",
]);

export const feeBasisEnum = pgEnum("fee_basis", ["per_team", "per_participant"]);

/* ------------------------------------------------------------------ */
/* Shared JSON shapes                                                  */
/* ------------------------------------------------------------------ */

export interface ContactJson {
  name: string;
  role: string;
  phoneDisplay: string | null;
  phoneE164: string | null;
}

export interface SocialJson {
  id: "instagram" | "linkedin" | "whatsapp" | string;
  label: string;
  href: string | null;
}

export interface WinnerPhotoJson {
  src: string;
  alt: string;
  caption?: string;
}

export interface WinnerLinkJson {
  label: string;
  href: string;
}

export interface CampaignSegmentFilter {
  registrationStatuses?: Array<"draft" | "submitted" | "awaiting_payment" | "confirmed" | "waitlisted" | "cancelled">;
  participationModes?: Array<"in_person" | "remote">;
  paymentStatuses?: Array<"unpaid" | "captured" | "failed" | "refunded">;
  teamOnly?: boolean;
  soloOnly?: boolean;
}

/* ------------------------------------------------------------------ */
/* Users, Sessions, Tokens, Profiles                                   */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRoleEnum("role").notNull().default("participant"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    mfaEnabled: boolean("mfa_enabled").notNull().default(false),
    mfaSecretEnc: text("mfa_secret_enc"),
    mfaRecoveryHashesJson: jsonb("mfa_recovery_hashes_json").$type<string[]>().notNull().default([]),
    isDeleted: boolean("is_deleted").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("users_email_unique_idx").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    mfaVerifiedAt: timestamp("mfa_verified_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_idx").on(t.tokenHash),
    index("sessions_user_id_idx").on(t.userId),
  ],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: authTokenTypeEnum("type").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("auth_tokens_hash_idx").on(t.tokenHash),
    index("auth_tokens_user_type_idx").on(t.userId, t.type),
  ],
);

export const participantProfiles = pgTable("participant_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  phone: text("phone"),
  institution: text("institution"),
  city: text("city"),
  state: text("state"),
  graduationYear: integer("graduation_year"),
  dietaryNotes: text("dietary_notes"),
  tshirtSize: text("tshirt_size"),
  githubUrl: text("github_url"),
  linkedinUrl: text("linkedin_url"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/* ------------------------------------------------------------------ */
/* Event Settings (singleton row: id = "hackvita-5-0")                 */
/* ------------------------------------------------------------------ */

export const eventSettings = pgTable("event_settings", {
  id: text("id").primaryKey(),
  eventName: text("event_name").notNull().default("HackVita 5.0"),
  statusLabel: text("status_label").notNull().default("Coming Soon"),
  expectedTiming: text("expected_timing").notNull().default("Early 2027"),
  exactDatesDisplay: text("exact_dates_display"),
  eventStartAt: timestamp("event_start_at", { withTimezone: true }),
  eventEndAt: timestamp("event_end_at", { withTimezone: true }),
  registrationOpen: boolean("registration_open").notNull().default(false),
  registrationOpenAt: timestamp("registration_open_at", { withTimezone: true }),
  registrationCloseAt: timestamp("registration_close_at", { withTimezone: true }),
  allowRegistrationEdits: boolean("allow_registration_edits").notNull().default(true),
  editDeadlineAt: timestamp("edit_deadline_at", { withTimezone: true }),
  maxRegistrations: integer("max_registrations"),
  waitlistEnabled: boolean("waitlist_enabled").notNull().default(false),
  minTeamSize: integer("min_team_size").notNull().default(1),
  maxTeamSize: integer("max_team_size").notNull().default(4),
  soloAllowed: boolean("solo_allowed").notNull().default(true),
  inPersonEnabled: boolean("in_person_enabled").notNull().default(true),
  remoteEnabled: boolean("remote_enabled").notNull().default(true),
  venue: text("venue"),
  reportingTime: text("reporting_time"),
  onCampusArrangements: text("on_campus_arrangements"),
  remotePlatform: text("remote_platform"),
  submissionProcess: text("submission_process"),
  remoteJudging: text("remote_judging"),
  eligibility: text("eligibility"),
  rulesMarkdown: text("rules_markdown"),
  prizesMarkdown: text("prizes_markdown"),
  rulebookUrl: text("rulebook_url"),
  feeRequired: boolean("fee_required").notNull().default(false),
  feeAmountPaise: integer("fee_amount_paise"),
  feeCurrency: text("fee_currency").notNull().default("INR"),
  feeBasis: feeBasisEnum("fee_basis").notNull().default("per_team"),
  livePaymentsApproved: boolean("live_payments_approved").notNull().default(false),
  merchantAccountConfirmed: boolean("merchant_account_confirmed").notNull().default(false),
  privacyPolicyMarkdown: text("privacy_policy_markdown"),
  termsMarkdown: text("terms_markdown"),
  refundPolicyMarkdown: text("refund_policy_markdown"),
  siteUrl: text("site_url"),
  contactsJson: jsonb("contacts_json").$type<ContactJson[]>().notNull().default([]),
  socialsJson: jsonb("socials_json").$type<SocialJson[]>().notNull().default([]),
  updatedByUserId: uuid("updated_by_user_id").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/* ------------------------------------------------------------------ */
/* Teams & Invitations                                                 */
/* ------------------------------------------------------------------ */

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    isSolo: boolean("is_solo").notNull().default(false),
    leaderUserId: uuid("leader_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("teams_slug_idx").on(t.slug)],
);

export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: teamMemberRoleEnum("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("team_members_team_user_idx").on(t.teamId, t.userId),
    index("team_members_user_idx").on(t.userId),
  ],
);

export const teamInvitations = pgTable(
  "team_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    invitedEmail: text("invited_email").notNull(),
    invitedByUserId: uuid("invited_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    status: teamInviteStatusEnum("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("team_invitations_token_idx").on(t.tokenHash),
    index("team_invitations_team_email_idx").on(t.teamId, t.invitedEmail),
  ],
);

/* ------------------------------------------------------------------ */
/* Registrations                                                       */
/* ------------------------------------------------------------------ */

export const registrations = pgTable(
  "registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    registrationCode: text("registration_code").notNull(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "restrict" }),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    participationMode: participationModeEnum("participation_mode").notNull(),
    status: registrationStatusEnum("status").notNull().default("draft"),
    projectTrack: text("project_track"),
    ideaSummary: text("idea_summary"),
    emergencyContactName: text("emergency_contact_name"),
    emergencyContactPhone: text("emergency_contact_phone"),
    acceptedTermsAt: timestamp("accepted_terms_at", { withTimezone: true }),
    acceptedPrivacyAt: timestamp("accepted_privacy_at", { withTimezone: true }),
    feeSnapshotPaise: integer("fee_snapshot_paise"),
    feeCurrency: text("fee_currency").notNull().default("INR"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancellationReason: text("cancellation_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("registrations_code_idx").on(t.registrationCode),
    index("registrations_team_idx").on(t.teamId),
    index("registrations_status_idx").on(t.status),
  ],
);

export const registrationParticipants = pgTable(
  "registration_participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("reg_participants_reg_user_idx").on(t.registrationId, t.userId),
    index("reg_participants_user_active_idx").on(t.userId, t.isActive),
    uniqueIndex("reg_participants_one_active_user_idx")
      .on(t.userId)
      .where(sql`${t.isActive} = true`),
  ],
);

/* ------------------------------------------------------------------ */
/* Payments, Webhooks, Refunds                                         */
/* ------------------------------------------------------------------ */

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "restrict" }),
    initiatedByUserId: uuid("initiated_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    provider: text("provider").notNull(),
    providerMode: text("provider_mode").notNull().default("sandbox"),
    providerOrderId: text("provider_order_id").notNull(),
    providerPaymentId: text("provider_payment_id"),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    status: paymentStatusEnum("status").notNull().default("created"),
    receiptNumber: text("receipt_number").notNull(),
    failureCode: text("failure_code"),
    failureDescription: text("failure_description"),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("payments_order_id_idx").on(t.providerOrderId),
    uniqueIndex("payments_receipt_idx").on(t.receiptNumber),
    index("payments_reg_idx").on(t.registrationId),
  ],
);

export const paymentWebhookEvents = pgTable(
  "payment_webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    signatureValid: boolean("signature_valid").notNull(),
    processed: boolean("processed").notNull().default(false),
    payloadSanitizedJson: jsonb("payload_sanitized_json").$type<Record<string, unknown>>().notNull(),
    errorMessage: text("error_message"),
    receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("payment_webhooks_provider_event_idx").on(t.provider, t.providerEventId)],
);

export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "restrict" }),
    providerRefundId: text("provider_refund_id"),
    amountPaise: integer("amount_paise").notNull(),
    reason: text("reason").notNull(),
    status: refundStatusEnum("status").notNull().default("pending"),
    initiatedByUserId: uuid("initiated_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [index("refunds_payment_idx").on(t.paymentId)],
);

/* ------------------------------------------------------------------ */
/* Email Templates, Campaigns, Durable Jobs, Preferences               */
/* ------------------------------------------------------------------ */

export const emailTemplates = pgTable("email_templates", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  category: emailCategoryEnum("category").notNull().default("transactional"),
  subjectTemplate: text("subject_template").notNull(),
  htmlTemplate: text("html_template").notNull(),
  textTemplate: text("text_template").notNull(),
  updatedByUserId: uuid("updated_by_user_id").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const emailCampaigns = pgTable("email_campaigns", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  templateKey: text("template_key")
    .notNull()
    .references(() => emailTemplates.key, { onDelete: "restrict" }),
  category: emailCategoryEnum("category").notNull().default("transactional"),
  subjectOverride: text("subject_override"),
  bodyOverride: text("body_override"),
  segmentFilterJson: jsonb("segment_filter_json").$type<CampaignSegmentFilter>().notNull().default({}),
  status: emailCampaignStatusEnum("status").notNull().default("draft"),
  createdByUserId: uuid("created_by_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  approvedByUserId: uuid("approved_by_user_id").references(() => users.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  recipientCount: integer("recipient_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const emailJobs = pgTable(
  "email_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    templateKey: text("template_key").notNull(),
    campaignId: uuid("campaign_id").references(() => emailCampaigns.id, { onDelete: "set null" }),
    category: emailCategoryEnum("category").notNull().default("transactional"),
    recipientEmail: text("recipient_email").notNull(),
    recipientUserId: uuid("recipient_user_id").references(() => users.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    htmlBody: text("html_body").notNull(),
    textBody: text("text_body").notNull(),
    status: emailJobStatusEnum("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow().notNull(),
    provider: text("provider"),
    providerMessageId: text("provider_message_id"),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("email_jobs_status_next_idx").on(t.status, t.nextAttemptAt),
    index("email_jobs_campaign_idx").on(t.campaignId),
    index("email_jobs_provider_msg_idx").on(t.providerMessageId),
  ],
);

export const emailPreferences = pgTable(
  "email_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    promotionalOptIn: boolean("promotional_opt_in").notNull().default(false),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    suppressedReason: text("suppressed_reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("email_prefs_email_idx").on(t.email),
    index("email_prefs_user_idx").on(t.userId),
  ],
);

/* ------------------------------------------------------------------ */
/* Editions & Winners Archive                                          */
/* ------------------------------------------------------------------ */

export const editions = pgTable("editions", {
  id: text("id").primaryKey(),
  version: text("version").notNull(),
  year: text("year").notNull(),
  status: text("status").notNull(),
  description: text("description").notNull(),
  detailNote: text("detail_note"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const winnerRecords = pgTable(
  "winner_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    editionId: text("edition_id")
      .notNull()
      .references(() => editions.id, { onDelete: "cascade" }),
    award: text("award").notNull(),
    teamName: text("team_name").notNull(),
    institutionsJson: jsonb("institutions_json").$type<string[]>().notNull().default([]),
    projectName: text("project_name").notNull(),
    projectSummary: text("project_summary").notNull(),
    membersJson: jsonb("members_json").$type<string[]>().notNull().default([]),
    photosJson: jsonb("photos_json").$type<WinnerPhotoJson[]>().notNull().default([]),
    linksJson: jsonb("links_json").$type<WinnerLinkJson[]>().notNull().default([]),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("winner_records_edition_idx").on(t.editionId)],
);

/* ------------------------------------------------------------------ */
/* Audit Logs & Rate Limiting                                          */
/* ------------------------------------------------------------------ */

export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    metadataJson: jsonb("metadata_json").$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("audit_logs_created_idx").on(t.createdAt),
    index("audit_logs_action_idx").on(t.action),
  ],
);

export const rateLimitBuckets = pgTable("rate_limit_buckets", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});
