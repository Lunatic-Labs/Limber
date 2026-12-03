import { and, eq, or, gt, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { activities, patientProfiles, plansOfCare } from "@/db/schema";
import type { ActivityCursor } from "./activities-shared";
import { isUuid } from "./chat";

// The shape the patient timeline works with. `planStatus` lets the client
// decide read-only/archived without another lookup.
export const timelineColumns = {
  id: activities.id,
  name: activities.name,
  details: activities.details,
  dueDate: activities.dueDate,
  status: activities.status,
  completedAt: activities.completedAt,
  discomfortLevel: activities.discomfortLevel,
  patientNote: activities.patientNote,
  planId: plansOfCare.id,
  planTitle: plansOfCare.title,
  planStatus: plansOfCare.status,
};

// One activity, only if it belongs to one of `patientUserId`'s plans.
// Anyone else's id (or a malformed one) comes back as null -> 404.
export async function getActivityForPatient(activityId: string, patientUserId: string) {
  if (!isUuid(activityId)) return null;
  const [row] = await db
    .select(timelineColumns)
    .from(activities)
    .innerJoin(plansOfCare, eq(activities.planOfCareId, plansOfCare.id))
    .where(and(eq(activities.id, activityId), eq(plansOfCare.patientUserId, patientUserId)))
    .limit(1);
  return row ?? null;
}

// One activity, only if it is on a plan where `physicianUserId` is the
// plan's physician (history stays readable). Anyone else's id (or a
// malformed one) -> null -> 404. `isCurrentPhysician` says whether they
// are also the patient's CURRENT physician, which writes require.
export async function getActivityForPhysician(activityId: string, physicianUserId: string) {
  if (!isUuid(activityId)) return null;
  const [row] = await db
    .select({
      ...timelineColumns,
      isCurrentPhysician: sql<boolean>`coalesce(${patientProfiles.physicianUserId} = ${physicianUserId}, false)`,
    })
    .from(activities)
    .innerJoin(plansOfCare, eq(activities.planOfCareId, plansOfCare.id))
    .leftJoin(patientProfiles, eq(patientProfiles.userId, plansOfCare.patientUserId))
    .where(and(eq(activities.id, activityId), eq(plansOfCare.physicianUserId, physicianUserId)))
    .limit(1);
  return row ?? null;
}

// Is `physicianUserId` the patient's current physician? (A plan's own
// physician can be a former one after an admin reassigns the patient.)
export async function isCurrentPhysicianOf(patientUserId: string, physicianUserId: string) {
  const [row] = await db
    .select({ userId: patientProfiles.userId })
    .from(patientProfiles)
    .where(
      and(
        eq(patientProfiles.userId, patientUserId),
        eq(patientProfiles.physicianUserId, physicianUserId)
      )
    )
    .limit(1);
  return !!row;
}

// Write guards, evaluated INSIDE the write statement itself (an EXISTS in
// its WHERE, or the INSERT's SELECT). neon-http has no interactive
// transactions, so checking first and writing later would race with an
// archive or reassignment; folding the check into the statement makes the
// check and the write one atomic step. An empty result means "no longer
// writable" (or the row is gone): callers re-read to tell 409 from 404.

// The plan is the physician's own, not archived, and the physician is still
// the patient's current physician.
export function physicianCanWritePlan(planIdExpr: SQL | unknown, physicianUserId: string): SQL {
  return sql`exists (
    select 1 from ${plansOfCare} wp
    inner join ${patientProfiles} wpp on wpp.user_id = wp.patient_user_id
    where wp.id = ${planIdExpr}
      and wp.status <> 'archived'
      and wp.physician_user_id = ${physicianUserId}
      and wpp.physician_user_id = ${physicianUserId}
  )`;
}

// The plan belongs to the patient and is not archived.
export function patientCanWritePlan(planIdExpr: SQL | unknown, patientUserId: string): SQL {
  return sql`exists (
    select 1 from ${plansOfCare} wp
    where wp.id = ${planIdExpr}
      and wp.status <> 'archived'
      and wp.patient_user_id = ${patientUserId}
  )`;
}

// Rows strictly after `c` in (dueDate, name, id) order.
export function afterActivityCursor(c: ActivityCursor): SQL {
  return or(
    gt(activities.dueDate, c.dueDate),
    and(eq(activities.dueDate, c.dueDate), gt(activities.name, c.name)),
    and(eq(activities.dueDate, c.dueDate), eq(activities.name, c.name), gt(activities.id, c.id))
  ) as SQL;
}
