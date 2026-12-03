import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { exercises } from "@/db/schema";
import { getPlanForUser } from "@/lib/chat";
import { isCurrentPhysicianOf } from "@/lib/activities";
import { PageHeader, EmptyState } from "@/components/ui/page-header";
import { ButtonLink } from "@/components/ui/button";
import { AssignForm } from "@/components/activities/assign-form";

export default async function AssignActivityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { id } = await params;

  const plan = await getPlanForUser(id, session.user.id);
  if (!plan || plan.physicianUserId !== session.user.id) notFound();

  const infoHref = `/physician/plans/${plan.id}/conversation?tab=info`;

  const canManage = await isCurrentPhysicianOf(plan.patientUserId, session.user.id);

  if (plan.status === "archived" || !canManage) {
    return (
      <main className="mx-auto max-w-2xl">
        <PageHeader title="Assign activity" />
        <EmptyState>
          <p>
            {plan.status === "archived"
              ? "This plan of care is archived, so activities can't be assigned."
              : "This patient is no longer assigned to you, so activities can't be assigned."}
          </p>
          <div className="mt-4">
            <ButtonLink href={infoHref} variant="secondary">
              Back to plan details
            </ButtonLink>
          </div>
        </EmptyState>
      </main>
    );
  }

  const library = await db
    .select({
      id: exercises.id,
      name: exercises.name,
      details: exercises.details,
      category: exercises.category,
    })
    .from(exercises)
    .where(eq(exercises.physicianUserId, session.user.id));

  return (
    <main className="mx-auto max-w-2xl">
      <PageHeader
        title="Assign activity"
        subtitle={`For ${plan.title}. The patient will see these in My Activities.`}
      />
      <AssignForm planId={plan.id} library={library} backHref={infoHref} />
      <p className="mt-4 text-sm text-ink-muted">
        Need a new exercise in your library first?{" "}
        <Link href="/physician/exercises" className="font-semibold text-brand-700 underline">
          Open the Exercise Library
        </Link>
        .
      </p>
    </main>
  );
}
