"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/page-header";
import {
  DETAILS_MAX_LENGTH,
  NAME_MAX_LENGTH,
  activityTimelineState,
  canPhysicianEditActivity,
  groupActivitiesByDay,
  relativeDayLabel,
} from "@/lib/activities-shared";
import { BADGE_CLASS, STATE_LABEL, browserZone, formatDay } from "./activity-ui";

type PlanStatus = "active" | "completed" | "archived";

type PlanActivity = {
  id: string;
  name: string;
  details: string | null;
  dueDate: string;
  status: "assigned" | "completed";
  completedAt: string | null;
  discomfortLevel: number | null;
  patientNote: string | null;
  planStatus: PlanStatus;
};

const input =
  "min-h-[44px] w-full rounded-lg border border-slate-300 bg-card px-3 py-2 text-base focus:border-brand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200";

// Physician's view of one plan's activities: status, completion, and
// edit/delete while an activity is still editable (today or later, on a
// non-archived plan). Past and archived ones are read-only history.
export function PlanActivities({ planId }: { planId: string }) {
  const [today, setToday] = useState<string | null>(null);
  const [items, setItems] = useState<PlanActivity[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [canManage, setCanManage] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", details: "", dueDate: "" });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const tzQuery = `tz=${encodeURIComponent(browserZone())}`;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/plans/${planId}/activities?tz=${encodeURIComponent(browserZone())}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not load the activities.");
        return;
      }
      setToday(data.today);
      setItems(data.activities);
      setNextCursor(data.nextCursor ?? null);
      setCanManage(data.canManage !== false);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    load();
  }, [load]);

  // Appends the next page (the list is ordered by due date, then name).
  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/plans/${planId}/activities?${tzQuery}&after=${encodeURIComponent(nextCursor)}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error ?? "Could not load more activities.");
        return;
      }
      setItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...data.activities.filter((x: PlanActivity) => !seen.has(x.id))];
      });
      setNextCursor(data.nextCursor ?? null);
    } catch {
      setActionError("Could not reach the server.");
    } finally {
      setLoadingMore(false);
    }
  }

  const { upcoming, past } = useMemo(() => {
    const groups = groupActivitiesByDay(items);
    const t = today ?? "";
    return {
      upcoming: groups.filter((g) => g.day >= t),
      past: groups.filter((g) => g.day < t).reverse(), // most recent first
    };
  }, [items, today]);

  const completedCount = items.filter((i) => i.status === "completed").length;
  const planStatus = items[0]?.planStatus;

  function startEdit(a: PlanActivity) {
    setDraft({ name: a.name, details: a.details ?? "", dueDate: a.dueDate });
    setActionError(null);
    setEditingId(a.id);
  }

  async function save(e: React.FormEvent, a: PlanActivity) {
    e.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/activities/${a.id}?${tzQuery}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error ?? "Could not save the changes.");
        // The activity may have become read-only meanwhile; refresh the list.
        if (res.status === 404 || res.status === 409) await load();
        return;
      }
      setItems((prev) => prev.map((x) => (x.id === a.id ? { ...x, ...data.activity } : x)));
      setEditingId(null);
    } catch {
      setActionError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(a: PlanActivity) {
    const message =
      a.status === "completed"
        ? `"${a.name}" was already completed by the patient. Delete it anyway? This can't be undone.`
        : `Delete "${a.name}"? This can't be undone.`;
    if (!window.confirm(message)) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/activities/${a.id}?${tzQuery}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.error ?? "Could not delete the activity.");
        if (res.status === 404 || res.status === 409) await load();
        return;
      }
      setItems((prev) => prev.filter((x) => x.id !== a.id));
      if (editingId === a.id) setEditingId(null);
    } catch {
      setActionError("Could not reach the server.");
    }
  }

  function renderGroups(groups: { day: string; items: PlanActivity[] }[]) {
    return (
      <ul className="space-y-5">
        {groups.map(({ day, items: dayItems }) => {
          const rel = today ? relativeDayLabel(day, today) : null;
          return (
            <li key={day}>
              <h3 className="text-base font-semibold">
                {rel ? `${rel} · ` : ""}
                <span className={rel ? "font-normal text-ink-muted" : ""}>{formatDay(day)}</span>
              </h3>
              <ul className="mt-2 space-y-2">
                {dayItems.map((a) => {
                  const state = activityTimelineState(a.dueDate, a.status, a.planStatus, today!);
                  const editable = canPhysicianEditActivity(a.dueDate, a.planStatus, today!, canManage);
                  if (editingId === a.id) {
                    return (
                      <li key={a.id}>
                        <form
                          onSubmit={(e) => save(e, a)}
                          aria-label={`Edit ${a.name}`}
                          className="space-y-3 rounded-xl border border-brand-200 bg-card p-4 shadow-sm"
                        >
                          <div className="space-y-1">
                            <label htmlFor={`n-${a.id}`} className="text-sm font-semibold">
                              Name
                            </label>
                            <input
                              id={`n-${a.id}`}
                              required
                              maxLength={NAME_MAX_LENGTH}
                              value={draft.name}
                              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                              className={input}
                            />
                          </div>
                          <div className="space-y-1">
                            <label htmlFor={`d-${a.id}`} className="text-sm font-semibold">
                              Details
                            </label>
                            <textarea
                              id={`d-${a.id}`}
                              rows={3}
                              maxLength={DETAILS_MAX_LENGTH}
                              value={draft.details}
                              onChange={(e) => setDraft({ ...draft, details: e.target.value })}
                              className={input}
                            />
                          </div>
                          <div className="space-y-1">
                            <label htmlFor={`due-${a.id}`} className="text-sm font-semibold">
                              Due date
                            </label>
                            <input
                              id={`due-${a.id}`}
                              type="date"
                              required
                              min={today ?? undefined}
                              value={draft.dueDate}
                              onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
                              className={input}
                            />
                          </div>
                          {actionError && (
                            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                              {actionError}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-3">
                            <button type="submit" disabled={busy} className={buttonClass("primary")}>
                              {busy ? "Saving…" : "Save changes"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className={buttonClass("secondary")}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      </li>
                    );
                  }
                  return (
                    <li
                      key={a.id}
                      className={`rounded-xl border p-3 ${
                        state === "archived"
                          ? "border-slate-200 bg-slate-100 text-slate-600"
                          : state === "missed"
                            ? "border-amber-400 bg-amber-50"
                            : "border-brand-100 bg-card"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold">{a.name}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE_CLASS[state]}`}>
                              {STATE_LABEL[state]}
                            </span>
                            {a.status === "completed" && a.completedAt && (
                              <span className="text-ink-muted">
                                Completed{" "}
                                {new Date(a.completedAt).toLocaleDateString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                })}
                              </span>
                            )}
                          </p>
                        </div>
                        {editable && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(a)}
                              aria-label={`Edit ${a.name}`}
                              className={buttonClass("secondary", "!px-3 !text-sm")}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(a)}
                              aria-label={`Delete ${a.name}`}
                              className={buttonClass(
                                "ghost",
                                "!px-3 !text-sm !text-red-700 hover:!bg-red-50"
                              )}
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                      {a.details && (
                        <p className="mt-2 whitespace-pre-line break-words text-sm text-ink-muted">
                          {a.details}
                        </p>
                      )}
                      {(a.discomfortLevel != null || a.patientNote) && (
                        <div className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-sm text-ink">
                          <p className="font-semibold">Patient feedback</p>
                          {a.discomfortLevel != null && (
                            <p className={a.discomfortLevel >= 7 ? "font-semibold text-amber-900" : ""}>
                              Discomfort: {a.discomfortLevel}/10
                              {a.discomfortLevel >= 7 ? " (high)" : ""}
                            </p>
                          )}
                          {a.patientNote && (
                            <p className="whitespace-pre-line break-words">{a.patientNote}</p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    );
  }

  if (loading && !today) return <p className="text-ink-muted">Loading activities…</p>;
  if (error && !today) {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
        <button type="button" onClick={load} className={buttonClass("secondary")}>
          Try again
        </button>
      </div>
    );
  }
  if (items.length === 0) {
    return <EmptyState>No activities have been assigned on this plan yet.</EmptyState>;
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-muted" aria-live="polite">
        {completedCount} of {items.length} completed{nextCursor ? " (of those loaded so far)" : ""}
      </p>
      {!canManage && planStatus !== "archived" && (
        <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
          This patient is no longer assigned to you, so these activities are view only.
        </p>
      )}
      {planStatus === "archived" && (
        <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
          This plan of care is archived, so its activities are view only.
        </p>
      )}
      {actionError && editingId === null && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </p>
      )}
      {upcoming.length > 0 && (
        <section aria-labelledby="up-heading" className="space-y-3">
          <h2 id="up-heading" className="text-lg font-semibold">
            Today and upcoming
          </h2>
          {renderGroups(upcoming)}
        </section>
      )}
      {past.length > 0 && (
        <section aria-labelledby="past-heading" className="space-y-3">
          <h2 id="past-heading" className="text-lg font-semibold">
            Past
          </h2>
          <p className="text-sm text-ink-muted">Past activities are history and can&apos;t be edited.</p>
          {renderGroups(past)}
        </section>
      )}
      {nextCursor && (
        <div className="space-y-2">
          <p className="text-sm text-ink-muted">
            Activities are listed by due date. More are available.
          </p>
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className={buttonClass("secondary")}
          >
            {loadingMore ? "Loading…" : "Load more activities"}
          </button>
        </div>
      )}
    </div>
  );
}
