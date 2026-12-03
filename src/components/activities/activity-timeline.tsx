"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/page-header";
import { ACTIVITIES_CHANGED_EVENT, BADGE_CLASS, STATE_LABEL, browserZone, formatDay } from "./activity-ui";
import {
  MAX_DISCOMFORT,
  NOTE_MAX_LENGTH,
  activityTimelineState,
  addDays,
  canPatientCompleteActivity,
  groupActivitiesByDay,
  localDay,
  relativeDayLabel,
  type ActivityTimelineState,
} from "@/lib/activities-shared";

type PlanStatus = "active" | "completed" | "archived";

type TimelineActivity = {
  id: string;
  name: string;
  details: string | null;
  dueDate: string;
  status: "assigned" | "completed";
  completedAt: string | null;
  discomfortLevel: number | null;
  patientNote: string | null;
  planId: string;
  planTitle: string;
  planStatus: PlanStatus;
};

const STATE_CLASS: Record<ActivityTimelineState, string> = {
  "due-today": "border-brand-500 bg-card ring-1 ring-brand-200",
  upcoming: "border-brand-100 bg-card",
  missed: "border-amber-400 bg-amber-50",
  completed: "border-emerald-200 bg-emerald-50/60",
  archived: "border-slate-200 bg-slate-100 text-slate-500",
};

// Each plan of care gets a dot color (the plan title is always shown too,
// so color is never the only cue).
const DOTS = ["bg-sky-500", "bg-emerald-500", "bg-amber-500", "bg-violet-500", "bg-rose-500"];

