import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { getActivityForPatient, patientCanWritePlan } from "@/lib/activities";
import { canPatientCompleteActivity, validateFeedback } from "@/lib/activities-shared";

type Ctx = { params: Promise<{ id: string }> };

// PUT /api/activities/:id/feedback  { discomfortLevel?: 0-10|null, patientNote?: string|null }
// The patient records (or later edits/clears) how an activity felt, with or
// without completing it. Omitted fields are left alone. Patient-only, own
// activities only (404 otherwise); archived plans are read-only (409).
export async function PUT(req: Request, { params }: Ctx) {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = validateFeedback(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const [updated] = await db
    .update(activities)
    .set({ ...parsed.value, updatedAt: new Date() })
    .where(
      and(
        eq(activities.id, activity.id),
        patientCanWritePlan(activities.planOfCareId, session.user.id)
      )
    )
    .returning({
      id: activities.id,
      discomfortLevel: activities.discomfortLevel,
      patientNote: activities.patientNote,
    });
  if (!updated) {
    const again = await getActivityForPatient(activity.id, session.user.id);
    if (!again) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(
      { error: "This plan of care is archived, so its activities can't be changed." },
      { status: 409 }
    );
  }
  return NextResponse.json({ activity: updated });
}
