"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import {
  ALL_CATEGORIES,
  DETAILS_MAX_LENGTH,
  EXERCISE_CATEGORIES,
  MAX_ACTIVITIES_PER_ASSIGNMENT,
  MAX_DATES_PER_ASSIGNMENT,
  NAME_MAX_LENGTH,
  UNCATEGORIZED,
  filterExercises,
  generateDates,
  isValidDay,
  localDay,
  validateAssignment,
} from "@/lib/activities-shared";

type LibraryExercise = {
  id: string;
  name: string;
  details: string | null;
  category: string | null;
};

// An activity being assigned: a COPY of a library exercise (or a one-off),
// editable before sending. Editing it never touches the library.
type Item = { key: string; exerciseId: string | null; name: string; details: string };

const input =
  "min-h-[44px] w-full rounded-lg border border-slate-300 bg-card px-3 py-2 text-base focus:border-brand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200";
const card = "space-y-4 rounded-xl border border-brand-100 bg-card p-5 shadow-sm";

function formatDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function AssignForm({
  planId,
  library,
  backHref,
}: {
  planId: string;
  library: LibraryExercise[];
  backHref: string;
}) {
  const router = useRouter();
  const [today, setToday] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [dates, setDates] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL_CATEGORIES);
  const [dateInput, setDateInput] = useState("");
  const [seriesStart, setSeriesStart] = useState("");
  const [seriesEvery, setSeriesEvery] = useState(2);
  const [seriesCount, setSeriesCount] = useState(4);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // The physician's own calendar day; set after mount to avoid a
  // server/browser mismatch.
  useEffect(() => {
    const t = localDay(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
    setToday(t);
    setSeriesStart((s) => s || t);
  }, []);

  const visible = useMemo(
    () => filterExercises(library, { category, query }),
    [library, category, query]
  );

  const selectedIds = new Set(items.map((i) => i.exerciseId).filter(Boolean));

  function toggleExercise(e: LibraryExercise) {
    setItems((prev) =>
      prev.some((i) => i.exerciseId === e.id)
        ? prev.filter((i) => i.exerciseId !== e.id)
        : [...prev, { key: crypto.randomUUID(), exerciseId: e.id, name: e.name, details: e.details ?? "" }]
    );
  }

  function addOneOff() {
    setItems((prev) => [...prev, { key: crypto.randomUUID(), exerciseId: null, name: "", details: "" }]);
  }

  function updateItem(key: string, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function addDates(days: string[]) {
    setDates((prev) => [...new Set([...prev, ...days])].sort());
  }

  function addSingleDate() {
    if (!isValidDay(dateInput) || dateInput < today) {
      setError("Choose a date that is today or later.");
      return;
    }
    setError(null);
    addDates([dateInput]);
    setDateInput("");
  }

  function addSeries() {
    const series = generateDates(seriesStart, seriesEvery, seriesCount);
    if (!series || seriesStart < today) {
      setError(
        `Choose a start date of today or later, repeating every 1–30 days, 1–${MAX_DATES_PER_ASSIGNMENT} times.`
      );
      return;
    }
    setError(null);
    addDates(series);
  }

  const total = items.length * dates.length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      activities: items.map((i) => ({ exerciseId: i.exerciseId, name: i.name, details: i.details })),
      dates,
    };
    // Same rules the server applies, so mistakes show up before sending.
    const check = validateAssignment(payload, today);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/plans/${planId}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not assign the activities.");
        return;
      }
      router.push(backHref);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {/* 1. Choose activities */}
      <section className={card} aria-labelledby="assign-pick">
        <h2 id="assign-pick" className="text-lg font-semibold">
          1. Choose activities
        </h2>

        {library.length > 0 && (
          <>
            <div className="flex flex-wrap gap-3">
              <div className="min-w-[12rem] flex-1 space-y-1">
                <label htmlFor="assign-search" className="text-sm font-semibold">
                  Search your library
                </label>
                <input
                  id="assign-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className={input}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="assign-category" className="text-sm font-semibold">
                  Category
                </label>
                <select
                  id="assign-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={input}
                >
                  <option value={ALL_CATEGORIES}>All categories</option>
                  {EXERCISE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value={UNCATEGORIZED}>No category</option>
                </select>
              </div>
            </div>
            <ul className="max-h-72 divide-y divide-brand-100 overflow-y-auto rounded-lg border border-brand-100">
              {visible.length === 0 && (
                <li className="px-3 py-3 text-sm text-ink-muted">No exercises match.</li>
              )}
              {visible.map((ex) => {
                const picked = selectedIds.has(ex.id);
                return (
                  <li key={ex.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-medium">{ex.name}</p>
                      {ex.category && <p className="text-xs text-ink-muted">{ex.category}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleExercise(ex)}
                      aria-pressed={picked}
                      aria-label={`${picked ? "Remove" : "Add"} ${ex.name}`}
                      className={buttonClass(picked ? "primary" : "secondary", "!px-3 !text-sm")}
                    >
                      {picked ? "Added" : "Add"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {library.length === 0 && (
          <p className="text-sm text-ink-muted">
            Your library is empty. Add a one-off activity below, or fill your library first.
          </p>
        )}

        <button type="button" onClick={addOneOff} className={buttonClass("secondary")}>
          Add a one-off activity
        </button>

        {items.length > 0 && (
          <div className="space-y-4 border-t border-brand-100 pt-4">
            <h3 className="text-sm font-semibold">
              Selected ({items.length}/{MAX_ACTIVITIES_PER_ASSIGNMENT}) — edit the details for this
              patient if needed
            </h3>
            {items.map((item, idx) => (
              <div key={item.key} className="space-y-2 rounded-lg bg-brand-50 p-3">
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <label htmlFor={`name-${item.key}`} className="text-sm font-semibold">
                      Name
                    </label>
                    <input
                      id={`name-${item.key}`}
                      value={item.name}
                      maxLength={NAME_MAX_LENGTH}
                      onChange={(e) => updateItem(item.key, { name: e.target.value })}
                      className={input}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((i) => i.key !== item.key))}
                    aria-label={`Remove activity ${idx + 1}`}
                    className={buttonClass("ghost", "!min-h-[44px] !px-3 !text-sm !text-red-700 hover:!bg-red-50")}
                  >
                    Remove
                  </button>
                </div>
                <div className="space-y-1">
                  <label htmlFor={`details-${item.key}`} className="text-sm font-semibold">
                    Details{" "}
                    <span className="font-normal text-ink-muted">
                      (e.g. 3 x 10, hold 30 s, 2x/day)
                    </span>
                  </label>
                  <textarea
                    id={`details-${item.key}`}
                    rows={3}
                    value={item.details}
                    maxLength={DETAILS_MAX_LENGTH}
                    onChange={(e) => updateItem(item.key, { details: e.target.value })}
                    className={input}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Choose dates */}
      <section className={card} aria-labelledby="assign-dates">
        <h2 id="assign-dates" className="text-lg font-semibold">
          2. Choose due dates
        </h2>
        <p className="text-sm text-ink-muted">
          Each selected activity is created once for every date.
        </p>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label htmlFor="assign-date" className="text-sm font-semibold">
              Single date
            </label>
            <input
              id="assign-date"
              type="date"
              min={today || undefined}
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className={input}
            />
          </div>
          <button type="button" onClick={addSingleDate} className={buttonClass("secondary")}>
            Add date
          </button>
        </div>

        <div role="group" aria-labelledby="assign-repeat" className="space-y-2 rounded-lg bg-brand-50 p-3">
          <p id="assign-repeat" className="text-sm font-semibold">
            Repeat shortcut
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label htmlFor="series-start" className="text-sm">
                Starting
              </label>
              <input
                id="series-start"
                type="date"
                min={today || undefined}
                value={seriesStart}
                onChange={(e) => setSeriesStart(e.target.value)}
                className={input}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="series-every" className="text-sm">
                Every (days)
              </label>
              <input
                id="series-every"
                type="number"
                min={1}
                max={30}
                value={seriesEvery}
                onChange={(e) => setSeriesEvery(Number(e.target.value))}
                className={`${input} w-24`}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="series-count" className="text-sm">
                Times
              </label>
              <input
                id="series-count"
                type="number"
                min={1}
                max={MAX_DATES_PER_ASSIGNMENT}
                value={seriesCount}
                onChange={(e) => setSeriesCount(Number(e.target.value))}
                className={`${input} w-24`}
              />
            </div>
            <button type="button" onClick={addSeries} className={buttonClass("secondary")}>
              Add these dates
            </button>
          </div>
        </div>

        {dates.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Selected dates">
            {dates.map((d) => (
              <li
                key={d}
                className="flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1 text-sm text-brand-900"
              >
                {formatDay(d)}
                <button
                  type="button"
                  onClick={() => setDates((prev) => prev.filter((x) => x !== d))}
                  aria-label={`Remove ${formatDay(d)}`}
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-brand-100"
                >
                  <span aria-hidden>×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={submitting || items.length === 0 || dates.length === 0}
          className={buttonClass("primary")}
        >
          {submitting
            ? "Assigning…"
            : total > 0
              ? `Assign ${total} ${total === 1 ? "activity" : "activities"}`
              : "Assign"}
        </button>
        <Link href={backHref} className={buttonClass("secondary")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
