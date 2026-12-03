import {
  pgTable,
  pgEnum,
  text,
  timestamp,
  uuid,
  integer,
  bigint,
  boolean,
  date,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ============================================================
// Enums
// ============================================================

export const userRoleEnum = pgEnum("user_role", [
  "patient",
  "physician",
  "administrator",
]);

export const planOfCareStatusEnum = pgEnum("plan_of_care_status", [
  "active",
  "completed",
  "archived",
]);

export const attachmentKindEnum = pgEnum("attachment_kind", [
  "photo",
  "video",
  "document",
]);

export const appointmentStatusEnum = pgEnum("appointment_status", [
  "scheduled",
  "reschedule_requested",
  "canceled",
  "completed",
]);

export const activityStatusEnum = pgEnum("activity_status", [
  "assigned",
  "completed",
]);

// ============================================================
// Auth.js (NextAuth) required tables
// Shape follows the @auth/drizzle-adapter convention, extended
// with `role` so the app can distinguish Patient / Physician /
// Administrator from the moment a user signs in.
// ============================================================

export const users = pgTable("user", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name"),
  // Nullable for now: v1 auth is username/password (see `username` /
  // `passwordHash` below). Email is kept on the table, unique but
  // optional, so the planned future email-magic-link option can be
  // added without a schema change.
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
  // v1 auth: username/password (Credentials provider). Nullable
  // passwordHash so a future email/OAuth-only user isn't forced to
  // have one.
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash"),
  role: userRoleEnum("role").notNull(),
  // Set when an administrator deletes the account. The row is kept as an
  // anonymized tombstone (name/email/username/password wiped) so past
  // messages and plans of care keep a valid sender/party; the account can
  // no longer sign in and is hidden from every user list.
  deletedAt: timestamp("deleted_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const accounts = pgTable(
  "account",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => ({
    pk: primaryKey({
      columns: [account.provider, account.providerAccountId],
    }),
  })
);

export const sessions = pgTable("session", {
  sessionToken: text("session_token").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_token",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => ({
    pk: primaryKey({ columns: [vt.identifier, vt.token] }),
  })
);

// ============================================================
// Role profile tables
// One row per user in the profile table matching their `role`.
// Kept separate from `users` so role-specific fields don't
// pollute the auth-owned table, and so new roles/fields are
// additive rather than reshaping `users`.
// ============================================================

export const physicianProfiles = pgTable("physician_profile", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const patientProfiles = pgTable("patient_profile", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // A patient's currently assigned physician (one physician per
  // patient at a time). Individual PlansOfCare below also record
  // their own physicianUserId, so history is preserved even if a
  // patient is ever reassigned to a different physician.
  physicianUserId: uuid("physician_user_id")
    .notNull()
    .references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Accessibility preferences, one row per user (any role). A missing
// row means "all defaults" (see lib/preferences-shared.ts), so existing
// users need no backfill. Values are validated in the app layer.
export const userPreferences = pgTable("user_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  textSize: text("text_size").notNull().default("default"),
  contrast: text("contrast").notNull().default("standard"),
  reducedMotion: boolean("reduced_motion").notNull().default(false),
  largeTouchTargets: boolean("large_touch_targets").notNull().default(false),
  simplifiedLayout: boolean("simplified_layout").notNull().default(false),
  dyslexiaFont: boolean("dyslexia_font").notNull().default(false),
  boldText: boolean("bold_text").notNull().default(false),
  messageDensity: text("message_density").notNull().default("comfortable"),
  confirmBeforeSend: boolean("confirm_before_send").notNull().default(false),
  announceNewMessages: boolean("announce_new_messages").notNull().default(true),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Administrator: oversees patient/physician interaction at the
// data-model level. No admin-facing UI/workflows in v1 — this
// table exists so the role and relationship are modeled now.
export const administratorProfiles = pgTable("administrator_profile", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ============================================================
// Core domain tables
// ============================================================

// Plan of Care: the anchor entity connecting a Patient and
// Physician. A patient may have multiple PlansOfCare over time
// (sequential episodes of care), each with its own message
// history and appointments.
export const plansOfCare = pgTable("plan_of_care", {
  id: uuid("id").defaultRandom().primaryKey(),
  patientUserId: uuid("patient_user_id")
    .notNull()
    .references(() => users.id),
  physicianUserId: uuid("physician_user_id")
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  // What the plan is treating. Required when a physician creates a plan
  // (enforced in the app layer); nullable only so plans created before
  // this column existed (e.g. seed data) need no backfill.
  diagnosis: text("diagnosis"),
  description: text("description"),
  status: planOfCareStatusEnum("status").notNull().default("active"),
  startDate: timestamp("start_date", { mode: "date" }).notNull(),
  endDate: timestamp("end_date", { mode: "date" }),
  // Set when the physician archives the plan. Archived plans are
  // read-only: history stays viewable, but no new messages or files.
  archivedAt: timestamp("archived_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Message: text and/or attachments, always tied to a specific
// Plan of Care (not just the patient-physician pair in general).
// `body` is nullable to allow attachment-only messages (e.g., a
// patient sends a video with no caption).
// No read-receipt/unread tracking in v1 (by design).
export const messages = pgTable("message", {
  id: uuid("id").defaultRandom().primaryKey(),
  planOfCareId: uuid("plan_of_care_id")
    .notNull()
    .references(() => plansOfCare.id, { onDelete: "cascade" }),
  senderUserId: uuid("sender_user_id")
    .notNull()
    .references(() => users.id),
  body: text("body"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Attachment: photo, video, or document on a Message. The file
// itself lives in Vercel Blob; this row is just the pointer +
// metadata. Type/size limits are enforced at the app layer, not
// the schema layer (per Stage 7 answer).
export const attachments = pgTable("attachment", {
  id: uuid("id").defaultRandom().primaryKey(),
  messageId: uuid("message_id")
    .notNull()
    .references(() => messages.id, { onDelete: "cascade" }),
  kind: attachmentKindEnum("kind").notNull(),
  blobUrl: text("blob_url").notNull(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSizeBytes: bigint("file_size_bytes", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Appointment: intentionally lightweight. Sessions themselves
// happen outside the app — physicians are not required to record
// structured session data here. This table exists to drive the
// Patient/Physician calendar views (Stage 3): when is the next
// session, and has the patient flagged a reschedule request.
// "Request reschedule" is a flag + free-text note, not an
// approval workflow, per Stage 7 answer.
export const appointments = pgTable("appointment", {
  id: uuid("id").defaultRandom().primaryKey(),
  planOfCareId: uuid("plan_of_care_id")
    .notNull()
    .references(() => plansOfCare.id, { onDelete: "cascade" }),
  scheduledAt: timestamp("scheduled_at").notNull(),
  status: appointmentStatusEnum("status").notNull().default("scheduled"),
  rescheduleRequested: boolean("reschedule_requested")
    .notNull()
    .default(false),
  rescheduleNote: text("reschedule_note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Invitation: an administrator invites someone by email; the invitee uses
// the one-time link to create their account (onboarding). Only a hash of
// the token is stored. `physicianUserId` is set for patient invites (a
// patient always has exactly one assigned physician).
export const invitations = pgTable("invitation", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull(),
  role: userRoleEnum("role").notNull(),
  physicianUserId: uuid("physician_user_id").references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  invitedByUserId: uuid("invited_by_user_id")
    .notNull()
    .references(() => users.id),
  expiresAt: timestamp("expires_at").notNull(),
  acceptedAt: timestamp("accepted_at"),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ============================================================
// Relations (for Drizzle's relational query API)
// ============================================================

export const usersRelations = relations(users, ({ one, many }) => ({
  patientProfile: one(patientProfiles, {
    fields: [users.id],
    references: [patientProfiles.userId],
  }),
  physicianProfile: one(physicianProfiles, {
    fields: [users.id],
    references: [physicianProfiles.userId],
  }),
  administratorProfile: one(administratorProfiles, {
    fields: [users.id],
    references: [administratorProfiles.userId],
  }),
  sentMessages: many(messages),
}));

export const patientProfilesRelations = relations(
  patientProfiles,
  ({ one }) => ({
    user: one(users, {
      fields: [patientProfiles.userId],
      references: [users.id],
    }),
    physician: one(users, {
      fields: [patientProfiles.physicianUserId],
      references: [users.id],
    }),
  })
);

export const plansOfCareRelations = relations(
  plansOfCare,
  ({ one, many }) => ({
    patient: one(users, {
      fields: [plansOfCare.patientUserId],
      references: [users.id],
    }),
    physician: one(users, {
      fields: [plansOfCare.physicianUserId],
      references: [users.id],
    }),
    messages: many(messages),
    appointments: many(appointments),
  })
);

export const messagesRelations = relations(messages, ({ one, many }) => ({
  planOfCare: one(plansOfCare, {
    fields: [messages.planOfCareId],
    references: [plansOfCare.id],
  }),
  sender: one(users, {
    fields: [messages.senderUserId],
    references: [users.id],
  }),
  attachments: many(attachments),
}));

export const attachmentsRelations = relations(attachments, ({ one }) => ({
  message: one(messages, {
    fields: [attachments.messageId],
    references: [messages.id],
  }),
}));

export const appointmentsRelations = relations(appointments, ({ one }) => ({
  planOfCare: one(plansOfCare, {
    fields: [appointments.planOfCareId],
    references: [plansOfCare.id],
  }),
}));

// ============================================================
// Activities (see activities.md)
// ============================================================

// Exercise: an entry in one physician's private library. `category`
// (body region) is validated in the app layer (lib/activities-shared.ts),
// not an enum, so the list can change without a migration.
export const exercises = pgTable("exercise", {
  id: uuid("id").defaultRandom().primaryKey(),
  physicianUserId: uuid("physician_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  details: text("details"),
  category: text("category"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Activity: one exercise assigned to a patient on one date, on a
// specific Plan of Care. `name`/`details` are COPIES made at assignment
// time (editable afterwards), so editing the library never rewrites what
// a patient was told. `exercise_id` is only for traceability.
// `due_date` is a calendar day (no time) in the patient's local day.
// "Due today / upcoming / missed" is computed, never stored.
export const activities = pgTable(
  "activity",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planOfCareId: uuid("plan_of_care_id")
      .notNull()
      .references(() => plansOfCare.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id").references(() => exercises.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    details: text("details"),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    assignedByUserId: uuid("assigned_by_user_id")
      .notNull()
      .references(() => users.id),
    status: activityStatusEnum("status").notNull().default("assigned"),
    completedAt: timestamp("completed_at"),
    // Written by the patient on completion (Part 6, nice to have).
    discomfortLevel: integer("discomfort_level"), // 0-10, app-validated
    patientNote: text("patient_note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("activity_plan_due_idx").on(t.planOfCareId, t.dueDate)]
);

export const exercisesRelations = relations(exercises, ({ one }) => ({
  physician: one(users, {
    fields: [exercises.physicianUserId],
    references: [users.id],
  }),
}));

export const activitiesRelations = relations(activities, ({ one }) => ({
  planOfCare: one(plansOfCare, {
    fields: [activities.planOfCareId],
    references: [plansOfCare.id],
  }),
  exercise: one(exercises, {
    fields: [activities.exerciseId],
    references: [exercises.id],
  }),
  assignedBy: one(users, {
    fields: [activities.assignedByUserId],
    references: [users.id],
  }),
}));
