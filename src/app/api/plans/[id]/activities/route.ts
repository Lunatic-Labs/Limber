import { NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities, exercises, plansOfCare } from "@/db/schema";
import { getPlanForUser } from "@/lib/chat";
import { earliestLocalDay, resolveToday, validateAssignment } from "@/lib/activities-shared";
import { timelineColumns } from "@/lib/activities";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/plans/:id/activities
//   { activities: [{ exerciseId?, name, details? }], dates: ["YYYY-MM-DD", ...] }
// Only the plan's physician, and only while the plan isn't archived.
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
  if (plan.status === "archived") {
    return NextResponse.json(
      { error: "This plan of care is archived, so activities can't be assigned." },
      { status: 409 }
    );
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

  const created = await db
    .insert(activities)
    .values(
      rows.map((r) => ({
        planOfCareId: plan.id,
        exerciseId: r.exerciseId,
        name: r.name,
        details: r.details,
        dueDate: r.dueDate,
        assignedByUserId: session.user.id,
      }))
    )
    .returning({ id: activities.id, name: activities.name, dueDate: activities.dueDate });

  return NextResponse.json({ created }, { status: 201 });
}

// GET /api/plans/:id/activities?tz=<IANA zone>
// The plan's physician sees every activity on the plan (status included).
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

  const rows = await db
    .select(timelineColumns)
    .from(activities)
    .innerJoin(plansOfCare, eq(activities.planOfCareId, plansOfCare.id))
    .where(eq(activities.planOfCareId, plan.id))
    .orderBy(asc(activities.dueDate), asc(activities.name))
    .limit(500);

  return NextResponse.json({
    today: today.value,
    planStatus: plan.status,
    truncated: rows.length === 500,
    activities: rows.map((r) => ({
      ...r,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    })),
  });
}
