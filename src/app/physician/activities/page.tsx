import { eq, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities, plansOfCare, users } from "@/db/schema";
import { PageHeader, EmptyState } from "@/components/ui/page-header";
import { ButtonLink } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { userDisplayName } from "@/lib/user-deletion";

// Manage Activities: one card per plan of care, with a progress summary and
// links to the plan's activity list. Completion is counted from the data
// (not date-dependent), so no timezone is needed here.
export default async function PhysicianActivitiesPage() {
  const session = await auth();
  const physicianId = session!.user.id;

  const plans = await db
    .select({
      id: plansOfCare.id,
      title: plansOfCare.title,
      status: plansOfCare.status,
      patientName: users.name,
      patientUsername: users.username,
      patientDeletedAt: users.deletedAt,
      total: sql<number>`count(${activities.id})::int`,
      done: sql<number>`(count(${activities.id}) filter (where ${activities.status} = 'completed'))::int`,
    })
    .from(plansOfCare)
    .innerJoin(users, eq(plansOfCare.patientUserId, users.id))
    .leftJoin(activities, eq(activities.planOfCareId, plansOfCare.id))
    .where(eq(plansOfCare.physicianUserId, physicianId))
    .groupBy(plansOfCare.id, users.id)
    .orderBy(plansOfCare.status, plansOfCare.title);

  return (
    <main className="mx-auto max-w-3xl">
      <PageHeader
        title="Manage Activities"
        subtitle="Activities assigned to your patients, by plan of care."
      />
      {plans.length === 0 ? (
        <EmptyState>You have no plans of care yet.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {plans.map((p) => {
            const archived = p.status === "archived";
            return (
              <li key={p.id} className="rounded-xl border border-brand-100 bg-card p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-semibold">{p.title}</h2>
                    <p className="text-sm text-ink-muted">
                      {userDisplayName({
                        name: p.patientName,
                        username: p.patientUsername,
                        deletedAt: p.patientDeletedAt,
                      })}
                    </p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <p className="mt-2 text-sm">
                  {p.total === 0
                    ? "No activities assigned yet."
                    : `${p.done} of ${p.total} completed`}
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <ButtonLink href={`/physician/plans/${p.id}/activities`} variant="secondary">
                    View activities
                  </ButtonLink>
                  {!archived && (
                    <ButtonLink href={`/physician/plans/${p.id}/activities/new`}>
                      Assign activity
                    </ButtonLink>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