export function ActivityTimeline() {
  const [today, setToday] = useState<string | null>(null);
  const [items, setItems] = useState<TimelineActivity[]>([]);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [discomfort, setDiscomfort] = useState("");
  const [note, setNote] = useState("");
  const todayRef = useRef<HTMLLIElement | null>(null);
  const scrolled = useRef(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const shownToday = useRef<string | null>(null);
  shownToday.current = today;

  // Fetches every row of one bounded window (the server caps window width
  // and page size), following the cursor until the last page.
  const fetchWindow = useCallback(async (from?: string, to?: string) => {
    const all: TimelineActivity[] = [];
    let after: string | null = null;
    let meta: { today: string; from: string; to: string } | null = null;
    do {
      const qs = new URLSearchParams({ tz: browserZone() });
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      if (after) qs.set("after", after);
      const res = await fetch(`/api/activities?${qs}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not load your activities.");
      meta = { today: data.today, from: data.from, to: data.to };
      all.push(...data.activities);
      after = data.nextCursor ?? null;
    } while (after);
    return { items: all, ...meta! };
  }, []);

  // Initial load (and the midnight refresh): the default window around today.
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const w = await fetchWindow();
      setToday(w.today);
      setItems(w.items);
      setRange({ from: w.from, to: w.to });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [fetchWindow]);

  // "Show earlier / later" fetch only the next 30-day slice beside the
  // current range and merge it in, so every request stays a small bounded
  // window no matter how far the patient scrolls.
  const extend = useCallback(
    async (dir: "earlier" | "later") => {
      if (!range) return;
      setLoading(true);
      setError(null);
      try {
        const slice =
          dir === "earlier"
            ? { from: addDays(range.from, -30), to: addDays(range.from, -1) }
            : { from: addDays(range.to, 1), to: addDays(range.to, 30) };
        const w = await fetchWindow(slice.from, slice.to);
        setItems((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...w.items.filter((x) => !seen.has(x.id))];
        });
        setRange({
          from: dir === "earlier" ? slice.from : range.from,
          to: dir === "later" ? slice.to : range.to,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not reach the server.");
      } finally {
        setLoading(false);
      }
    },
    [range, fetchWindow]
  );

  useEffect(() => {
    load();
  }, [load]);

  // The page can stay open past midnight: when the patient's day changes,
  // reload with a fresh window so "today" moves.
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = localDay(new Date(), browserZone());
      if (shownToday.current && shownToday.current !== now) load();
    }, 60_000);
    return () => window.clearInterval(id);
  }, [load]);

  const groups = useMemo(() => {
    const g = groupActivitiesByDay(items);
    if (today && !g.some((x) => x.day === today)) {
      g.push({ day: today, items: [] });
      g.sort((a, b) => a.day.localeCompare(b.day));
    }
    return g;
  }, [items, today]);

  // Open at today, once, after the first load.
  useEffect(() => {
    if (!loading && todayRef.current && !scrolled.current) {
      scrolled.current = true;
      todayRef.current.scrollIntoView({ block: "start" });
    }
  }, [loading, groups]);

  const planDot = useMemo(() => {
    const ids = [...new Set(items.map((i) => i.planId))].sort();
    return new Map(ids.map((id, i) => [id, DOTS[i % DOTS.length]]));
  }, [items]);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (selected && !dlg.open) dlg.showModal();
    if (!selected && dlg.open) dlg.close();
  }, [selected]);

  // Start the feedback fields from what is already saved whenever a
  // different activity is opened.
  useEffect(() => {
    setDiscomfort(selected?.discomfortLevel != null ? String(selected.discomfortLevel) : "");
    setNote(selected?.patientNote ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const feedbackDirty =
    !!selected &&
    (discomfort !== (selected.discomfortLevel != null ? String(selected.discomfortLevel) : "") ||
      note.trim() !== (selected.patientNote ?? ""));
  const feedbackBody = () => ({
    discomfortLevel: discomfort === "" ? null : Number(discomfort),
    patientNote: note.trim() === "" ? null : note,
  });

  const stateOf = (a: TimelineActivity) =>
    activityTimelineState(a.dueDate, a.status, a.planStatus, today ?? a.dueDate);

  // Applies a successful response to the local list and tells the nav badge.
  function applyUpdate(id: string, patch: Partial<TimelineActivity>) {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    window.dispatchEvent(new Event(ACTIVITIES_CHANGED_EVENT));
  }

  async function setCompleted(a: TimelineActivity, completed: boolean) {
    setBusyId(a.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/activities/${a.id}/complete`, {
        method: completed ? "POST" : "DELETE",
        ...(completed
          ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(feedbackBody()) }
          : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error ?? "Could not update this activity.");
        return;
      }
      applyUpdate(a.id, {
        status: data.activity.status,
        completedAt: data.activity.completedAt,
        discomfortLevel: data.activity.discomfortLevel,
        patientNote: data.activity.patientNote,
      });
    } catch {
      setActionError("Could not reach the server.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveFeedback(a: TimelineActivity) {
    setBusyId(a.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/activities/${a.id}/feedback`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(feedbackBody()),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error ?? "Could not save your feedback.");
        return;
      }
      applyUpdate(a.id, {
        discomfortLevel: data.activity.discomfortLevel,
        patientNote: data.activity.patientNote,
      });
    } catch {
      setActionError("Could not reach the server.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading && items.length === 0 && !range) {
    return <p className="text-ink-muted">Loading your activities…</p>;
  }
  if (error && items.length === 0) {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
        <button type="button" onClick={() => load()} className={buttonClass("secondary")}>
          Try again
        </button>
      </div>
    );
  }

  if (items.length === 0 && range) {
    return (
      <div className="space-y-4">
        <EmptyState>
          No activities between {range.from} and {range.to}. Your physician will assign them on a
          plan of care.
        </EmptyState>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => extend("earlier")}
            className={buttonClass("secondary")}
          >
            Show earlier
          </button>
          <button
            type="button"
            onClick={() => extend("later")}
            className={buttonClass("secondary")}
          >
            Show later
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {range && (
        <button
          type="button"
          onClick={() => extend("earlier")}
          disabled={loading}
          className={buttonClass("secondary")}
        >
          Show earlier
        </button>
      )}

      <ol className="relative space-y-6 border-l-2 border-brand-100 pl-5" aria-label="Activity timeline">
        {groups.map(({ day, items: dayItems }) => {
          const isToday = day === today;
          const rel = today ? relativeDayLabel(day, today) : null;
          return (
            <li key={day} ref={isToday ? todayRef : undefined} className="relative scroll-mt-4">
              <span
                aria-hidden
                className={`absolute -left-[1.78rem] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                  isToday ? "bg-brand-600" : "bg-brand-200"
                }`}
              />
              <h2 className={`text-base font-semibold ${isToday ? "text-brand-800" : "text-ink"}`}>
                {rel ? `${rel} · ` : ""}
                <span className={rel ? "font-normal text-ink-muted" : ""}>{formatDay(day)}</span>
              </h2>
              {dayItems.length === 0 ? (
                <p className="mt-1 text-sm text-ink-muted">Nothing due today.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {dayItems.map((a) => {
                    const state = stateOf(a);
                    const canStart = state === "due-today";
                    return (
                      <li
                        key={a.id}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${STATE_CLASS[state]}`}
                      >
                        <div className="min-w-0">
                          <p className={`font-semibold ${state === "completed" ? "line-through decoration-emerald-700/50" : ""}`}>
                            {state === "completed" && (
                              <span aria-hidden className="mr-1 text-emerald-700 no-underline">
                                ✓
                              </span>
                            )}
                            {a.name}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                aria-hidden
                                className={`h-2.5 w-2.5 rounded-full ${planDot.get(a.planId) ?? DOTS[0]}`}
                              />
                              {a.planTitle}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE_CLASS[state]}`}
                            >
                              {STATE_LABEL[state]}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setSelectedId(a.id);
                          }}
                          aria-label={`${canStart ? "Start" : "View"} ${a.name}`}
                          className={buttonClass(
                            canStart ? "primary" : "secondary",
                            "!px-4 !text-sm"
                          )}
                        >
                          {canStart ? "Start" : "View"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      {range && (
        <button
          type="button"
          onClick={() => extend("later")}
          disabled={loading}
          className={buttonClass("secondary")}
        >
          Show later
        </button>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <dialog
        ref={dialogRef}
        onClose={() => setSelectedId(null)}
        aria-labelledby="activity-dialog-title"
        className="w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-brand-100 bg-card p-0 text-ink shadow-xl backdrop:bg-black/40"
      >
        {selected && (
          <div className="space-y-4 p-5">
            <div>
              <h2 id="activity-dialog-title" className="text-xl font-bold">
                {selected.name}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                {selected.planTitle} · due {formatDay(selected.dueDate)}
              </p>
              <span
                className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE_CLASS[stateOf(selected)]}`}
              >
                {STATE_LABEL[stateOf(selected)]}
              </span>
            </div>

            <p className="whitespace-pre-line break-words">
              {selected.details?.trim() || "No extra details for this activity."}
            </p>

            {canPatientCompleteActivity(selected.planStatus) ? (
              <fieldset className="flow-root space-y-3 rounded-lg bg-brand-50 p-3">
                <legend className="float-left mb-2 w-full text-sm font-semibold">
                  How did it feel? <span className="font-normal text-ink-muted">(optional)</span>
                </legend>
                <div className="space-y-1">
                  <label htmlFor="fb-discomfort" className="text-sm">
                    Discomfort
                  </label>
                  <select
                    id="fb-discomfort"
                    value={discomfort}
                    onChange={(e) => setDiscomfort(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-card px-3 py-2 text-base focus:border-brand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                  >
                    <option value="">Not rated</option>
                    {Array.from({ length: MAX_DISCOMFORT + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n === 0 ? "0 – none" : n === MAX_DISCOMFORT ? `${n} – worst` : n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="fb-note" className="text-sm">
                    Notes for your physician
                  </label>
                  <textarea
                    id="fb-note"
                    rows={3}
                    maxLength={NOTE_MAX_LENGTH}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-card px-3 py-2 text-base focus:border-brand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                  />
                </div>
              </fieldset>
            ) : (
              (selected.discomfortLevel != null || selected.patientNote) && (
                <div className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
                  {selected.discomfortLevel != null && <p>Discomfort: {selected.discomfortLevel}/10</p>}
                  {selected.patientNote && <p className="whitespace-pre-line">{selected.patientNote}</p>}
                </div>
              )
            )}

            {!canPatientCompleteActivity(selected.planStatus) && (
              <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
                This plan of care is archived, so this activity is view only.
              </p>
            )}
            {actionError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {actionError}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              {canPatientCompleteActivity(selected.planStatus) &&
                (selected.status === "completed" ? (
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() => setCompleted(selected, false)}
                    className={buttonClass("secondary")}
                  >
                    {busyId === selected.id ? "Saving…" : "Undo complete"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() => setCompleted(selected, true)}
                    className={buttonClass("primary")}
                  >
                    {busyId === selected.id ? "Saving…" : "Mark complete"}
                  </button>
                ))}
              {canPatientCompleteActivity(selected.planStatus) && feedbackDirty && (
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => saveFeedback(selected)}
                  className={buttonClass("secondary")}
                >
                  Save feedback
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className={buttonClass("ghost")}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
