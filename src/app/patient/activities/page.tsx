import { PageHeader } from "@/components/ui/page-header";
import { ActivityTimeline } from "@/components/activities/activity-timeline";

export default function PatientActivitiesPage() {
  return (
    <main className="mx-auto max-w-2xl">
      <PageHeader
        title="My Activities"
        subtitle="Everything your physicians have assigned, across all your plans of care."
      />
      <ActivityTimeline />
    </main>
  );
}
