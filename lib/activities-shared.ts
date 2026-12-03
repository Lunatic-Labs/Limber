// Pure rules for Activities (no DB access, unit tested): input validation
// for the exercise library, assigning and editing activities, the
// timeline state of an activity, and who may edit/complete it.
// See activities.md for the spec.
//
// Dates are plain "YYYY-MM-DD" strings (a calendar day, no time). "Today"
// is always passed in as the patient's local day (see `localDay`).

import type { PlanStatus } from "./plans-shared";

export const NAME_MAX_LENGTH = 120;
export const DETAILS_MAX_LENGTH = 2000;
export const MAX_ACTIVITIES_PER_ASSIGNMENT = 10;
export const MAX_DATES_PER_ASSIGNMENT = 31;
export const MAX_ROWS_PER_ASSIGNMENT = 100;

export const EXERCISE_CATEGORIES = [
  "Neck",
  "Shoulder & scapula",
  "Elbow, wrist & hand",
  "Core & spine",
  "Hip & pelvis",
  "Knee & thigh",
  "Ankle & foot",
  "Balance, gait & functional",
  "Stretching & mobility",
  "Neuro, vestibular & breathing",
] as const;

export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];
export type ActivityStatus = "assigned" | "completed";
export type ActivityTimelineState =
  | "due-today"
  | "upcoming"
  | "missed"
  | "completed"
  | "archived";

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// True only for a real calendar day in "YYYY-MM-DD" form.
export function isValidDay(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = DAY_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === mo - 1 &&
    date.getUTCDate() === d
  );
}

// The calendar day ("YYYY-MM-DD") of an instant in a given IANA timezone.
// Throws RangeError for an unknown timezone.
export function localDay(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function isObject(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}

function requiredName(value: unknown): Result<string> {
  if (typeof value !== "string" || value.trim().length === 0) {
    return { ok: false, error: "Enter a name." };
  }
  if (value.trim().length > NAME_MAX_LENGTH) {
    return { ok: false, error: `The name is too long (max ${NAME_MAX_LENGTH} characters).` };
  }
  return { ok: true, value: value.trim() };
}

function optionalDetails(value: unknown): Result<string | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "Invalid details." };
  if (value.trim().length > DETAILS_MAX_LENGTH) {
    return {
      ok: false,
      error: `The details are too long (max ${DETAILS_MAX_LENGTH} characters).`,
    };
  }
  return { ok: true, value: value.trim() || null };
}

// ── Exercise library ────────────────────────────────────────────────

export type ExerciseInput = {
  name: string;
  details: string | null;
  category: ExerciseCategory | null;
};

export function validateExerciseInput(raw: unknown): Result<ExerciseInput> {
  if (!isObject(raw)) return { ok: false, error: "Invalid request." };

  const name = requiredName(raw.name);
  if (!name.ok) return name;
  const details = optionalDetails(raw.details);
  if (!details.ok) return details;

  let category: ExerciseCategory | null = null;
  const c = raw.category;
  if (c !== undefined && c !== null && c !== "") {
    if (typeof c !== "string" || !(EXERCISE_CATEGORIES as readonly string[]).includes(c)) {
      return { ok: false, error: "Choose a valid category." };
    }
    category = c as ExerciseCategory;
  }

  return { ok: true, value: { name: name.value, details: details.value, category } };
}

// ── Assigning ───────────────────────────────────────────────────────

// One row to insert: an activity on one date. Name/details are copies
// (the physician may have edited them after picking from the library).
export type AssignmentRow = {
  exerciseId: string | null;
  name: string;
  details: string | null;
  dueDate: string;
};

export type Assignment = {
  dates: string[]; // de-duplicated, ascending
  rows: AssignmentRow[]; // activities x dates
};

