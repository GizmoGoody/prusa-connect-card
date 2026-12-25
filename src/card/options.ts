// The card's own options: their values, defaults, checks, and the tile
// card's options as the card passes them on.
import {
  barEntities,
  checkProgress,
  minimalProgress,
  progressOptions,
  readEntities,
  type ProgressOptions,
} from "@gizmogoody/card-package";
import {
  checkOptions,
  groupOf,
  isGroup,
  minimalOptions,
  minimalTile,
  optionsOf,
  same,
  type Config,
  type HomeAssistant,
  type OptionGroups,
} from "@gizmogoody/card-package";
import { ENABLED_COLOR } from "../const";
import { minimalFeature } from "../features";
import { deviceOf } from "../printer/device";
import { FAMILY_OPTIONS } from "../printer/families";
import { DEFAULT_REFLECTIONS, lookOf, styleOptions } from "../printer/look";

// The same keys and values as the xTool, SVS and Lampster cards
export const FEATURES_STYLES: [string, string][] = [
  ["match", "Match style"],
  ["flat", "Flat"],
  ["console", "Console"],
];
export const DEFAULT_FEATURES_STYLE = "console";

// How far a features style's patch or channel reaches around each control (px)
export const CHANNEL_PAD: Record<string, number> = { match: 0, flat: 2, console: 3 };

// Each status the status badge can show, offered for every printer: the badge shows the first chosen that applies
export const STATUS_BADGES: [string, string][] = [
  ["active_tool", "Active tool"],
  ["server_update", "Prusa Connect update available"],
];

// The badges on the card's icon (badges), and how the features look and sit (features_options)
export const badgeOptions = (config?: Config): Config => optionsOf(config, "badges", cardGroups());
export const featuresOptions = (config?: Config): Config =>
  optionsOf(config, "features_options", cardGroups());

// The progress edge: the shared progress bar (see @gizmogoody/card-package), with the card's own defaults
export const PROGRESS_DEFAULTS = { enabled: true, path: "top", track: "match", color: "state" } as const;
// The progress edge's own text items, after Progress: name and label
export const PROGRESS_ITEMS: [string, string][] = [["remaining", "Time remaining"]];
// The printer states the progress edge shows in, unless its visibility says otherwise
export const PROGRESS_STATES = ["printing", "paused"];
/** The progress edge's options now: each option set to an entity read from its state, and the defaults filled in. */
export const progressOf = (config?: Config, hass?: HomeAssistant): ProgressOptions =>
  progressOptions(readEntities(groupOf(config, "progress_edge"), hass), PROGRESS_DEFAULTS as Config);
/** The entities the progress edge's options are set to, so the card updates when one changes. */
export const progressEntities = (config?: Config): string[] => barEntities(groupOf(config, "progress_edge"));

/** The progress edge's visibility conditions: as given (empty: always), or while the printer's state is printing or paused. */
export function progressVisibility(config: Config | undefined, hass: HomeAssistant | undefined): unknown[] {
  const given = groupOf(config, "progress_edge").visibility;
  if (Array.isArray(given)) return given;
  const entity = config?.entity ? (deviceOf(hass, config.entity).roles.state ?? config.entity) : undefined;
  return entity ? [{ condition: "state", entity, state: PROGRESS_STATES }] : [];
}

// Options this card adds to the tile card's
export const OWN_KEYS = ["style", "features_options", "badges", "progress_edge", "views"];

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
export const CARD_LOADS: [string, string][] = [
  ["collapsed", "Collapsed"],
  ["compact", "Compact"],
  ["expanded", "Expanded"],
];
export const PRINT_STARTS: [string, string][] = [
  ["none", "Do nothing"],
  ["compact", "Compact"],
  ["expanded", "Expanded"],
];
export const PRINT_ENDS: [string, string][] = [
  ["none", "Do nothing"],
  ["compact", "Compact"],
  ["collapsed", "Collapsed"],
];
const VIEW_CHOICES: Record<string, [string, string][]> = {
  card_load: CARD_LOADS,
  print_start: PRINT_STARTS,
  print_end: PRINT_ENDS,
};
export const VIEW_DEFAULTS: Record<string, string> = {
  card_load: "collapsed",
  print_start: "expanded",
  print_end: "collapsed",
};

/** The card's views options: as set, or their defaults. */
export const viewOptions = (config?: Config): Record<string, string> =>
  optionsOf(config, "views", cardGroups());

// A print's moments, as each feature's views.compact options name them
export type Moment = "print_start" | "print_end";
/** Whether a feature shows in the compact view for a print's start or end. */
export const inCompact = (feature: Config | undefined, moment: Moment): boolean =>
  feature?.views?.compact?.[moment] === true;

/**
 * The card's own actions, for the tile card's tap_action and the other
 * gestures: show the compact view, show the expanded view, or step through
 * the views. Showing the view already shown collapses the card.
 */
export const VIEW_ACTIONS: Record<string, "compact" | "expanded" | "cycle"> = {
  "view-compact": "compact",
  "view-expanded": "expanded",
  "view-cycle": "cycle",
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
  return (
    views.print_start !== "none" ||
    views.print_end !== "none" ||
    GESTURES.some((g) => VIEW_ACTIONS[gestureAction(config, g.action)?.action] !== undefined)
  );
}

