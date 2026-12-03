import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { exercises } from "@/db/schema";
import { validateExerciseInput } from "@/lib/activities-shared";

type Ctx = { params: Promise<{ id: string }> };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Physician-only, and only for the physician's own exercises. Anyone
// else's id (or a malformed one) is a 404, same as a missing row.
async function physicianId() {
  const session = await auth();
  if (!session?.user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.user.role !== "physician") {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { id: session.user.id };
}

const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });

// PATCH /api/exercises/:id  { name, details?, category? }
// Replaces the exercise's fields. Activities already assigned keep their
// own copy of the name/details, so this never changes what a patient sees.
export async function PATCH(req: Request, { params }: Ctx) {
  const who = await physicianId();
  if (who.error) return who.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return notFound();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = validateExerciseInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const [exercise] = await db
    .update(exercises)
    .set({ ...parsed.value, updatedAt: new Date() })
    .where(and(eq(exercises.id, id), eq(exercises.physicianUserId, who.id)))
    .returning({
      id: exercises.id,
      name: exercises.name,
      details: exercises.details,
      category: exercises.category,
    });
  if (!exercise) return notFound();
  return NextResponse.json({ exercise });
}

// DELETE /api/exercises/:id
// Activities that were created from it keep their copy (exercise_id is
// set to null by the foreign key).
export async function DELETE(_req: Request, { params }: Ctx) {
  const who = await physicianId();
  if (who.error) return who.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return notFound();

  const deleted = await db
    .delete(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.physicianUserId, who.id)))
    .returning({ id: exercises.id });
  if (deleted.length === 0) return notFound();
  return NextResponse.json({ ok: true });
}
