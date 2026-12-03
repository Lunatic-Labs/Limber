import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DETAILS_MAX_LENGTH,
  EXERCISE_CATEGORIES,
  MAX_DATES_PER_ASSIGNMENT,
  MAX_ACTIVITIES_PER_ASSIGNMENT,
  MAX_ROWS_PER_ASSIGNMENT,
  NAME_MAX_LENGTH,
  activityTimelineState,
  addDays,
  canPatientCompleteActivity,
  groupActivitiesByDay,
  parseTimelineQuery,
  resolveToday,
  relativeDayLabel,
  earliestLocalDay,
  generateDates,
  NOTE_MAX_LENGTH,
  filterExercises,
  formatBadgeCount,
  validateFeedback,
  canPhysicianEditActivity,
  localDay,
  validateActivityUpdate,
  validateAssignment,
  validateExerciseInput,
} from "../lib/activities-shared";

const TODAY = "2026-12-03";
const EX_ID = "0b7c3f3e-2d6a-4a53-9d0a-6a1f3d7f2c11";

// ── Exercise library input ──────────────────────────────────────────

test("exercise: accepts a minimal exercise and trims", () => {
  const r = validateExerciseInput({ name: "  Heel slides ", details: "  Slide your heel. " });
  assert.ok(r.ok);
  assert.equal(r.value.name, "Heel slides");
  assert.equal(r.value.details, "Slide your heel.");
  assert.equal(r.value.category, null);
});

test("exercise: name is required", () => {
  for (const name of ["", "   ", 5, null, undefined]) {
    assert.equal(validateExerciseInput({ name }).ok, false, String(name));
  }
});

test("exercise: name and details length limits", () => {
  assert.ok(validateExerciseInput({ name: "a".repeat(NAME_MAX_LENGTH) }).ok);
  assert.equal(validateExerciseInput({ name: "a".repeat(NAME_MAX_LENGTH + 1) }).ok, false);
  assert.ok(validateExerciseInput({ name: "x", details: "a".repeat(DETAILS_MAX_LENGTH) }).ok);
  assert.equal(
    validateExerciseInput({ name: "x", details: "a".repeat(DETAILS_MAX_LENGTH + 1) }).ok,
    false
  );
});

test("exercise: empty/missing details become null; non-string details rejected", () => {
  for (const details of [undefined, null, "", "   "]) {
    const r = validateExerciseInput({ name: "x", details });
    assert.ok(r.ok);
    assert.equal(r.value.details, null);
  }
  assert.equal(validateExerciseInput({ name: "x", details: 5 }).ok, false);
});

test("exercise: category must be one of the known categories when given", () => {
  for (const category of EXERCISE_CATEGORIES) {
    const r = validateExerciseInput({ name: "x", category });
    assert.ok(r.ok);
    assert.equal(r.value.category, category);
  }
  for (const category of [undefined, null, ""]) {
    const r = validateExerciseInput({ name: "x", category });
    assert.ok(r.ok);
    assert.equal(r.value.category, null);
  }
  assert.equal(validateExerciseInput({ name: "x", category: "Elbows" }).ok, false);
  assert.equal(validateExerciseInput({ name: "x", category: 3 }).ok, false);
});

test("exercise: non-object bodies are rejected", () => {
  for (const raw of [null, undefined, "x", 5, []]) {
    assert.equal(validateExerciseInput(raw).ok, false);
  }
});

// ── Assign flow input ───────────────────────────────────────────────

const assign = (over: Record<string, unknown> = {}) => ({
  activities: [{ exerciseId: EX_ID, name: "Heel slides", details: "3 x 10" }],
  dates: ["2026-12-04"],
  ...over,
});

test("assignment: accepts valid input and produces exercises x dates rows", () => {
  const r = validateAssignment(
    assign({
      activities: [
        { exerciseId: EX_ID, name: "Heel slides", details: "3 x 10" },
        { name: "One-off stretch" },
      ],
      dates: ["2026-12-06", "2026-12-04", "2026-12-05"],
    }),
    TODAY
  );
  assert.ok(r.ok);
  assert.equal(r.value.rows.length, 6);
  // one-off has no exercise id and null details
  const oneOff = r.value.rows.find((x) => x.name === "One-off stretch");
  assert.ok(oneOff);
  assert.equal(oneOff.exerciseId, null);
  assert.equal(oneOff.details, null);
});

