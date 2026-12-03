import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { activities, plansOfCare } from "@/db/schema";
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
// plan's physician. Anyone else's id (or a malformed one) -> null -> 404.
export async function getActivityForPhysician(activityId: string, physicianUserId: string) {
  if (!isUuid(activityId)) return null;
  const [row] = await db
    .select(timelineColumns)
    .from(activities)
    .innerJoin(plansOfCare, eq(activities.planOfCareId, plansOfCare.id))
    .where(and(eq(activities.id, activityId), eq(plansOfCare.physicianUserId, physicianUserId)))
    .limit(1);
  return row ?? null;
}
