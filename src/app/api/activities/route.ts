import { NextResponse } from "next/server";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities, plansOfCare } from "@/db/schema";
import { timelineColumns } from "@/lib/activities";
import { parseTimelineQuery } from "@/lib/activities-shared";

const MAX_ROWS = 500;

// GET /api/activities?tz=<IANA zone>&from=YYYY-MM-DD&to=YYYY-MM-DD
// The signed-in patient's activities across ALL of their plans of care
// (archived ones included, read-only), due within the window. The patient's
// timezone decides what "today" is; the response says which day that was.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "patient") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = new URL(req.url).searchParams;
  const parsed = parseTimelineQuery(
    { tz: sp.get("tz"), from: sp.get("from"), to: sp.get("to") },
    new Date()
  );
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { today, from, to } = parsed.value;

  const rows = await db
    .select(timelineColumns)
    .from(activities)
    .innerJoin(plansOfCare, eq(activities.planOfCareId, plansOfCare.id))
    .where(
      and(
        eq(plansOfCare.patientUserId, session.user.id),
        gte(activities.dueDate, from),
        lte(activities.dueDate, to)
      )
    )
    .orderBy(asc(activities.dueDate), asc(activities.name))
    .limit(MAX_ROWS);

  return NextResponse.json({
    today,
    from,
    to,
    truncated: rows.length === MAX_ROWS,
    activities: rows.map((r) => ({
      ...r,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    })),
  });
}
