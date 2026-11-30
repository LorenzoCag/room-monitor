import { useEffect, useState } from "react";

/**
 * Current time in ms, re-rendering every `intervalMs`.
 * Starts at 0 and is set right after mount, so nothing time-dependent is
 * baked into the prerendered HTML. Only read it once data has loaded.
 */
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}
