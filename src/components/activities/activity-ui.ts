import type { ActivityTimelineState } from "@/lib/activities-shared";

// Shared look for activity states (patient timeline + physician view).
export const STATE_LABEL: Record<ActivityTimelineState, string> = {
  "due-today": "Due today",
  upcoming: "Upcoming",
  missed: "Missed",
  completed: "Completed",
  archived: "Archived",
};

export const BADGE_CLASS: Record<ActivityTimelineState, string> = {
  "due-today": "bg-brand-600 text-white",
  upcoming: "bg-brand-50 text-brand-800",
  missed: "bg-amber-200 text-amber-900",
  completed: "bg-emerald-100 text-emerald-900",
  archived: "bg-slate-200 text-slate-600",
};

export function formatDay(day: string, style: "long" | "short" = "long") {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    weekday: style === "long" ? "long" : "short",
    month: style === "long" ? "long" : "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// Fired on `window` after the patient completes/undoes an activity so the
// nav badge can refresh right away.
export const ACTIVITIES_CHANGED_EVENT = "limber:activities-changed";
