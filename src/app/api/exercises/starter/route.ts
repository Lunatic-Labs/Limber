import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { exercises } from "@/db/schema";
import { seedStarterExercises } from "@/lib/exercises";

// POST /api/exercises/starter  (physician only)
// Adds the starter exercises the physician doesn't already have (matched by
// name), then returns their whole library. Safe to repeat; never overwrites
// or duplicates existing exercises.
export async function POST() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "physician") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const added = await seedStarterExercises(session.user.id);
  const rows = await db
    .select({
      id: exercises.id,
      name: exercises.name,
      details: exercises.details,
      category: exercises.category,
    })
    .from(exercises)
    .where(eq(exercises.physicianUserId, session.user.id));
  return NextResponse.json({ added, exercises: rows });
}