export const DEFAULT_FEATURES_POSITION = "inline";
// The printer's name (its device's), not the State sensor's
const DEFAULT_NAME = { type: "device" };
const DEFAULT_STATE_CONTENT = ["state", "progress", "time_remaining"];

/**
 * The card's own groups of options (all but progress_edge, which the
 * progress bar checks): the values each takes, its default, and when it
 * does anything. hass gives the printer, for the defaults that depend on
 * it; without it, every option does something.
 */
export function cardGroups(hass?: HomeAssistant): OptionGroups {
  const look = (c: Config) => (hass ? lookOf(styleOptions(c, hass), hass) : undefined);
  const door = (c: Config) => !hass || !!look(c)?.door;
  const inline = (c: Config) => (c.features_position ?? DEFAULT_FEATURES_POSITION) === "inline";
  return {
    style: {
      family: {
        choices: FAMILY_OPTIONS,
        ...(hass ? { default: (c: Config) => deviceOf(hass, c.entity).profile.family } : {}),
      },
      frame: { type: "text" },
      door: { type: "text" },
      reflections: { type: "number", default: DEFAULT_REFLECTIONS, needs: door },
      status_bar: { type: "boolean", default: true, needs: door },
    },
    features_options: {
      title_row: { type: "boolean", default: false, needs: inline },
      last_full_width: { type: "boolean", default: true, needs: inline },
      style: { choices: FEATURES_STYLES, default: DEFAULT_FEATURES_STYLE, needs: (c) => !hass || !!look(c) },
      enabled_color: { type: "text", default: ENABLED_COLOR },
    },
    badges: {
      status: { choices: STATUS_BADGES, list: true, default: STATUS_BADGES.map(([id]) => id) },
      connection: { type: "boolean", default: true },
    },
    views: Object.fromEntries(
      Object.entries(VIEW_CHOICES).map(([key, choices]) => [key, { choices, default: VIEW_DEFAULTS[key] }]),
    ),
  };
}

/** Check the card's own options; a wrong one throws, naming what it can be. */
export function checkConfig(config: Config): void {
  if (!config?.entity)
    throw new Error("Choose a printer: its State sensor from the Prusa Connect integration");
  checkOptions(config, cardGroups());
  checkProgress(
    config.progress_edge,
    "progress_edge",
    ["state"],
    true,
    PROGRESS_ITEMS.map(([item]) => item),
  );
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
 * order; printing says which compact view. With the features inline and
 * features_options.title_row on, the first of them sits beside the title when it fits there (fits: one row at
 * half width); when it does not, the place beside the title stays empty
 * and every feature goes below the title (the card arranges them there in
 * two columns, see the card's _placeFeatures). Collapsed shows only the
 * feature beside the title, if any.
 */
export function innerTileConfig(
  config: Config,
  view: View,
  printing = false,
  fits: (feature: Config) => boolean = () => true,
): Config {
  const tile = tileConfig(config);
  for (const g of GESTURES) {
    const action = VIEW_ACTIONS[gestureAction(config, g.action)?.action];
    if (action) tile[g.action] = { action: "fire-dom-event", prusa_connect_card: action };
  }
  const features: Config[] = Array.isArray(config.features) ? config.features : [];
  const moment: Moment = printing ? "print_start" : "print_end";
  const shown =
    view === "expanded"
      ? features
      : view === "collapsed"
        ? features.slice(0, 1)
        : features.filter((f) => inCompact(f, moment));
  const inline = tile.features_position === "inline";
  const beside = inline && featuresOptions(config).title_row === true && shown.length > 0 && fits(shown[0]);
  if (inline && !beside) tile.features_position = "bottom";
  tile.features = view === "collapsed" ? (beside ? shown : []) : shown;
  return tile;
}

/**
 * The configuration as the editor saves it: every option at its default
 * left out (the card applies the default), the features' settings too, and
 * the options that matter only with a style or a door left out without one.
 */
export function minimal(config: Config, hass?: HomeAssistant): Config {
  const c: Config = { ...config };
  // A color left empty is no color: the default applies
  if (isGroup(c.style)) {
    const style: Config = { ...c.style };
    for (const key of ["frame", "door"])
      if (typeof style[key] === "string") style[key] = style[key].trim() || undefined;
    c.style = style;
  }
  if (isGroup(c.features_options) && c.features_options.enabled_color === "")
    c.features_options = { ...c.features_options, enabled_color: undefined };
  const out = minimalOptions(c, cardGroups(hass));
  const edge = minimalProgress(
    isGroup(out.progress_edge) ? out.progress_edge : undefined,
    PROGRESS_DEFAULTS as Config,
  );
  if (edge) out.progress_edge = edge;
  else delete out.progress_edge;
  for (const g of GESTURES) if (g.default && same(out[g.action], { action: g.default })) delete out[g.action];
  if (hass && Array.isArray(out.features)) {
    const device = deviceOf(hass, out.entity);
    out.features = out.features.map((feature: Config) => minimalFeature(feature, device, out.entity));
  }
  return minimalTile(out, {
    features_position: DEFAULT_FEATURES_POSITION,
    name: DEFAULT_NAME,
    state_content: DEFAULT_STATE_CONTENT,
  });
}
