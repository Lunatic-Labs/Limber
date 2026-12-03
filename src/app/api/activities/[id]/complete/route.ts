import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { getActivityForPatient } from "@/lib/activities";
import { canPatientCompleteActivity } from "@/lib/activities-shared";

type Ctx = { params: Promise<{ id: string }> };

// Shared by both verbs. Patient-only, and only for their own activities
// (anyone else's id is a 404). Missed (past-due) and not-yet-due activities
// can be completed; archived plans are read-only (409). Repeating the same
// request is harmless.
async function setCompleted(completed: boolean, { params }: Ctx) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "patient") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const activity = await getActivityForPatient(id, session.user.id);
  if (!activity) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!canPatientCompleteActivity(activity.planStatus)) {
    return NextResponse.json(
      { error: "This plan of care is archived, so its activities can't be changed." },
      { status: 409 }
    );
  }

  const now = new Date();
  const [updated] = await db
    .update(activities)
    .set(
      completed
        ? { status: "completed", completedAt: activity.completedAt ?? now, updatedAt: now }
        : { status: "assigned", completedAt: null, updatedAt: now }
    )
    .where(eq(activities.id, activity.id))
    .returning({
      id: activities.id,
      status: activities.status,
      completedAt: activities.completedAt,
    });

  return NextResponse.json({
    activity: {
      ...updated,
      completedAt: updated.completedAt ? updated.completedAt.toISOString() : null,
    },
  });
}

// POST /api/activities/:id/complete  -> mark complete
export async function POST(_req: Request, ctx: Ctx) {
  return setCompleted(true, ctx);
}

// DELETE /api/activities/:id/complete  -> undo
export async function DELETE(_req: Request, ctx: Ctx) {
  return setCompleted(false, ctx);
}
