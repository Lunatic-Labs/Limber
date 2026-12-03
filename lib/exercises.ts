import { eq } from "drizzle-orm";
import { db } from "@/db";
import { exercises } from "@/db/schema";
import { missingStarterExercises } from "./starter-exercises";

// Rows to insert so a physician's library has the starter set. Used by
// the "Add starter set" button.
export function starterExerciseRows(physicianUserId: string, existingNames: string[] = []) {
  return missingStarterExercises(existingNames).map((e) => ({
    physicianUserId,
    name: e.name,
    details: e.details,
    category: e.category,
  }));
}

// Adds any missing starter exercises to one physician's library.
export async function seedStarterExercises(physicianUserId: string) {
  const existing = await db
    .select({ name: exercises.name })
    .from(exercises)
    .where(eq(exercises.physicianUserId, physicianUserId));
  const rows = starterExerciseRows(physicianUserId, existing.map((e) => e.name));
  if (rows.length > 0) await db.insert(exercises).values(rows);
  return rows.length;
}
