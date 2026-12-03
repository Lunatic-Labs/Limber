import { NextResponse } from "next/server";
import { and, eq, gte } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { getActivityForPhysician, physicianCanWritePlan } from "@/lib/activities";
import {
  canPhysicianEditActivity,
  resolveToday,
  validateActivityUpdate,
} from "@/lib/activities-shared";

type Ctx = { params: Promise<{ id: string }> };

// Shared guard for PATCH/DELETE. Physician-only, and only for activities on
// that physician's own plans (anyone else's id is a 404). Past-dated
// activities, anything on an archived plan, and anything on a patient who is
// no longer this physician's are history: 409.
// `?tz=` is the physician's browser timezone, which defines "today" here
// exactly as it does in the page that offered the buttons.
async function guard(req: Request, { params }: Ctx) {
  const session = await auth();
  if (!session?.user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.user.role !== "physician") {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  const today = resolveToday(new URL(req.url).searchParams.get("tz"), new Date());
  if (!today.ok) {
    return { error: NextResponse.json({ error: today.error }, { status: 400 }) };
  }

  const { id } = await params;
  const activity = await getActivityForPhysician(id, session.user.id);
  if (!activity) {
    return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  }
  if (
    !canPhysicianEditActivity(
      activity.dueDate,
      activity.planStatus,
      today.value,
      activity.isCurrentPhysician
    )
  ) {
    return { error: conflict(activity) };
  }
  return { activity, today: today.value, physicianId: session.user.id };
}

function conflict(activity: { planStatus: string; isCurrentPhysician: boolean }) {
  return NextResponse.json(
    {
      error:
        activity.planStatus === "archived"
          ? "This plan of care is archived, so its activities can't be changed."
          : !activity.isCurrentPhysician
            ? "This patient is no longer assigned to you, so their activities can't be changed."
            : "Past activities are history and can't be changed.",
    },
    { status: 409 }
  );
}

// The write itself re-checks (atomically, in its own WHERE) that the plan is
// still unarchived and still this physician's current patient, and that the
// activity is still today-or-later. When it matches nothing, re-read to say
// whether the activity is gone (404) or merely no longer editable (409).
async function afterMiss(g: { activity: { id: string }; physicianId: string; today: string }) {
  const again = await getActivityForPhysician(g.activity.id, g.physicianId);
  if (!again) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return conflict(again);
}

const editable = (g: { activity: { id: string }; physicianId: string; today: string }) =>
  and(
    eq(activities.id, g.activity.id),
    gte(activities.dueDate, g.today),
    physicianCanWritePlan(activities.planOfCareId, g.physicianId)
  );

// PATCH /api/activities/:id?tz=...  { name, details?, dueDate? }
// Works on completed activities too (the completion is kept). The due date
// can't move into the past.
export async function PATCH(req: Request, ctx: Ctx) {
  const g = await guard(req, ctx);
  if (g.error) return g.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = validateActivityUpdate(body, g.today);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const [updated] = await db
    .update(activities)
    .set({
      name: parsed.value.name,
      details: parsed.value.details,
      ...(parsed.value.dueDate ? { dueDate: parsed.value.dueDate } : {}),
      updatedAt: new Date(),
    })
    .where(editable(g))
    .returning({
      id: activities.id,
      name: activities.name,
      details: activities.details,
      dueDate: activities.dueDate,
    });
  if (!updated) return afterMiss(g);
  return NextResponse.json({ activity: updated });
}

// DELETE /api/activities/:id?tz=...
export async function DELETE(req: Request, ctx: Ctx) {
  const g = await guard(req, ctx);
  if (g.error) return g.error;

  const deleted = await db
    .delete(activities)
    .where(editable(g))
    .returning({ id: activities.id });
  if (deleted.length === 0) return afterMiss(g);
  return NextResponse.json({ ok: true });
}
