import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getPlanForUser } from "@/lib/chat";
import { isCurrentPhysicianOf } from "@/lib/activities";
import { PageHeader } from "@/components/ui/page-header";
import { ButtonLink } from "@/components/ui/button";
import { PlanActivities } from "@/components/activities/plan-activities";

export default async function PlanActivitiesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { id } = await params;

  const plan = await getPlanForUser(id, session.user.id);
  if (!plan || plan.physicianUserId !== session.user.id) notFound();

  const canManage = await isCurrentPhysicianOf(plan.patientUserId, session.user.id);

  return (
    <main className="mx-auto max-w-2xl">
      <PageHeader title="Activities" subtitle={plan.title} />
      <div className="mb-6 flex flex-wrap gap-3">
        {plan.status !== "archived" && canManage && (
          <ButtonLink href={`/physician/plans/${plan.id}/activities/new`}>Assign activity</ButtonLink>
        )}
        <ButtonLink
          href={`/physician/plans/${plan.id}/conversation?tab=info`}
          variant="secondary"
        >
          Plan details
        </ButtonLink>
      </div>
      <PlanActivities planId={plan.id} />
    </main>
  );
}
