import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities, plansOfCare } from "@/db/schema";
import { resolveToday } from "@/lib/activities-shared";

// GET /api/activities/badge?tz=<IANA zone>
// How many of the signed-in patient's activities are due today and not yet
// completed (archived plans excluded). Drives the nav badge.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "patient") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const today = resolveToday(new URL(req.url).searchParams.get("tz"), new Date());
  if (!today.ok) {
    return NextResponse.json({ error: today.error }, { status: 400 });
  }

  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(activities)
    .innerJoin(plansOfCare, eq(activities.planOfCareId, plansOfCare.id))
    .where(
      and(
        eq(plansOfCare.patientUserId, session.user.id),
        eq(activities.dueDate, today.value),
        eq(activities.status, "assigned"),
        sql`${plansOfCare.status} <> 'archived'`
      )
    );
  return NextResponse.json({ count: row?.count ?? 0 });
}
