import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { getActivityForPatient, patientCanWritePlan } from "@/lib/activities";
import { canPatientCompleteActivity, validateFeedback } from "@/lib/activities-shared";

type Ctx = { params: Promise<{ id: string }> };

// Shared by both verbs. Patient-only, and only for their own activities
// (anyone else's id is a 404). Missed (past-due) and not-yet-due activities
// can be completed; archived plans are read-only (409). Repeating the same
// request is harmless.
async function setCompleted(completed: boolean, req: Request, { params }: Ctx) {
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

  // Optional feedback sent along with "mark complete" (discomfort + note).
  // Undo never touches feedback.
  let feedback = {};
  if (completed) {
    const text = await req.text();
    if (text.trim()) {
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
      }
      const parsed = validateFeedback(body);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      feedback = parsed.value;
    }
  }

  const now = new Date();
  const [updated] = await db
    .update(activities)
    .set(
      completed
        ? { ...feedback, status: "completed", completedAt: activity.completedAt ?? now, updatedAt: now }
        : { status: "assigned", completedAt: null, updatedAt: now }
    )
    .where(
      and(
        eq(activities.id, activity.id),
        // Re-checked atomically: an archive since the lookup above blocks the write.
        patientCanWritePlan(activities.planOfCareId, session.user.id)
      )
    )
    .returning({
      id: activities.id,
      status: activities.status,
      completedAt: activities.completedAt,
      discomfortLevel: activities.discomfortLevel,
      patientNote: activities.patientNote,
    });

  if (!updated) {
    // Deleted (404) or its plan archived (409) between the lookup and the write.
    const again = await getActivityForPatient(activity.id, session.user.id);
    if (!again) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(
      { error: "This plan of care is archived, so its activities can't be changed." },
      { status: 409 }
    );
  }

  return NextResponse.json({
    activity: {
      ...updated,
      completedAt: updated.completedAt ? updated.completedAt.toISOString() : null,
    },
  });
}

// POST /api/activities/:id/complete  { discomfortLevel?, patientNote? }  -> mark complete
export async function POST(req: Request, ctx: Ctx) {
  return setCompleted(true, req, ctx);
}

// DELETE /api/activities/:id/complete  -> undo
export async function DELETE(req: Request, ctx: Ctx) {
  return setCompleted(false, req, ctx);
}
