import { NextResponse } from "next/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities, exercises, plansOfCare } from "@/db/schema";
import { getPlanForUser } from "@/lib/chat";
import {
  decodeActivityCursor,
  earliestLocalDay,
  paginateActivities,
  parsePageSize,
  resolveToday,
  validateAssignment,
} from "@/lib/activities-shared";
import {
  afterActivityCursor,
  isCurrentPhysicianOf,
  physicianCanWritePlan,
  timelineColumns,
} from "@/lib/activities";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/plans/:id/activities
//   { activities: [{ exerciseId?, name, details? }], dates: ["YYYY-MM-DD", ...] }
// Only the plan's physician while they are also the patient's CURRENT
// physician, and only while the plan isn't archived.
// Creates one activity per activity x date in a single INSERT (all or
// nothing). Name/details are stored as copies, so later library edits never
// change what the patient was assigned. Nothing is posted to the chat.
export async function POST(req: Request, { params }: Ctx) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const plan = await getPlanForUser(id, session.user.id);
  if (!plan) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (session.user.role !== "physician" || plan.physicianUserId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const notWritable = () =>
    NextResponse.json(
      {
        error:
          plan.status === "archived"
            ? "This plan of care is archived, so activities can't be assigned."
            : "This patient is no longer assigned to you, so activities can't be assigned.",
      },
      { status: 409 }
    );
  if (plan.status === "archived" || !(await isCurrentPhysicianOf(plan.patientUserId, session.user.id))) {
    return notWritable();
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  // The patient's timezone isn't known here, so only reject dates that are
  // already past everywhere on Earth.
  const parsed = validateAssignment(body, earliestLocalDay(new Date()));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { rows } = parsed.value;

  // Any library exercise referenced must be one of this physician's own.
  const exerciseIds = [...new Set(rows.map((r) => r.exerciseId).filter((x): x is string => !!x))];
  if (exerciseIds.length > 0) {
    const owned = await db
      .select({ id: exercises.id })
      .from(exercises)
      .where(
        and(inArray(exercises.id, exerciseIds), eq(exercises.physicianUserId, session.user.id))
      );
    if (owned.length !== exerciseIds.length) {
      return NextResponse.json(
        { error: "One of those exercises isn't in your library." },
        { status: 400 }
      );
    }
  }

  // One INSERT ... SELECT whose WHERE re-checks, atomically, that the plan
  // is still unarchived and still this physician's current patient. If an
  // archive/reassignment landed since the check above, nothing is inserted.
  const payload = JSON.stringify(
    rows.map((r) => ({
      exerciseId: r.exerciseId ?? null,
      name: r.name,
      details: r.details ?? null,
      dueDate: r.dueDate,
    }))
  );
  const result = await db.execute(sql`
    insert into ${activities}
      (plan_of_care_id, exercise_id, name, details, due_date, assigned_by_user_id)
    select ${plan.id}::uuid, r."exerciseId", r.name, r.details, r."dueDate", ${session.user.id}::uuid
    from jsonb_to_recordset(${payload}::jsonb)
      as r("exerciseId" uuid, name text, details text, "dueDate" date)
    where ${physicianCanWritePlan(sql`${plan.id}::uuid`, session.user.id)}
    returning id, name, due_date as "dueDate"
  `);
  const created = result.rows as { id: string; name: string; dueDate: string }[];
  if (created.length === 0) return notWritable();

  return NextResponse.json({ created }, { status: 201 });
}

// GET /api/plans/:id/activities?tz=<IANA zone>&limit=<n>&after=<cursor>
// The plan's physician (current or former: history stays readable) sees
// every activity on the plan (status included), a page at a time ordered by
// (due date, name, id). `nextCursor` is null on the last page. `canManage`
// says whether they may still assign/edit (current physician).
// `today` is the physician's own calendar day (from their browser), which
// decides what is "missed" and what can still be edited.
export async function GET(req: Request, { params }: Ctx) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const plan = await getPlanForUser(id, session.user.id);
  if (!plan) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (session.user.role !== "physician" || plan.physicianUserId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const today = resolveToday(new URL(req.url).searchParams.get("tz"), new Date());
  if (!today.ok) {
    return NextResponse.json({ error: today.error }, { status: 400 });
  }

  const sp = new URL(req.url).searchParams;
  const cursor = decodeActivityCursor(sp.get("after"));
  if (!cursor.ok) {
    return NextResponse.json({ error: cursor.error }, { status: 400 });
  }
  const pageSize = parsePageSize(sp.get("limit"));

  const rows = await db
    .select(timelineColumns)
    .from(activities)
    .innerJoin(plansOfCare, eq(activities.planOfCareId, plansOfCare.id))
    .where(
      and(
        eq(activities.planOfCareId, plan.id),
        cursor.value ? afterActivityCursor(cursor.value) : undefined
      )
    )
    .orderBy(asc(activities.dueDate), asc(activities.name), asc(activities.id))
    .limit(pageSize + 1);
  const { page, nextCursor } = paginateActivities(rows, pageSize);
  const canManage = await isCurrentPhysicianOf(plan.patientUserId, session.user.id);

  return NextResponse.json({
    today: today.value,
    planStatus: plan.status,
    canManage,
    nextCursor,
    activities: page.map((r) => ({
      ...r,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    })),
  });
}
