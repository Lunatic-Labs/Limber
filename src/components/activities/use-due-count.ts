"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ACTIVITIES_CHANGED_EVENT, browserZone } from "./activity-ui";

// How many of the patient's activities are due today and not completed.
// Refreshes on navigation, when the tab regains focus, once a minute (the
// day can roll over), and right after the patient completes/undoes one.
// Failures just leave the last known count (or none).
export function useDueActivityCount(enabled: boolean): number {
  const [count, setCount] = useState(0);
  const pathname = usePathname();

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const res = await fetch(`/api/activities/badge?tz=${encodeURIComponent(browserZone())}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && typeof data.count === "number") setCount(data.count);
      } catch {
        /* keep the last count */
      }
    };
    refresh();
    const interval = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    window.addEventListener(ACTIVITIES_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(ACTIVITIES_CHANGED_EVENT, refresh);
    };
  }, [enabled, pathname]);

  return enabled ? count : 0;
}