test("assignment: dates are de-duplicated and sorted", () => {
  const r = validateAssignment(assign({ dates: ["2026-12-05", "2026-12-04", "2026-12-05"] }), TODAY);
  assert.ok(r.ok);
  assert.deepEqual(r.value.dates, ["2026-12-04", "2026-12-05"]);
  assert.equal(r.value.rows.length, 2);
});

test("assignment: today is allowed, past dates are rejected", () => {
  assert.ok(validateAssignment(assign({ dates: [TODAY] }), TODAY).ok);
  assert.equal(validateAssignment(assign({ dates: ["2026-12-02"] }), TODAY).ok, false);
  assert.equal(validateAssignment(assign({ dates: ["2026-12-04", "2025-01-01"] }), TODAY).ok, false);
});

test("assignment: malformed or impossible dates are rejected", () => {
  for (const d of ["12/04/2026", "2026-13-01", "2026-02-30", "2026-1-5", "", 5, null]) {
    assert.equal(validateAssignment(assign({ dates: [d] }), TODAY).ok, false, String(d));
  }
});

test("assignment: needs at least one activity and one date", () => {
  assert.equal(validateAssignment(assign({ activities: [] }), TODAY).ok, false);
  assert.equal(validateAssignment(assign({ dates: [] }), TODAY).ok, false);
  assert.equal(validateAssignment(assign({ activities: undefined }), TODAY).ok, false);
  assert.equal(validateAssignment(assign({ dates: "2026-12-04" }), TODAY).ok, false);
});

test("assignment: each activity needs a valid name/details, and a valid exerciseId if given", () => {
  assert.equal(validateAssignment(assign({ activities: [{ name: "" }] }), TODAY).ok, false);
  assert.equal(
    validateAssignment(assign({ activities: [{ name: "a".repeat(NAME_MAX_LENGTH + 1) }] }), TODAY).ok,
    false
  );
  assert.equal(
    validateAssignment(
      assign({ activities: [{ name: "x", details: "a".repeat(DETAILS_MAX_LENGTH + 1) }] }),
      TODAY
    ).ok,
    false
  );
  assert.equal(
    validateAssignment(assign({ activities: [{ name: "x", exerciseId: "not-a-uuid" }] }), TODAY).ok,
    false
  );
  assert.equal(validateAssignment(assign({ activities: ["x"] }), TODAY).ok, false);
});