export function validateAssignment(raw: unknown, today: string): Result<Assignment> {
  if (!isObject(raw)) return { ok: false, error: "Invalid request." };

  const { activities, dates } = raw;
  if (!Array.isArray(activities) || activities.length === 0) {
    return { ok: false, error: "Choose at least one activity." };
  }
  if (activities.length > MAX_ACTIVITIES_PER_ASSIGNMENT) {
    return {
      ok: false,
      error: `Assign at most ${MAX_ACTIVITIES_PER_ASSIGNMENT} activities at a time.`,
    };
  }
  if (!Array.isArray(dates) || dates.length === 0) {
    return { ok: false, error: "Choose at least one date." };
  }

  const parsedDates = new Set<string>();
  for (const d of dates) {
    if (!isValidDay(d)) return { ok: false, error: "Enter valid dates." };
    if (d < today) return { ok: false, error: "Dates can't be in the past." };
    parsedDates.add(d);
  }
  const sortedDates = [...parsedDates].sort();
  if (sortedDates.length > MAX_DATES_PER_ASSIGNMENT) {
    return {
      ok: false,
      error: `Choose at most ${MAX_DATES_PER_ASSIGNMENT} dates at a time.`,
    };
  }

  const items: { exerciseId: string | null; name: string; details: string | null }[] = [];
  for (const a of activities) {
    if (!isObject(a)) return { ok: false, error: "Invalid activity." };
    const name = requiredName(a.name);
    if (!name.ok) return name;
    const details = optionalDetails(a.details);
    if (!details.ok) return details;
    let exerciseId: string | null = null;
    if (a.exerciseId !== undefined && a.exerciseId !== null) {
      if (typeof a.exerciseId !== "string" || !UUID_RE.test(a.exerciseId)) {
        return { ok: false, error: "Invalid exercise." };
      }
      exerciseId = a.exerciseId;
    }
    items.push({ exerciseId, name: name.value, details: details.value });
  }

  if (items.length * sortedDates.length > MAX_ROWS_PER_ASSIGNMENT) {
    return {
      ok: false,
      error: `That would create more than ${MAX_ROWS_PER_ASSIGNMENT} activities at once. Choose fewer activities or dates.`,
    };
  }

  const rows = sortedDates.flatMap((dueDate) =>
    items.map((item) => ({ ...item, dueDate }))
  );
  return { ok: true, value: { dates: sortedDates, rows } };
}

// ── Editing ─────────────────────────────────────────────────────────

export type ActivityUpdate = {
  name: string;
  details: string | null;
  dueDate?: string; // omitted = leave unchanged
};

export function validateActivityUpdate(raw: unknown, today: string): Result<ActivityUpdate> {
  if (!isObject(raw)) return { ok: false, error: "Invalid request." };

  const name = requiredName(raw.name);
  if (!name.ok) return name;
  const details = optionalDetails(raw.details);
  if (!details.ok) return details;

  let dueDate: string | undefined;
  if (raw.dueDate !== undefined && raw.dueDate !== null && raw.dueDate !== "") {
    if (!isValidDay(raw.dueDate)) return { ok: false, error: "Enter a valid due date." };
    if (raw.dueDate < today) return { ok: false, error: "The due date can't be in the past." };
    dueDate = raw.dueDate;
  }

  return { ok: true, value: { name: name.value, details: details.value, dueDate } };
}

// ── Timeline state & permissions ────────────────────────────────────

// Archived plans win (greyed out, view only); then completed; otherwise
// computed from the due date. Not stored in the DB.
export function activityTimelineState(
  dueDate: string,
  status: ActivityStatus,
  planStatus: PlanStatus,
  today: string
): ActivityTimelineState {
  if (planStatus === "archived") return "archived";
  if (status === "completed") return "completed";
  if (dueDate === today) return "due-today";
  return dueDate > today ? "upcoming" : "missed";
}

// Patients may complete/undo anything on a non-archived plan, including
// missed (past-due) activities.
export function canPatientCompleteActivity(planStatus: PlanStatus): boolean {
  return planStatus !== "archived";
}

// Physicians may edit/delete only today-or-later activities on a
// non-archived plan, and only while they are the patient's CURRENT
// physician (a former physician keeps read access, not write access).
// Past-dated activities are history.
export function canPhysicianEditActivity(
  dueDate: string,
  planStatus: PlanStatus,
  today: string,
  isCurrentPhysician = true
): boolean {
  return isCurrentPhysician && planStatus !== "archived" && dueDate >= today;
}

