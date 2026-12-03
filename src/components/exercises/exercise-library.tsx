"use client";

import { useMemo, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/page-header";
import {
  ALL_CATEGORIES,
  DETAILS_MAX_LENGTH,
  EXERCISE_CATEGORIES,
  NAME_MAX_LENGTH,
  UNCATEGORIZED,
  filterExercises,
} from "@/lib/activities-shared";

export type LibraryExercise = {
  id: string;
  name: string;
  details: string | null;
  category: string | null;
};

type Draft = { name: string; details: string; category: string };
const emptyDraft: Draft = { name: "", details: "", category: "" };

const input =
  "min-h-[44px] w-full rounded-lg border border-slate-300 bg-card px-3 py-2 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200";

export function ExerciseLibrary({
  initial,
  missingStarterCount,
}: {
  initial: LibraryExercise[];
  missingStarterCount: number;
}) {
  const [items, setItems] = useState(initial);
  const [missingStarter, setMissingStarter] = useState(missingStarterCount);
  const [category, setCategory] = useState<string>(ALL_CATEGORIES);
  const [query, setQuery] = useState("");
  // null = form closed, "new" = adding, otherwise the id being edited
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const visible = useMemo(
    () => filterExercises(items, { category, query }),
    [items, category, query]
  );

  function startAdd() {
    setDraft(emptyDraft);
    setError(null);
    setEditing("new");
  }

  function startEdit(e: LibraryExercise) {
    setDraft({ name: e.name, details: e.details ?? "", category: e.category ?? "" });
    setError(null);
    setEditing(e.id);
  }

  function cancel() {
    setEditing(null);
    setError(null);
  }

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const isNew = editing === "new";
      const res = await fetch(isNew ? "/api/exercises" : `/api/exercises/${editing}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not save the exercise.");
        return;
      }
      const saved: LibraryExercise = data.exercise;
      setItems((prev) =>
        isNew ? [...prev, saved] : prev.map((x) => (x.id === saved.id ? saved : x))
      );
      setEditing(null);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function addStarterSet() {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/exercises/starter", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not add the starter set.");
        return;
      }
      setItems(data.exercises);
      setMissingStarter(0);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(e: LibraryExercise) {
    if (
      !window.confirm(
        `Delete "${e.name}" from your library? Activities already assigned keep their own copy.`
      )
    ) {
      return;
    }
    setError(null);
    const res = await fetch(`/api/exercises/${e.id}`, { method: "DELETE" }).catch(() => null);
    if (!res || !res.ok) {
      setError("Could not delete the exercise.");
      return;
    }
    setItems((prev) => prev.filter((x) => x.id !== e.id));
    if (editing === e.id) setEditing(null);
  }

  const form = (
    <form
      onSubmit={save}
      className="space-y-4 rounded-xl border border-brand-100 bg-card p-5 shadow-sm"
      aria-label={editing === "new" ? "Add exercise" : "Edit exercise"}
    >
      <div className="space-y-1">
        <label htmlFor="ex-name" className="text-sm font-semibold">
          Name
        </label>
        <input
          id="ex-name"
          required
          maxLength={NAME_MAX_LENGTH}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          className={input}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="ex-category" className="text-sm font-semibold">
          Category <span className="font-normal text-ink-muted">(optional)</span>
        </label>
        <select
          id="ex-category"
          value={draft.category}
          onChange={(e) => setDraft({ ...draft, category: e.target.value })}
          className={input}
        >
          <option value="">No category</option>
          {EXERCISE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="ex-details" className="text-sm font-semibold">
          Details <span className="font-normal text-ink-muted">(how to do it)</span>
        </label>
        <textarea
          id="ex-details"
          rows={4}
          maxLength={DETAILS_MAX_LENGTH}
          value={draft.details}
          onChange={(e) => setDraft({ ...draft, details: e.target.value })}
          className={input}
        />
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className={buttonClass("primary")}>
          {busy ? "Saving…" : "Save exercise"}
        </button>
        <button type="button" onClick={cancel} className={buttonClass("secondary")}>
          Cancel
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1 space-y-1">
          <label htmlFor="lib-search" className="text-sm font-semibold">
            Search
          </label>
          <input
            id="lib-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or instructions"
            className={input}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="lib-category" className="text-sm font-semibold">
            Category
          </label>
          <select
            id="lib-category"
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
        {missingStarter > 0 && (
          <button
            type="button"
            onClick={addStarterSet}
            disabled={busy}
            className={buttonClass("secondary")}
          >
            {busy ? "Adding…" : "Add starter set"}
          </button>
        )}
        <button
          type="button"
          onClick={startAdd}
          disabled={editing === "new"}
          className={buttonClass("primary")}
        >
          Add exercise
        </button>
      </div>

      {editing === "new" && form}

      {error && editing === null && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <p className="text-sm text-ink-muted" aria-live="polite">
        {visible.length} of {items.length} exercises
      </p>

      {items.length === 0 ? (
        <EmptyState>
          Your library is empty. Add your first exercise, or use “Add starter
          set” to start with a ready-made list you can edit.
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState>No exercises match your search.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {visible.map((e) =>
            editing === e.id ? (
              <li key={e.id}>{form}</li>
            ) : (
              <li
                key={e.id}
                className="rounded-xl border border-brand-100 bg-card p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-semibold text-ink">{e.name}</h2>
                    {e.category && (
                      <span className="mt-1 inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-800">
                        {e.category}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(e)}
                      aria-label={`Edit ${e.name}`}
                      className={buttonClass("secondary", "!min-h-[40px] !px-3 !text-sm")}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(e)}
                      aria-label={`Delete ${e.name}`}
                      className={buttonClass("ghost", "!min-h-[40px] !px-3 !text-sm !text-red-700 hover:!bg-red-50")}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {e.details && <p className="mt-2 whitespace-pre-line text-ink-muted">{e.details}</p>}
              </li>
            )
          )}
        </ul>
      )}
    </div>
  );
}