test("assignment: size limits (activities, dates, total rows)", () => {
  const acts = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Ex ${i}` }));
  const dates = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      const d = new Date(Date.UTC(2027, 0, 1 + i));
      return d.toISOString().slice(0, 10);
    });

  assert.ok(
    validateAssignment({ activities: acts(MAX_ACTIVITIES_PER_ASSIGNMENT), dates: dates(1) }, TODAY).ok
  );
  assert.equal(
    validateAssignment({ activities: acts(MAX_ACTIVITIES_PER_ASSIGNMENT + 1), dates: dates(1) }, TODAY).ok,
    false
  );
  assert.ok(validateAssignment({ activities: acts(1), dates: dates(MAX_DATES_PER_ASSIGNMENT) }, TODAY).ok);
  assert.equal(
    validateAssignment({ activities: acts(1), dates: dates(MAX_DATES_PER_ASSIGNMENT + 1) }, TODAY).ok,
    false
  );
  // 10 x 31 = 310 > the 100 row cap
  assert.equal(MAX_ROWS_PER_ASSIGNMENT, 100);
  assert.equal(
    validateAssignment(
      { activities: acts(MAX_ACTIVITIES_PER_ASSIGNMENT), dates: dates(MAX_DATES_PER_ASSIGNMENT) },
      TODAY
    ).ok,
    false
  );
  assert.ok(validateAssignment({ activities: acts(10), dates: dates(10) }, TODAY).ok);
});

test("assignment: non-object bodies are rejected", () => {
  for (const raw of [null, undefined, "x", 5, []]) {
    assert.equal(validateAssignment(raw, TODAY).ok, false);
  }
});

// ── Editing an existing activity ────────────────────────────────────

test("update: accepts name, details and a future/today due date", () => {
  const r = validateActivityUpdate(
    { name: " Heel slides ", details: "  4 x 10 ", dueDate: "2026-12-08" },
    TODAY
  );
  assert.ok(r.ok);
  assert.equal(r.value.name, "Heel slides");
  assert.equal(r.value.details, "4 x 10");
  assert.equal(r.value.dueDate, "2026-12-08");
  assert.ok(validateActivityUpdate({ name: "x", dueDate: TODAY }, TODAY).ok);
});

test("update: due date can't move into the past; omitted means unchanged", () => {
  assert.equal(validateActivityUpdate({ name: "x", dueDate: "2026-12-02" }, TODAY).ok, false);
  const r = validateActivityUpdate({ name: "x" }, TODAY);
  assert.ok(r.ok);
  assert.equal(r.value.dueDate, undefined);
});

test("update: rejects bad name, details, date", () => {
  assert.equal(validateActivityUpdate({ name: "" }, TODAY).ok, false);
  assert.equal(validateActivityUpdate({ name: "x", details: 5 }, TODAY).ok, false);
  assert.equal(validateActivityUpdate({ name: "x", dueDate: "nope" }, TODAY).ok, false);
  assert.equal(validateActivityUpdate(null, TODAY).ok, false);
});

// ── localDay (patient's calendar day) ───────────────────────────────

test("localDay: the same instant is a different day in different timezones", () => {
  const instant = new Date("2026-12-04T03:30:00Z");
  assert.equal(localDay(instant, "UTC"), "2026-12-04");
  assert.equal(localDay(instant, "America/Chicago"), "2026-12-03");
  assert.equal(localDay(instant, "Asia/Tokyo"), "2026-12-04");
});

test("localDay: just before/after local midnight", () => {
  // Chicago is UTC-6 in December
  assert.equal(localDay(new Date("2026-12-04T05:59:59Z"), "America/Chicago"), "2026-12-03");
  assert.equal(localDay(new Date("2026-12-04T06:00:00Z"), "America/Chicago"), "2026-12-04");
});

test("localDay: invalid timezone throws a clear error", () => {
  assert.throws(() => localDay(new Date(), "Mars/Olympus"));
});

// ── Timeline state ──────────────────────────────────────────────────

test("state: due today / upcoming / missed for assigned activities", () => {
  assert.equal(activityTimelineState("2026-12-03", "assigned", "active", TODAY), "due-today");
  assert.equal(activityTimelineState("2026-12-04", "assigned", "active", TODAY), "upcoming");
  assert.equal(activityTimelineState("2027-06-01", "assigned", "active", TODAY), "upcoming");
  assert.equal(activityTimelineState("2026-12-02", "assigned", "active", TODAY), "missed");
  assert.equal(activityTimelineState("2020-01-01", "assigned", "active", TODAY), "missed");
});

test("state: completed wins over date, for past, today and future", () => {
  for (const due of ["2026-12-02", "2026-12-03", "2026-12-04"]) {
    assert.equal(activityTimelineState(due, "completed", "active", TODAY), "completed", due);
  }
});

test("state: archived plan wins over everything (greyed, view only)", () => {
  for (const due of ["2026-12-02", "2026-12-03", "2026-12-04"]) {
    for (const status of ["assigned", "completed"] as const) {
      assert.equal(activityTimelineState(due, status, "archived", TODAY), "archived");
    }
  }
});

test("state: a 'completed' plan (not archived) behaves like an active one", () => {
  assert.equal(activityTimelineState("2026-12-02", "assigned", "completed", TODAY), "missed");
  assert.equal(activityTimelineState("2026-12-03", "assigned", "completed", TODAY), "due-today");
});

// ── Permissions ─────────────────────────────────────────────────────

test("patient can complete/undo unless the plan is archived (missed is allowed)", () => {
  assert.equal(canPatientCompleteActivity("active"), true);
  assert.equal(canPatientCompleteActivity("completed"), true);
  assert.equal(canPatientCompleteActivity("archived"), false);
});

test("physician can edit only today-or-later activities on non-archived plans", () => {
  assert.equal(canPhysicianEditActivity("2026-12-03", "active", TODAY), true);
  assert.equal(canPhysicianEditActivity("2026-12-10", "active", TODAY), true);
  assert.equal(canPhysicianEditActivity("2026-12-02", "active", TODAY), false);
  assert.equal(canPhysicianEditActivity("2026-12-10", "archived", TODAY), false);
  assert.equal(canPhysicianEditActivity("2026-12-02", "archived", TODAY), false);
});

// ── Library filtering ───────────────────────────────────────────────

const LIB = [
  { id: "1", name: "Heel slides", details: "Slide your heel toward you.", category: "Knee & thigh" },
  { id: "2", name: "Chin tucks", details: "Draw your chin back.", category: "Neck" },
  { id: "3", name: "bridge", details: "Lift your hips. Works the glutes.", category: "Core & spine" },
  { id: "4", name: "Ankle pumps", details: null, category: null },
];

test("filter: no filters returns everything sorted by name (case-insensitive)", () => {
  assert.deepEqual(filterExercises(LIB, {}).map((e) => e.id), ["4", "3", "2", "1"]);
});

test("filter: by category; null/empty/'all' means no category filter", () => {
  assert.deepEqual(filterExercises(LIB, { category: "Neck" }).map((e) => e.id), ["2"]);
  for (const category of [null, "", "all", undefined]) {
    assert.equal(filterExercises(LIB, { category }).length, 4);
  }
  assert.deepEqual(filterExercises(LIB, { category: "Hip & pelvis" }), []);
});

test("filter: 'uncategorized' finds exercises with no category", () => {
  assert.deepEqual(filterExercises(LIB, { category: "uncategorized" }).map((e) => e.id), ["4"]);
});

test("filter: text query matches name or details, case-insensitive, trimmed", () => {
  assert.deepEqual(filterExercises(LIB, { query: "  HEEL " }).map((e) => e.id), ["1"]);
  assert.deepEqual(filterExercises(LIB, { query: "glutes" }).map((e) => e.id), ["3"]);
  assert.deepEqual(filterExercises(LIB, { query: "zzz" }), []);
  assert.equal(filterExercises(LIB, { query: "   " }).length, 4);
});

test("filter: category and query combine, and the input is not mutated", () => {
  const copy = JSON.parse(JSON.stringify(LIB));
  assert.deepEqual(filterExercises(LIB, { category: "Neck", query: "heel" }), []);
  assert.deepEqual(filterExercises(LIB, { category: "Knee & thigh", query: "heel" }).map((e) => e.id), ["1"]);
  assert.deepEqual(LIB, copy);
});

// ── Date series (assign form shortcut) ──────────────────────────────

test("generateDates: every N days, count times, starting on the start day", () => {
  assert.deepEqual(generateDates("2026-12-04", 2, 4), [
    "2026-12-04", "2026-12-06", "2026-12-08", "2026-12-10",
  ]);
  assert.deepEqual(generateDates("2026-12-04", 1, 1), ["2026-12-04"]);
});

test("generateDates: crosses month/year boundaries and leap days", () => {
  assert.deepEqual(generateDates("2026-12-30", 2, 3), ["2026-12-30", "2027-01-01", "2027-01-03"]);
  assert.deepEqual(generateDates("2028-02-28", 1, 3), ["2028-02-28", "2028-02-29", "2028-03-01"]);
});

test("generateDates: invalid input returns null", () => {
  assert.equal(generateDates("nope", 2, 3), null);
  assert.equal(generateDates("2026-02-30", 2, 3), null);
  for (const n of [0, -1, 1.5, 31, NaN]) assert.equal(generateDates("2026-12-04", n, 3), null, `every ${n}`);
  for (const c of [0, -1, 2.5, MAX_DATES_PER_ASSIGNMENT + 1]) {
    assert.equal(generateDates("2026-12-04", 2, c), null, `count ${c}`);
  }
  assert.equal(generateDates("2026-12-04", 1, MAX_DATES_PER_ASSIGNMENT)?.length, MAX_DATES_PER_ASSIGNMENT);
});

// ── Server-side cutoff for "past" ───────────────────────────────────

test("earliestLocalDay: the earliest calendar day that exists anywhere right now", () => {
  assert.equal(earliestLocalDay(new Date("2026-12-03T10:00:00Z")), "2026-12-02");
  assert.equal(earliestLocalDay(new Date("2026-12-03T12:00:00Z")), "2026-12-03");
  assert.equal(earliestLocalDay(new Date("2027-01-01T05:00:00Z")), "2026-12-31");
});

// ── Timeline window / grouping ──────────────────────────────────────

test("addDays: moves a calendar day forward/back across boundaries", () => {
  assert.equal(addDays("2026-12-03", 1), "2026-12-04");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2026-12-03", 0), "2026-12-03");
});

const NOW = new Date("2026-12-04T03:30:00Z"); // Dec 3 evening in Chicago, Dec 4 in UTC

test("timeline query: today comes from the patient's timezone; default window is 14 days back, 30 ahead", () => {
  const r = parseTimelineQuery({ tz: "America/Chicago" }, NOW);
  assert.ok(r.ok);
  assert.equal(r.value.today, "2026-12-03");
  assert.equal(r.value.from, "2026-11-19");
  assert.equal(r.value.to, "2027-01-02");
  const utc = parseTimelineQuery({ tz: "UTC" }, NOW);
  assert.ok(utc.ok);
  assert.equal(utc.value.today, "2026-12-04");
});

test("timeline query: missing timezone falls back to UTC; empty strings count as missing", () => {
  for (const tz of [undefined, null, ""]) {
    const r = parseTimelineQuery({ tz }, NOW);
    assert.ok(r.ok);
    assert.equal(r.value.today, "2026-12-04");
  }
});

test("timeline query: invalid timezone, dates, reversed or oversized windows are rejected", () => {
  assert.equal(parseTimelineQuery({ tz: "Mars/Olympus" }, NOW).ok, false);
  assert.equal(parseTimelineQuery({ tz: "UTC", from: "nope" }, NOW).ok, false);
  assert.equal(parseTimelineQuery({ tz: "UTC", to: "2026-02-30" }, NOW).ok, false);
  assert.equal(parseTimelineQuery({ tz: "UTC", from: "2026-12-10", to: "2026-12-01" }, NOW).ok, false);
  assert.equal(parseTimelineQuery({ tz: "UTC", from: "2020-01-01", to: "2026-12-01" }, NOW).ok, false);
});

test("timeline query: explicit from/to are used as given; one-sided uses the default for the other", () => {
  const both = parseTimelineQuery({ tz: "UTC", from: "2026-11-01", to: "2026-11-30" }, NOW);
  assert.ok(both.ok);
  assert.equal(both.value.from, "2026-11-01");
  assert.equal(both.value.to, "2026-11-30");
  const fromOnly = parseTimelineQuery({ tz: "UTC", from: "2026-10-01" }, NOW);
  assert.ok(fromOnly.ok);
  assert.equal(fromOnly.value.to, "2027-01-03");
});

test("groupActivitiesByDay: ascending days, items by name within a day, input untouched", () => {
  const items = [
    { id: 1, dueDate: "2026-12-05", name: "B" },
    { id: 2, dueDate: "2026-12-03", name: "Z" },
    { id: 3, dueDate: "2026-12-05", name: "a" },
    { id: 4, dueDate: "2026-12-03", name: "M" },
  ];
  const copy = JSON.parse(JSON.stringify(items));
  const groups = groupActivitiesByDay(items);
  assert.deepEqual(groups.map((g) => g.day), ["2026-12-03", "2026-12-05"]);
  assert.deepEqual(groups[0].items.map((i) => i.id), [4, 2]);
  assert.deepEqual(groups[1].items.map((i) => i.id), [3, 1]);
  assert.deepEqual(items, copy);
  assert.deepEqual(groupActivitiesByDay([]), []);
});

test("relativeDayLabel: Today/Tomorrow/Yesterday, otherwise null", () => {
  assert.equal(relativeDayLabel("2026-12-03", "2026-12-03"), "Today");
  assert.equal(relativeDayLabel("2026-12-04", "2026-12-03"), "Tomorrow");
  assert.equal(relativeDayLabel("2026-12-02", "2026-12-03"), "Yesterday");
  assert.equal(relativeDayLabel("2026-12-10", "2026-12-03"), null);
  assert.equal(relativeDayLabel("2027-01-01", "2026-12-31"), "Tomorrow");
});

// ── resolveToday (physician edit/delete rules use the browser's day) ─

test("resolveToday: the day in the given timezone; missing/empty falls back to UTC", () => {
  const now = new Date("2026-12-04T03:30:00Z");
  const chi = resolveToday("America/Chicago", now);
  assert.ok(chi.ok);
  assert.equal(chi.value, "2026-12-03");
  for (const tz of [undefined, null, ""]) {
    const r = resolveToday(tz, now);
    assert.ok(r.ok);
    assert.equal(r.value, "2026-12-04");
  }
});

test("resolveToday: invalid timezone is an error", () => {
  assert.equal(resolveToday("Mars/Olympus", new Date()).ok, false);
});

// ── Patient feedback (discomfort + note) ────────────────────────────

test("feedback: accepts discomfort 0-10 and a trimmed note", () => {
  for (const level of [0, 1, 5, 10]) {
    const r = validateFeedback({ discomfortLevel: level });
    assert.ok(r.ok, String(level));
    assert.equal(r.value.discomfortLevel, level);
  }
  const r = validateFeedback({ discomfortLevel: 4, patientNote: "  Knee felt tight.  " });
  assert.ok(r.ok);
  assert.equal(r.value.patientNote, "Knee felt tight.");
});

test("feedback: discomfort must be a whole number from 0 to 10", () => {
  for (const level of [-1, 11, 2.5, NaN, "5", true, {}]) {
    assert.equal(validateFeedback({ discomfortLevel: level }).ok, false, String(level));
  }
});

test("feedback: omitted fields are left unchanged, null/empty clears them", () => {
  const none = validateFeedback({});
  assert.ok(none.ok);
  assert.equal("discomfortLevel" in none.value, false);
  assert.equal("patientNote" in none.value, false);

  const cleared = validateFeedback({ discomfortLevel: null, patientNote: "   " });
  assert.ok(cleared.ok);
  assert.equal(cleared.value.discomfortLevel, null);
  assert.equal(cleared.value.patientNote, null);
  const nullNote = validateFeedback({ patientNote: null });
  assert.ok(nullNote.ok);
  assert.equal(nullNote.value.patientNote, null);
});

test("feedback: note length limit and type", () => {
  assert.ok(validateFeedback({ patientNote: "a".repeat(NOTE_MAX_LENGTH) }).ok);
  assert.equal(validateFeedback({ patientNote: "a".repeat(NOTE_MAX_LENGTH + 1) }).ok, false);
  assert.equal(validateFeedback({ patientNote: 5 }).ok, false);
});

test("feedback: non-object bodies are rejected", () => {
  for (const raw of [null, undefined, "x", 5, []]) {
    assert.equal(validateFeedback(raw).ok, false);
  }
});

// ── Nav badge ───────────────────────────────────────────────────────

test("formatBadgeCount: hidden at zero/invalid, capped at 9+", () => {
  assert.equal(formatBadgeCount(0), null);
  assert.equal(formatBadgeCount(-3), null);
  assert.equal(formatBadgeCount(NaN), null);
  assert.equal(formatBadgeCount(1), "1");
  assert.equal(formatBadgeCount(9), "9");
  assert.equal(formatBadgeCount(10), "9+");
  assert.equal(formatBadgeCount(250), "9+");
});

test("physician edit: a former physician can't edit even a future activity on an active plan", () => {
  assert.equal(canPhysicianEditActivity("2026-12-10", "active", TODAY, false), false);
  assert.equal(canPhysicianEditActivity("2026-12-10", "active", TODAY, true), true);
});

test("cursor: round-trips, rejects garbage, and paginates", async () => {
  const m = await import("../lib/activities-shared");
  const c = { dueDate: "2026-12-03", name: "Squat | deep", id: "123e4567-e89b-12d3-a456-426614174000" };
  const d = m.decodeActivityCursor(m.encodeActivityCursor(c));
  assert.ok(d.ok);
  assert.deepEqual(d.value, c);
  assert.deepEqual(m.decodeActivityCursor(null), { ok: true, value: null });
  for (const bad of ["x", "e30", Buffer.from('["nope","a","b"]').toString("base64url")]) {
    assert.equal(m.decodeActivityCursor(bad).ok, false, bad);
  }
  const rows = Array.from({ length: 6 }, (_, i) => ({ ...c, name: `n${i}` }));
  const p = m.paginateActivities(rows, 5);
  assert.equal(p.page.length, 5);
  assert.ok(p.nextCursor);
  assert.equal(m.paginateActivities(rows.slice(0, 5), 5).nextCursor, null);
  assert.equal(m.parsePageSize("9999"), m.ACTIVITY_PAGE_SIZE_MAX);
  assert.equal(m.parsePageSize("abc"), m.ACTIVITY_PAGE_SIZE);
});
