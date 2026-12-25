// A feature's editor kept in step with the card's YAML. Home Assistant keeps
// its own copy of an open feature's configuration and gives it to the
// feature's editor when the visual editor comes back, even after the
// feature was changed in the card's YAML. The card's editor notes each
// feature's change here, and the feature's editor takes the latest.
import type { Config } from "@gizmogoody/card-package";

// Each feature as it was, by its key, to what it became
const changed = new Map<string, Config>();

/** A key that ignores the order of the keys. */
const keyOf = (value: unknown): string =>
  JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

/** Note each feature changed in place (the same type at the same position). */
export function noteFeatures(before: unknown, after: unknown): void {
  if (!Array.isArray(before) || !Array.isArray(after)) return;
  before.forEach((old: Config, i) => {
    const now: Config | undefined = after[i];
    if (now && old && now.type === old.type && keyOf(now) !== keyOf(old)) changed.set(keyOf(old), now);
  });
}

/** The latest configuration of a feature given as it once was, or undefined when it has not changed since. */
export function latestOf(config: Config): Config | undefined {
  let latest: Config | undefined;
  for (let key = keyOf(config); changed.has(key); key = keyOf(latest)) {
    latest = changed.get(key)!;
    changed.delete(key);
  }
  return latest;
}
