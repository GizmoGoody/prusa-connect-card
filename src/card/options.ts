// The card's own options: their values, defaults, checks, and the tile
// card's options as the card passes them on.
import { ENABLED_COLOR } from "../const";
import { same, type Config, type HomeAssistant } from "../ha";
import { deviceOf, type Device } from "../printer/device";
import { FAMILY_IDS } from "../printer/families";
import { DEFAULT_REFLECTIONS, lookOf, STYLE_KEYS, styleOptions } from "../printer/look";

// The same keys and values as the xTool, SVS and Lampster cards
export const FEATURES_STYLES: [string, string][] = [["match", "Match style"], ["flat", "Flat"], ["console", "Console"]];
export const DEFAULT_FEATURES_STYLE = "console";
// How far a features style's patch or channel reaches around each control (px)
export const CHANNEL_PAD: Record<string, number> = { match: 0, flat: 2, console: 3 };

// Each status the status badge can show: [id, label, whether the printer has it]
const STATUS_BADGES: [string, string, (device: Device) => boolean][] = [
  ["active_tool", "Active tool", (device) => device.tools.length > 1],
  ["server_update", "Prusa Connect update available", (device) => !!device.roles.server],
];
const DEFAULT_STATUS_BADGES = ["active_tool", "server_update"];
export const statusBadgesOf = (hass: HomeAssistant | undefined, entityId?: string) => {
  const device = deviceOf(hass, entityId);
  return STATUS_BADGES.filter(([, , has]) => has(device));
};
export const defaultStatusBadges = (hass: HomeAssistant | undefined, entityId?: string): string[] =>
  DEFAULT_STATUS_BADGES.filter((id) => statusBadgesOf(hass, entityId).some(([badge]) => badge === id));

