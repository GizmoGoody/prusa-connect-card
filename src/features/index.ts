import { groupOf, isGroup, minimalGroup, type Config } from "@gizmogoody/card-package";
import type { Device } from "../printer/device";
import type { PrusaElement } from "./base";
import { PrusaCameras } from "./cameras";
import { PrusaHistory } from "./history";
import { PrusaMovement, PrusaNozzles, PrusaPrint, PrusaTemperatures, PrusaUtilities } from "./keyed";
import { PrusaLights } from "./lights";

export {
  PrusaCameras,
  PrusaHistory,
  PrusaLights,
  PrusaMovement,
  PrusaNozzles,
  PrusaPrint,
  PrusaTemperatures,
  PrusaUtilities,
};

// The features, in the order Home Assistant's feature picker lists them
export const FEATURES: Record<string, typeof PrusaElement> = Object.fromEntries(
  [
    PrusaPrint,
    PrusaTemperatures,
    PrusaHistory,
    PrusaNozzles,
    PrusaMovement,
    PrusaLights,
    PrusaUtilities,
    PrusaCameras,
  ].map((feature) => [feature.type, feature]),
);
export const FEATURE_TAGS = Object.keys(FEATURES);

/** Whether a feature fits beside the title (see besideTitle); Home Assistant's own features are one row and do. */
export const fitsBesideTitle = (feature: Config, device: Device): boolean =>
  FEATURES[`${feature?.type ?? ""}`.replace(/^custom:/, "")]?.besideTitle(feature, device) ?? true;

// The features that are tall (a picture, a graph), and whether each takes both columns by default
export const TALL_FEATURES: Record<string, boolean> = {
  [`custom:${PrusaCameras.type}`]: true,
  [`custom:${PrusaHistory.type}`]: false,
};

/** Check the settings of each of the card's features; a wrong option or value throws, naming what it can be. */
export function checkFeatures(features: unknown): void {
  if (!Array.isArray(features)) return;
  features.forEach((feature: Config, i) => {
    const type = `${feature?.type ?? ""}`;
    if (type.startsWith("custom:")) FEATURES[type.slice("custom:".length)]?.check(feature, `features[${i}]`);
  });
}

/**
 * A feature as a Save writes it: no setting at its default for the printer
 * (entityId: the card's entity), no compact switch that is off, and no empty
 * group. A feature that is not the card's stays as it is.
 */
export function minimalFeature(feature: Config, device: Device, entityId?: string): Config {
  const type = isGroup(feature) ? FEATURES[`${feature.type ?? ""}`.replace(/^custom:/, "")] : undefined;
  if (!type) return feature;
  const out = minimalGroup(feature, type.settings(device, entityId));
  const views: Config = { ...groupOf(out, "views") };
  const compact = Object.fromEntries(
    Object.entries(groupOf(views, "compact")).filter(([, on]) => on === true),
  );
  if (Object.keys(compact).length) views.compact = compact;
  else delete views.compact;
  if (Object.keys(views).length) out.views = views;
  else delete out.views;
  return out;
}
