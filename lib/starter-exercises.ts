import { STARTER_EXERCISES, type StarterExercise } from "../db/starter-exercises";

const norm = (name: string) => name.trim().toLowerCase();

// The starter exercises a physician doesn't already have (matched by name,
// case/space-insensitive), so seeding is safe to repeat and never creates
// duplicates or overwrites a physician's own edits.
export function missingStarterExercises(existingNames: string[]): StarterExercise[] {
  const have = new Set(existingNames.map(norm));
  return STARTER_EXERCISES.filter((e) => !have.has(norm(e.name)));
}