export const EDGES: [string, string][] = [["none", "None"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"], ["around", "Around the card"]];
export const DIRECTIONS: [string, string][] = [["clockwise", "Clockwise"], ["counterclockwise", "Counterclockwise"]];
export const SHOW_WHILE: [string, string][] = [["printing", "Printing"], ["paused", "Paused"], ["attention", "Attention"], ["finished", "Finished"], ["error", "Error"]];
export const PROGRESS_DEFAULTS: Config = {
  edge: "top", thickness: 4, starts_at: 0, ends_at: 100, direction: "clockwise", color: "state",
  show_percentage: false, show_while: ["printing", "paused"],
};
export const progressOptions = (config?: Config): Config => ({ ...PROGRESS_DEFAULTS, ...(config?.progress_edge ?? {}) });

// Options this card adds to the tile card's
export const OWN_KEYS = ["style", "features_style", "enabled_color", "status_badge", "connection_badge", "progress_edge", "collapsible",
  "expanded_at_load", "when_print_starts", "when_print_ends", "tap_view", "double_tap_view", "hold_view",
  "icon_tap_view", "icon_double_tap_view", "icon_hold_view", "last_feature_full_width"];

/**
 * How a collapsible card shows its features: collapsed (the title row, and
 * the first feature beside it when the features are inline), expanded
 * (every feature), or compact for a print's start or end (the title row
 * and the features whose own option asks to be shown then).
 */
export type View = "collapsed" | "expanded" | "compact_start" | "compact_end";
export const VIEWS: View[] = ["collapsed", "expanded", "compact_start", "compact_end"];

// What a print's start and end do to the view, and each feature's option for each compact view
export const PRINT_STARTS: [string, string][] = [["nothing", "Do nothing"], ["compact", "Compact"], ["expand", "Expand"]];
export const PRINT_ENDS: [string, string][] = [["nothing", "Do nothing"], ["compact", "Compact"], ["collapse", "Collapse"]];
export const COMPACT_KEYS: Record<"compact_start" | "compact_end", string> = {
  compact_start: "compact_when_print_starts", compact_end: "compact_when_print_ends",
};

/** What a print's start and end do: as chosen, or Expand and Collapse. */
export const printActions = (config?: Config): { starts: string; ends: string } => ({
  starts: PRINT_STARTS.some(([id]) => id === config?.when_print_starts) ? config!.when_print_starts : "expand",
  ends: PRINT_ENDS.some(([id]) => id === config?.when_print_ends) ? config!.when_print_ends : "collapse",
});

/**
 * What a tap, double tap or hold on a collapsible card, or on its icon, does: show the
 * compact view (the one for a print start while a print is under way, the
 * one for a print end otherwise), show the expanded view, step through the
 * views, or the tile card's own action for that gesture (under
 * Interactions). Showing the view already shown collapses the card.
 */
export const GESTURE_VIEWS: [string, string][] = [
  ["compact", "Compact view"], ["expanded", "Expanded view"], ["cycle", "Cycle through the views"], ["action", "Home Assistant action"], ["nothing", "Nothing"],
];
// Each gesture's option, the tile card's action it replaces, and its default
export const GESTURES: { key: string; action: string; default: string }[] = [
  { key: "tap_view", action: "tap_action", default: "compact" },
  { key: "double_tap_view", action: "double_tap_action", default: "expanded" },
  { key: "hold_view", action: "hold_action", default: "action" },
  { key: "icon_tap_view", action: "icon_tap_action", default: "action" },
  { key: "icon_double_tap_view", action: "icon_double_tap_action", default: "action" },
  { key: "icon_hold_view", action: "icon_hold_action", default: "action" },
];
/** What each gesture does: as chosen, or its default. */
export const gestureViews = (config?: Config): Record<string, string> => Object.fromEntries(GESTURES.map((g) =>
  [g.key, GESTURE_VIEWS.some(([id]) => id === config?.[g.key]) ? config![g.key] : g.default]));

export const DEFAULT_FEATURES_POSITION = "inline";
// The printer's name (its device's), not the State sensor's
const DEFAULT_NAME = { type: "device" };
const DEFAULT_STATE_CONTENT = ["state", "progress", "time_remaining"];

/** Check the card's own options; a wrong one throws, with what is wrong. */
export function checkConfig(config: Config): void {
  if (!config?.entity) throw new Error("Choose a printer: its State sensor from the Prusa Connect integration");
  if (config.style !== undefined && (typeof config.style !== "object" || Array.isArray(config.style))) {
    throw new Error("style must be a set of options, such as family: core");
  }
  if (config.style?.family !== undefined && !FAMILY_IDS.includes(config.style.family)) throw new Error(`Unknown style family: ${config.style.family}`);
  if (config.features_style !== undefined && !FEATURES_STYLES.some(([id]) => id === config.features_style)) {
    throw new Error(`Unknown features_style: ${config.features_style}`);
  }
  if (config.progress_edge !== undefined && (typeof config.progress_edge !== "object" || Array.isArray(config.progress_edge))) {
    throw new Error("progress_edge must be a set of options, such as edge: top");
  }
  const edge = progressOptions(config).edge;
  if (!EDGES.some(([id]) => id === edge)) throw new Error(`Unknown progress edge: ${edge}`);
}

/** The tile card's own options (as its editor shows them), with the card's defaults. */
export function tileConfig(config: Config): Config {
  const tile: Config = { ...config, type: "tile" };
  for (const key of OWN_KEYS) delete tile[key];
  delete tile.show_entity_picture;
  tile.features_position ??= DEFAULT_FEATURES_POSITION;
  tile.name ??= DEFAULT_NAME;
  tile.state_content ??= DEFAULT_STATE_CONTENT;
  return tile;
}

/**
 * The tile card inside the card: with Collapsible, a tap, double tap or
 * hold on the card does what the card's options for it say (see
 * GESTURE_VIEWS) instead of the tile card's action, unless the option is
 * the Home Assistant action, and only the
 * features of its view are passed on (see View), in their order. With the
 * features inline, the first of them sits beside the title when it fits
 * there (fits: one row at half width); when it does not, the place beside
 * the title stays empty and every feature goes below the title (the card
 * arranges them there in two columns, see the card's _placeFeatures).
 * Collapsed shows only the feature beside the title, if any.
 */
export function innerTileConfig(config: Config, view: View, fits: (feature: Config) => boolean = () => true): Config {
  const tile = tileConfig(config);
  const features: Config[] = Array.isArray(config.features) ? config.features : [];
  const collapsible = config.collapsible !== false;
  if (collapsible) {
    const views = gestureViews(config);
    for (const g of GESTURES) {
      const view = views[g.key];
      if (view === "nothing") tile[g.action] = { action: "none" };
      else if (view !== "action") tile[g.action] = { action: "fire-dom-event", prusa_connect_card: view };
    }
  }
  const shown = !collapsible || view === "expanded" ? features
    : view === "collapsed" ? features.slice(0, 1)
      : features.filter((f) => f?.[COMPACT_KEYS[view]] === true);
  const inline = tile.features_position === "inline";
  const beside = inline && shown.length > 0 && fits(shown[0]);
  if (inline && !beside) tile.features_position = "bottom";
  tile.features = collapsible && view === "collapsed" ? (beside ? shown : []) : shown;
  return tile;
}

/**
 * The configuration as the editor saves it: every option at its default
 * left out (the card applies the default), and the options that matter only
 * with a style, a door or a collapsible card left out without one.
 */
export function minimal(config: Config, hass?: HomeAssistant): Config {
  const c: Config = { ...config };
  if (c.style && typeof c.style === "object" && !Array.isArray(c.style)) {
    const own: Config = { ...c.style };
    if (!FAMILY_IDS.includes(own.family) || (hass && own.family === deviceOf(hass, c.entity).profile.family)) delete own.family;
    for (const key of ["frame", "door"]) {
      if (typeof own[key] !== "string" || !own[key].trim()) delete own[key];
      else own[key] = own[key].trim();
    }
    const door = hass ? !!lookOf(styleOptions({ ...c, style: own }, hass), hass)?.door : true;
    if (!door || !Number.isFinite(own.reflections) || own.reflections === DEFAULT_REFLECTIONS) delete own.reflections;
    if (!door || own.status_bar !== false) delete own.status_bar;
    for (const key of Object.keys(own)) if (!STYLE_KEYS.includes(key)) delete own[key];
    if (Object.keys(own).length) c.style = own;
    else delete c.style;
  } else {
    delete c.style;
  }
  const styled = hass ? !!lookOf(styleOptions(c, hass), hass) : true;
  if (!styled || c.features_style === DEFAULT_FEATURES_STYLE || !FEATURES_STYLES.some(([id]) => id === c.features_style)) delete c.features_style;
  if (!c.enabled_color || c.enabled_color === ENABLED_COLOR) delete c.enabled_color;
  if (!Array.isArray(c.status_badge) || (hass && same(c.status_badge, defaultStatusBadges(hass, c.entity)))) delete c.status_badge;
  if (c.connection_badge !== false) delete c.connection_badge;
  if (c.progress_edge && typeof c.progress_edge === "object") {
    const edge = Object.fromEntries(Object.entries(c.progress_edge).filter(([key, value]) => !same(value, PROGRESS_DEFAULTS[key])));
    if (Object.keys(edge).length) c.progress_edge = edge;
    else delete c.progress_edge;
  }
  if (c.collapsible !== false) delete c.collapsible;
  if (c.collapsible === false || c.expanded_at_load !== true) delete c.expanded_at_load;
  const actions = printActions(c);
  if (c.collapsible !== false && actions.starts !== "expand") c.when_print_starts = actions.starts;
  else delete c.when_print_starts;
  if (c.collapsible !== false && actions.ends !== "collapse") c.when_print_ends = actions.ends;
  else delete c.when_print_ends;
  const views = gestureViews(c);
  for (const g of GESTURES) {
    if (c.collapsible !== false && views[g.key] !== g.default) c[g.key] = views[g.key];
    else delete c[g.key];
  }
  if (c.last_feature_full_width !== false || (c.features_position ?? DEFAULT_FEATURES_POSITION) !== "inline") delete c.last_feature_full_width;
  if (c.features_position === DEFAULT_FEATURES_POSITION) delete c.features_position;
  if (same(c.name, DEFAULT_NAME)) delete c.name;
  if (c.vertical === false) delete c.vertical;
  if (same(c.state_content, DEFAULT_STATE_CONTENT)) delete c.state_content;
  if (Array.isArray(c.features) && !c.features.length) delete c.features;
  return c;
}
