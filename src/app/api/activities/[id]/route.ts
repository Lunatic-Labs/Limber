import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { getActivityForPhysician } from "@/lib/activities";
import {
  canPhysicianEditActivity,
  resolveToday,
  validateActivityUpdate,
} from "@/lib/activities-shared";

type Ctx = { params: Promise<{ id: string }> };

// Shared guard for PATCH/DELETE. Physician-only, and only for activities on
// that physician's own plans (anyone else's id is a 404). Past-dated
// activities and anything on an archived plan are history: 409.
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
  if (!canPhysicianEditActivity(activity.dueDate, activity.planStatus, today.value)) {
    return {
      error: NextResponse.json(
        {
          error:
            activity.planStatus === "archived"
              ? "This plan of care is archived, so its activities can't be changed."
              : "Past activities are history and can't be changed.",
        },
        { status: 409 }
      ),
    };
  }
  return { activity, today: today.value };
}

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
    .where(eq(activities.id, g.activity.id))
    .returning({
      id: activities.id,
      name: activities.name,
      details: activities.details,
      dueDate: activities.dueDate,
    });
  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ activity: updated });
}

// DELETE /api/activities/:id?tz=...
export async function DELETE(req: Request, ctx: Ctx) {
  const g = await guard(req, ctx);
  if (g.error) return g.error;

  const deleted = await db
    .delete(activities)
    .where(eq(activities.id, g.activity.id))
    .returning({ id: activities.id });
  if (deleted.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
