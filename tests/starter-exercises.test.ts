import { test } from "node:test";
import assert from "node:assert/strict";
import { STARTER_EXERCISES } from "../db/starter-exercises";
import { missingStarterExercises } from "../lib/starter-exercises";
import { EXERCISE_CATEGORIES, validateExerciseInput } from "../lib/activities-shared";

test("every starter exercise passes the same validation as user input", () => {
  for (const ex of STARTER_EXERCISES) {
    const r = validateExerciseInput(ex);
    assert.ok(r.ok, `${ex.name}: ${r.ok ? "" : r.error}`);
  }
});

test("starter names are unique (case-insensitive) and every category is used", () => {
  const names = STARTER_EXERCISES.map((e) => e.name.trim().toLowerCase());
  assert.equal(new Set(names).size, names.length);
  const used = new Set(STARTER_EXERCISES.map((e) => e.category));
  for (const c of EXERCISE_CATEGORIES) assert.ok(used.has(c), `no starter exercise in ${c}`);
});

test("every starter exercise has instructions", () => {
  for (const ex of STARTER_EXERCISES) assert.ok(ex.details.trim().length > 20, ex.name);
});

test("missingStarterExercises: all of them when the library is empty", () => {
  assert.equal(missingStarterExercises([]).length, STARTER_EXERCISES.length);
});

test("missingStarterExercises: skips ones already present (case/space-insensitive), so re-seeding is safe", () => {
  const first = STARTER_EXERCISES[0].name;
  const missing = missingStarterExercises([`  ${first.toUpperCase()} `, "My own exercise"]);
  assert.equal(missing.length, STARTER_EXERCISES.length - 1);
  assert.ok(!missing.some((e) => e.name === first));
  assert.equal(missingStarterExercises(STARTER_EXERCISES.map((e) => e.name)).length, 0);
});
