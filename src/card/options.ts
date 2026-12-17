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
export const OWN_KEYS = ["style", "features_style", "enabled_color", "status_badge", "connection_badge", "progress_edge", "views", "last_feature_full_width"];

/**
 * How the card shows its features: collapsed (the title row, and the first
 * feature beside it when that feature fits there), expanded (every
 * feature), or compact (the title row and the features whose views.compact
 * option asks for them: print_start while a print is under way, print_end
 * otherwise).
 */
export type View = "collapsed" | "compact" | "expanded";
export const VIEWS: View[] = ["collapsed", "compact", "expanded"];

// The card's views options (views:), each value's label, and the defaults
export const CARD_LOADS: [string, string][] = [["collapsed", "Collapsed"], ["compact", "Compact"], ["expanded", "Expanded"]];
export const PRINT_STARTS: [string, string][] = [["none", "Do nothing"], ["compact", "Compact"], ["expanded", "Expanded"]];
export const PRINT_ENDS: [string, string][] = [["none", "Do nothing"], ["compact", "Compact"], ["collapsed", "Collapsed"]];
const VIEW_CHOICES: Record<string, [string, string][]> = { card_load: CARD_LOADS, print_start: PRINT_STARTS, print_end: PRINT_ENDS };
export const VIEW_DEFAULTS: Record<string, string> = { card_load: "collapsed", print_start: "expanded", print_end: "collapsed" };

/** The card's views options: as set, or their defaults. */
export const viewOptions = (config?: Config): Record<string, string> => Object.fromEntries(Object.entries(VIEW_CHOICES).map(([key, choices]) =>
  [key, choices.some(([id]) => id === config?.views?.[key]) ? config!.views[key] : VIEW_DEFAULTS[key]]));

// A print's moments, as each feature's views.compact options name them
export type Moment = "print_start" | "print_end";
/** Whether a feature shows in the compact view for a print's start or end. */
export const inCompact = (feature: Config | undefined, moment: Moment): boolean => feature?.views?.compact?.[moment] === true;

/**
 * The card's own actions, for the tile card's tap_action and the other
 * gestures: show the compact view, show the expanded view, or step through
 * the views. Showing the view already shown collapses the card.
 */
export const VIEW_ACTIONS: Record<string, "compact" | "expanded" | "cycle"> = {
  "view-compact": "compact", "view-expanded": "expanded", "view-cycle": "cycle",
};
// Each gesture's action key, as the tile card's, and the card's default for it (else the tile card's)
export const GESTURES: { action: string; default?: string }[] = [
  { action: "tap_action", default: "view-compact" },
  { action: "double_tap_action", default: "view-expanded" },
  { action: "hold_action" },
  { action: "icon_tap_action" },
  { action: "icon_double_tap_action" },
  { action: "icon_hold_action" },
];
/** A gesture's action: as set, or the card's default for it. */
export const gestureAction = (config: Config | undefined, action: string): Config | undefined => {
  const fallback = GESTURES.find((g) => g.action === action)?.default;
  return config?.[action] ?? (fallback ? { action: fallback } : undefined);
};

/** Whether anything can change the card's view: a print's start or end, or a gesture. */
export function viewChanges(config?: Config): boolean {
  const views = viewOptions(config);
  return views.print_start !== "none" || views.print_end !== "none"
    || GESTURES.some((g) => VIEW_ACTIONS[gestureAction(config, g.action)?.action] !== undefined);
}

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
  if (config.views !== undefined && (typeof config.views !== "object" || Array.isArray(config.views))) {
    throw new Error("views must be a set of options, such as print_start: compact");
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
 * The tile card inside the card: a gesture set to one of the card's
 * actions (see VIEW_ACTIONS) is passed on as an action the card handles,
 * and only the features of the view are passed on (see View), in their
 * order; printing says which compact view. With the features inline, the
 * first of them sits beside the title when it fits there (fits: one row at
 * half width); when it does not, the place beside the title stays empty
 * and every feature goes below the title (the card arranges them there in
 * two columns, see the card's _placeFeatures). Collapsed shows only the
 * feature beside the title, if any.
 */
export function innerTileConfig(config: Config, view: View, printing = false, fits: (feature: Config) => boolean = () => true): Config {
  const tile = tileConfig(config);
  for (const g of GESTURES) {
    const action = VIEW_ACTIONS[gestureAction(config, g.action)?.action];
    if (action) tile[g.action] = { action: "fire-dom-event", prusa_connect_card: action };
  }
  const features: Config[] = Array.isArray(config.features) ? config.features : [];
  const moment: Moment = printing ? "print_start" : "print_end";
  const shown = view === "expanded" ? features
    : view === "collapsed" ? features.slice(0, 1)
      : features.filter((f) => inCompact(f, moment));
  const inline = tile.features_position === "inline";
  const beside = inline && shown.length > 0 && fits(shown[0]);
  if (inline && !beside) tile.features_position = "bottom";
  tile.features = view === "collapsed" ? (beside ? shown : []) : shown;
  return tile;
}

/**
 * The configuration as the editor saves it: every option at its default
 * left out (the card applies the default), and the options that matter only
 * with a style or a door left out without one.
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
  const views = Object.fromEntries(Object.entries(viewOptions(c)).filter(([key, value]) => value !== VIEW_DEFAULTS[key]));
  if (Object.keys(views).length) c.views = views;
  else delete c.views;
  for (const g of GESTURES) if (g.default && same(c[g.action], { action: g.default })) delete c[g.action];
  if (c.last_feature_full_width !== false || (c.features_position ?? DEFAULT_FEATURES_POSITION) !== "inline") delete c.last_feature_full_width;
  if (c.features_position === DEFAULT_FEATURES_POSITION) delete c.features_position;
  if (same(c.name, DEFAULT_NAME)) delete c.name;
  if (c.vertical === false) delete c.vertical;
  if (same(c.state_content, DEFAULT_STATE_CONTENT)) delete c.state_content;
  if (Array.isArray(c.features) && !c.features.length) delete c.features;
  return c;
}
