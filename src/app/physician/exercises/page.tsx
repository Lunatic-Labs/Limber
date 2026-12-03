import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { exercises } from "@/db/schema";
import { missingStarterExercises } from "@/lib/starter-exercises";
import { PageHeader } from "@/components/ui/page-header";
import { ExerciseLibrary } from "@/components/exercises/exercise-library";

export default async function ExerciseLibraryPage() {
  const session = await auth();
  const rows = await db
    .select({
      id: exercises.id,
      name: exercises.name,
      details: exercises.details,
      category: exercises.category,
    })
    .from(exercises)
    .where(eq(exercises.physicianUserId, session!.user.id));

  return (
    <main className="mx-auto max-w-3xl">
      <PageHeader
        title="Exercise Library"
        subtitle="Your exercises. Pick from here when assigning activities to a patient."
      />
      <ExerciseLibrary
        initial={rows}
        missingStarterCount={missingStarterExercises(rows.map((r) => r.name)).length}
      />
    </main>
  );
}