// ── Cursor pagination ───────────────────────────────────────────────

// Activity lists are ordered by (dueDate, name, id); a cursor is the last
// row's key, base64url-encoded so it is opaque to clients.
export const ACTIVITY_PAGE_SIZE = 200;
export const ACTIVITY_PAGE_SIZE_MAX = 500;

export type ActivityCursor = { dueDate: string; name: string; id: string };

export function encodeActivityCursor(c: ActivityCursor): string {
  return Buffer.from(JSON.stringify([c.dueDate, c.name, c.id])).toString("base64url");
}

export function decodeActivityCursor(raw: string | null | undefined): Result<ActivityCursor | null> {
  if (!raw) return { ok: true, value: null };
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (
      Array.isArray(v) &&
      v.length === 3 &&
      typeof v[0] === "string" &&
      isValidDay(v[0]) &&
      typeof v[1] === "string" &&
      typeof v[2] === "string" &&
      /^[0-9a-f-]{36}$/i.test(v[2])
    ) {
      return { ok: true, value: { dueDate: v[0], name: v[1], id: v[2] } };
    }
  } catch {
    // fall through
  }
  return { ok: false, error: "Invalid cursor." };
}

// `limit` query value -> page size (default 200, 1..500).
export function parsePageSize(raw: string | null | undefined): number {
  const n = Number(raw);
  if (!raw || !Number.isInteger(n) || n < 1) return ACTIVITY_PAGE_SIZE;
  return Math.min(n, ACTIVITY_PAGE_SIZE_MAX);
}

// Rows fetched with limit+1: trims to the page and yields the next cursor.
export function paginateActivities<T extends ActivityCursor>(
  rows: T[],
  pageSize: number
): { page: T[]; nextCursor: string | null } {
  if (rows.length <= pageSize) return { page: rows, nextCursor: null };
  const page = rows.slice(0, pageSize);
  return { page, nextCursor: encodeActivityCursor(page[page.length - 1]) };
}

// ── Library filtering (used by the physician's library page) ────────

export const ALL_CATEGORIES = "all";
export const UNCATEGORIZED = "uncategorized";

// Filter by category ("all"/empty = any, "uncategorized" = none set) and
// a text query (name or details, case-insensitive), sorted by name.
// Returns a new array; the input is not modified.
export function filterExercises<
  T extends { name: string; details: string | null; category: string | null },
