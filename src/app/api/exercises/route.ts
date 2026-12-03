import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { exercises } from "@/db/schema";
import { validateExerciseInput } from "@/lib/activities-shared";

const columns = {
  id: exercises.id,
  name: exercises.name,
  details: exercises.details,
  category: exercises.category,
};

// GET /api/exercises  -> the signed-in physician's own library.
export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "physician") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const rows = await db
    .select(columns)
    .from(exercises)
    .where(eq(exercises.physicianUserId, session.user.id));
  return NextResponse.json({ exercises: rows });
}

// POST /api/exercises  { name, details?, category? }  (physician only)
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "physician") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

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
    .insert(exercises)
    .values({ physicianUserId: session.user.id, ...parsed.value })
    .returning(columns);
  return NextResponse.json({ exercise }, { status: 201 });
}