>(
  exercises: T[],
  filter: { category?: string | null; query?: string | null }
): T[] {
  const category = filter.category;
  const query = (filter.query ?? "").trim().toLowerCase();
  return exercises
    .filter((e) => {
      if (category && category !== ALL_CATEGORIES) {
        if (category === UNCATEGORIZED ? e.category !== null : e.category !== category) {
          return false;
        }
      }
      if (query) {
        const hay = `${e.name}\n${e.details ?? ""}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

// ── Date helpers for assigning ──────────────────────────────────────

// The earliest calendar day that exists anywhere on Earth right now
// (UTC-12). The server doesn't know the patient's timezone when a physician
// assigns, so it only rejects dates that are past for everyone; the form
// itself blocks the physician's own past days.
export function earliestLocalDay(now: Date): string {
  return localDay(now, "Etc/GMT+12");
}

// "Every N days, K times" starting on `start` (inclusive). Returns null for
// an invalid start, interval (1-30) or count (1-MAX_DATES_PER_ASSIGNMENT).
export function generateDates(start: string, everyDays: number, count: number): string[] | null {
  if (!isValidDay(start)) return null;
  if (!Number.isInteger(everyDays) || everyDays < 1 || everyDays > 30) return null;
  if (!Number.isInteger(count) || count < 1 || count > MAX_DATES_PER_ASSIGNMENT) return null;
  return Array.from({ length: count }, (_, i) => addDays(start, i * everyDays));
}

// ── Patient timeline ────────────────────────────────────────────────

export const DEFAULT_TIMELINE_DAYS_BACK = 14;
export const DEFAULT_TIMELINE_DAYS_AHEAD = 30;
export const MAX_TIMELINE_WINDOW_DAYS = 400;

// Move a "YYYY-MM-DD" day by n days (negative = back). Input must be valid.
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const dayNumber = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

// Query for the patient timeline: the patient's timezone (browser-supplied,
// default UTC) decides what "today" is, and an optional from/to window
// (defaults: 14 days back, 30 ahead of today; at most 400 days wide).
export function parseTimelineQuery(
  q: { tz?: string | null; from?: string | null; to?: string | null },
  now: Date
): Result<{ today: string; from: string; to: string }> {
  const t = resolveToday(q.tz, now);
  if (!t.ok) return t;
  const today = t.value;

  const from = q.from || addDays(today, -DEFAULT_TIMELINE_DAYS_BACK);
  const to = q.to || addDays(today, DEFAULT_TIMELINE_DAYS_AHEAD);
  if (!isValidDay(from) || !isValidDay(to)) {
    return { ok: false, error: "Invalid date range." };
  }
  if (from > to) return { ok: false, error: "Invalid date range." };
  if (dayNumber(to) - dayNumber(from) > MAX_TIMELINE_WINDOW_DAYS) {
    return { ok: false, error: "That date range is too wide." };
  }
  return { ok: true, value: { today, from, to } };
}

// Days ascending; within a day, by name (case-insensitive). Returns new arrays.
export function groupActivitiesByDay<T extends { dueDate: string; name: string }>(
  items: T[]
): { day: string; items: T[] }[] {
  const byDay = new Map<string, T[]>();
  for (const item of items) {
    const list = byDay.get(item.dueDate);
    if (list) list.push(item);
    else byDay.set(item.dueDate, [item]);
  }
  return [...byDay.keys()].sort().map((day) => ({
    day,
    items: byDay
      .get(day)!
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
  }));
}

export function relativeDayLabel(day: string, today: string): "Today" | "Tomorrow" | "Yesterday" | null {
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  if (day === addDays(today, -1)) return "Yesterday";
  return null;
}

// "Today" in a browser-supplied IANA timezone (default UTC).
export function resolveToday(tz: string | null | undefined, now: Date): Result<string> {
  try {
    return { ok: true, value: localDay(now, tz || "UTC") };
  } catch {
    return { ok: false, error: "Invalid timezone." };
  }
}

// ── Patient feedback (nice to have: discomfort + note) ──────────────

export const MAX_DISCOMFORT = 10;
export const NOTE_MAX_LENGTH = 1000;

// A field left out (undefined) means "leave it as it is"; null or an empty
// note clears it.
export type Feedback = { discomfortLevel?: number | null; patientNote?: string | null };

export function validateFeedback(raw: unknown): Result<Feedback> {
  if (!isObject(raw)) return { ok: false, error: "Invalid request." };
  const out: Feedback = {};

  if (raw.discomfortLevel !== undefined) {
    const v = raw.discomfortLevel;
    if (v === null) {
      out.discomfortLevel = null;
    } else if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_DISCOMFORT) {
      out.discomfortLevel = v;
    } else {
      return { ok: false, error: `Discomfort must be a whole number from 0 to ${MAX_DISCOMFORT}.` };
    }
  }

  if (raw.patientNote !== undefined) {
    const v = raw.patientNote;
    if (v === null) {
      out.patientNote = null;
    } else if (typeof v === "string") {
      if (v.trim().length > NOTE_MAX_LENGTH) {
        return { ok: false, error: `The note is too long (max ${NOTE_MAX_LENGTH} characters).` };
      }
      out.patientNote = v.trim() || null;
    } else {
      return { ok: false, error: "Invalid note." };
    }
  }

  return { ok: true, value: out };
}

// ── Nav badge ───────────────────────────────────────────────────────

// Text for the "due today" badge: nothing at zero, "9+" from ten up.
export function formatBadgeCount(n: number): string | null {
  if (!Number.isFinite(n) || n <= 0) return null;
  return n > 9 ? "9+" : String(n);
}
