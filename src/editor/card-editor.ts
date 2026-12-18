// The card's editor: the printer (a device of the integration), the tile
// card's own editor without the options the card decides, and the card's
// own options under Prusa.
import { css, html, LitElement, type TemplateResult } from "lit";
import { DOMAIN, ENABLED_COLOR, STATE_COLORS, TILE_EDITOR_TYPE } from "../const";
import { fire, select, StatesProvider, type Config, type HomeAssistant } from "../ha";
import { PREVIEW_OPEN } from "../card/card";
import { noteFeatures } from "./features-sync";
import {
  badgeOptions, CARD_LOADS, DEFAULT_FEATURES_POSITION, DIRECTIONS, EDGES, FEATURES_STYLES, featuresOptions, gestureAction, GESTURES,
  inCompact, minimal, OWN_KEYS, PRINT_ENDS, PRINT_STARTS, PROGRESS_DEFAULTS, progressOptions, SHOW_WHILE, STATUS_BADGES, thresholdsOf, tileConfig, VIEW_ACTIONS,
  viewOptions, type Moment,
} from "../card/options";
import { printerState, sensorAttributes } from "../printer/device";
import { FAMILY_OPTIONS } from "../printer/families";
import { lookOf, styleOptions } from "../printer/look";

/** Help for a menu: what it is for, then what the option chosen does. */
const choiceHelp = (lead: string, chosen: string | undefined, help: Record<string, string>): string =>
  [lead, chosen !== undefined ? help[chosen] : undefined].filter(Boolean).join(" ");

/** What the compact view shows for a print's start or end, and whether any feature is in it yet. */
function compactHelp(c: Config, moment: Moment): string {
  const when = moment === "print_start" ? "starts" : "ends";
  const shown = (Array.isArray(c.features) ? c.features : []).some((f: Config) => inCompact(f, moment));
  return `Compact: shows the title row and the features that have "Show when a print ${when}" turned on (under Compact view, in each feature's editor).`
    + (shown ? "" : " No feature has this turned on yet, so only the title row shows.");
}

// The card's choices for each gesture, the menu's name in the tile editor's form (not saved), and Home Assistant's default action
const GESTURE_CHOICES: [string, string][] = [
  ["compact", "Compact view"], ["expanded", "Expanded view"], ["cycle", "Cycle through the views"], ["action", "Home Assistant action"],
];
const menuName = (action: string) => `prusa_${action}`;
const HA_DEFAULTS: Record<string, string> = { tap_action: "more-info", double_tap_action: "none" };
// Each gesture's label in Interactions, and the label of Home Assistant's action picker below its menu
const GESTURE_LABELS: Record<string, [string, string]> = {
  tap_action: ["Tap behavior", "Home Assistant tap action"],
  double_tap_action: ["Double tap behavior", "Home Assistant double tap action"],
  hold_action: ["Hold behavior", "Home Assistant hold action"],
  icon_tap_action: ["Icon tap behavior", "Home Assistant icon tap action"],
  icon_double_tap_action: ["Icon double tap behavior", "Home Assistant icon double tap action"],
  icon_hold_action: ["Icon hold behavior", "Home Assistant icon hold action"],
};
// Shown at once, then under Add interaction, in Home Assistant's order
const SHOWN_GESTURES = ["tap_action", "double_tap_action"];
const OPTIONAL_GESTURES = ["icon_tap_action", "hold_action", "icon_hold_action", "icon_double_tap_action"];

/** The gesture menus' values, by their names in a form. */
const menusData = (c: Config): Config => Object.fromEntries(Object.entries(gestureMenus(c)).map(([action, menu]) => [menuName(action), menu]));

/** Each gesture's menu choice: one of the card's actions, or Home Assistant action. */
const gestureMenus = (c: Config): Record<string, string> =>
  Object.fromEntries(GESTURES.map((g) => [g.action, VIEW_ACTIONS[gestureAction(c, g.action)?.action] ?? "action"]));

const gestureHelp = (choice: string): string => ({
  compact: "Shows the compact view, or collapses the card from the compact view. While a print is under way, the compact view shows the features turned on for a print start; otherwise, the features turned on for a print end.",
  expanded: "Shows every feature, or collapses the card from the expanded view.",
  cycle: "Steps from collapsed to compact to expanded, and back to collapsed.",
  action: "Runs the Home Assistant action chosen below.",
} as Record<string, string>)[choice] ?? "";

/** A gesture's menu, and Home Assistant's action picker for the gesture when the menu is Home Assistant action. */
const gestureItems = (action: string, picker: Config | undefined, menus: Record<string, string>): Config[] => [
  {
    name: menuName(action), label: GESTURE_LABELS[action][0], helper: gestureHelp(menus[action]), required: true,
    selector: select(GESTURE_CHOICES),
  },
  ...(picker && menus[action] === "action" ? [{ ...picker, label: GESTURE_LABELS[action][1] }] : []),
];

/**
 * The tile card's Interactions with the card's menu for each gesture, in
 * place of the tile card's action menus: Tap behavior and Double tap
 * behavior shown, and the others under Add interaction, as the tile card
 * has them. Each gesture's Home Assistant action picker shows below its
 * menu only when the menu is Home Assistant action.
 */
function withGestures(schema: Config[], menus: Record<string, string>): Config[] {
  return schema.map((item) => {
    if (!Array.isArray(item.schema)) return item;
    if (item.name !== "interactions") return { ...item, schema: withGestures(item.schema, menus) };
    // Home Assistant's action pickers, wherever Interactions has them (Add interaction's included)
    const pickers = new Map<string, Config>();
    const collect = (items: Config[]) => items.forEach((s) => (Array.isArray(s.schema) ? collect(s.schema) : s.name && pickers.set(s.name, s)));
    collect(item.schema);
    const ours = new Set(Object.keys(GESTURE_LABELS));
    const others = item.schema.filter((s: Config) => s.name && !ours.has(s.name) && s.type !== "optional_actions");
    const shown = SHOWN_GESTURES.flatMap((action, i) => [...(i ? [{ name: "", type: "divider" }] : []), ...gestureItems(action, pickers.get(action), menus)]);
    // Each under Add interaction is one item (named as the gesture's action, as Add interaction finds it): its menu and picker
    const optional = {
      name: "", type: "optional_actions", flatten: true,
      schema: OPTIONAL_GESTURES.map((action) => ({
        name: action, label: GESTURE_LABELS[action][0], type: "grid", flatten: true, column_min_width: "100%",
        schema: gestureItems(action, pickers.get(action), menus),
      })),
    };
    return { ...item, schema: [...shown, ...others, optional] };
  });
}

// Tile card options this card sets itself, so they are left out of its editor:
// the printer is chosen above it (as a device), and the icon is the state's
const HIDDEN_TILE_OPTIONS = ["entity", "icon", "show_entity_picture"];

function hideOptions(schema: Config[]): Config[] {
  return schema
    .filter((item) => !HIDDEN_TILE_OPTIONS.includes(item.name))
    .map((item) => (Array.isArray(item.schema) ? { ...item, schema: hideOptions(item.schema) } : item));
}

type PatchedEditor = HTMLElement & {
  _schema?: unknown; _computeLabelCallback?: unknown; _computeHelperCallback?: unknown; _config?: Config;
  setConfig(config: Config): void; prusaMenus?: Record<string, string>; prusaAdded?: string[]; prusaPatched?: boolean;
};

/**
 * The tile card's editor, with the options above left out and the card's
 * gesture menus in its Interactions (see withGestures). prusaMenus holds
 * each gesture's menu choice and prusaAdded the gestures under Add
 * interaction that the card's YAML sets: the editor's form shows them with
 * the tile card's options, while the tile card's own check sees only its
 * own (a gesture set to one of the card's actions is left out of them).
 * It is the tile card's own editor class, so it keeps every future change
 * to it.
 */
function tileEditorType(): string | null {
  if (customElements.get(TILE_EDITOR_TYPE)) return TILE_EDITOR_TYPE;
  const Base = customElements.get("hui-tile-card-editor") as (new () => PatchedEditor) | undefined;
  if (!Base) return null;
  customElements.define(TILE_EDITOR_TYPE, class extends Base {
    constructor() {
      super();
      const original = this._schema;
      if (typeof original !== "function") return;
      let lastIn: unknown, lastMenus: string | undefined, lastOut: unknown;
      this._schema = (...args: unknown[]) => {
        const schema = original.apply(this, args);
        const menus = JSON.stringify(this.prusaMenus);
        if (schema !== lastIn || menus !== lastMenus) {
          lastIn = schema;
          lastMenus = menus;
          const shown = Array.isArray(schema) ? hideOptions(schema) : schema;
          lastOut = Array.isArray(shown) && this.prusaMenus ? withGestures(shown, this.prusaMenus) : shown;
        }
        return lastOut;
      };
      // The card's fields carry their own label and help
      for (const [name, key] of [["_computeLabelCallback", "label"], ["_computeHelperCallback", "helper"]] as const) {
        const callback = this[name];
        if (typeof callback === "function") this[name] = (item: Config, ...rest: unknown[]) => item?.[key] ?? callback(item, ...rest);
      }
      this.prusaPatched = true;
    }

    override setConfig(config: Config): void {
      super.setConfig(config);
      if (!this.prusaMenus) return;
      const menus = Object.fromEntries(Object.entries(this.prusaMenus).map(([action, menu]) => [menuName(action), menu]));
      const added = Object.fromEntries((this.prusaAdded ?? []).filter((action) => !(action in config)).map((action) => [action, undefined]));
      this._config = { ...config, ...added, ...menus };
    }
  });
  return TILE_EDITOR_TYPE;
}

/** hass with the card's entity carrying the printer's sensors as attributes, so State content can offer every one. */
function withSensorAttributes(hass: HomeAssistant, entityId?: string): HomeAssistant {
  const stateObj = entityId ? hass.states[entityId] : undefined;
  if (!stateObj) return hass;
  const attributes = { ...sensorAttributes(hass, entityId!, true), ...stateObj.attributes };
  return { ...hass, states: { ...hass.states, [entityId!]: { ...stateObj, attributes } } };
}

type TileEditor = HTMLElement & {
  hass?: HomeAssistant; lovelace?: unknown; setConfig(config: Config): void;
  prusaMenus?: Record<string, string>; prusaAdded?: string[]; prusaPatched?: boolean;
};

/**
 * The card's gesture actions from the gesture menus' choices (see
 * gestureMenus): one of the card's actions, or under Home Assistant action
 * the action chosen below the menu (Home Assistant's default for a gesture
 * the card has its own default for, so that default is not taken). A menu
 * not shown leaves the card's action as it was.
 */
function fromMenus(config: Config, values: Config, before: Config): Config {
  const out = { ...config };
  for (const g of GESTURES) {
    const menu = values[menuName(g.action)];
    delete out[menuName(g.action)];
    if (menu === undefined) {
      if (VIEW_ACTIONS[gestureAction(before, g.action)?.action]) out[g.action] = before[g.action];
    } else if (menu !== "action") {
      out[g.action] = { action: `view-${menu}` };
    } else if (out[g.action] === undefined && HA_DEFAULTS[g.action]) {
      out[g.action] = { action: HA_DEFAULTS[g.action] };
    }
  }
  return out;
}
type TileCard = { getConfigElement(): Promise<TileEditor> };

const label = (s: Config) => s.label ?? s.title ?? s.name;
// Which way the progress edge grows, by edge: [clockwise, counterclockwise]
const GROWS: Record<string, [string, string]> = {
  top: ["The edge grows from left to right.", "The edge grows from right to left."],
  bottom: ["The edge grows from right to left.", "The edge grows from left to right."],
  left: ["The edge grows from bottom to top.", "The edge grows from top to bottom."],
  right: ["The edge grows from top to bottom.", "The edge grows from bottom to top."],
  around: ["The edge grows clockwise around the card.", "The edge grows counterclockwise around the card."],
};

/** The progress edge as its form shows it: the three threshold ranges as a color and an upper limit each. */
function edgeData(c: Config): Config {
  const { thresholds: _saved, ...edge } = progressOptions(c);
  const ranges = thresholdsOf(c);
  return { ...edge, color_1: ranges[0]?.color, split_1: ranges[0]?.below, color_2: ranges[1]?.color, split_2: ranges[1]?.below, color_3: ranges[2]?.color };
}

/** The progress edge from its form: the ranges back as thresholds (an emptied field keeps the default's). */
function edgeConfig(v: Config): Config {
  const { color_1, split_1, color_2, split_2, color_3, ...edge } = v;
  const [low, middle, high] = PROGRESS_DEFAULTS.thresholds as Config[];
  const thresholds = [
    { below: split_1 ?? low.below, color: color_1 || low.color },
    { below: split_2 ?? middle.below, color: color_2 || middle.color },
    { color: color_3 || high.color },
  ];
  return { ...PROGRESS_DEFAULTS, ...edge, thresholds };
}

// The door's RGB status bar, below Randomize reflections (only with a door)
const STATUS_BAR_SCHEMA = [{
  name: "status_bar", label: "RGB status bar",
  helper: "The door lights up as the printer's RGB status bar does: blue while printing, green when finished, yellow pulsing when paused or needing attention, red pulsing on an error, and dark otherwise.",
  selector: { boolean: {} },
}];
const helper = (s: Config) => s.helper;

export class PrusaConnectCardEditor extends LitElement {
  static override styles = css`
    #tile { display: block; }
    #printer { display: block; margin-bottom: 24px; }
    ha-expansion-panel {
      display: block; margin-top: 24px;
      --expansion-panel-content-padding: 0;
      border-radius: var(--ha-border-radius-md, 8px);
      --ha-card-border-radius: var(--ha-border-radius-md, 8px);
    }
    ha-expansion-panel > [slot="header"] { margin: 0; font-size: inherit; font-weight: inherit; }
    .content { padding: 12px; display: grid; gap: 16px; }
    .row { display: flex; align-items: center; gap: 12px; }
    .group { padding: 12px; display: grid; gap: 16px; }
  `;

  private _hass?: HomeAssistant;
  private _config?: Config;
  private _lovelace?: unknown;
  private _tileEditor?: TileEditor;
  private _loading?: Promise<void>;
  private _statesProvider = new StatesProvider(this);

  constructor() {
    super();
    // A new editor: its preview starts expanded
    PREVIEW_OPEN.clear();
  }

  set hass(hass: HomeAssistant) {
    this._hass = hass;
    this._setTileEditorHass();
    this.requestUpdate();
  }

  get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  set lovelace(lovelace: unknown) {
    this._lovelace = lovelace;
    if (this._tileEditor) this._tileEditor.lovelace = lovelace;
  }

  get lovelace(): unknown {
    return this._lovelace;
  }

  setConfig(config: Config): void {
    noteFeatures(this._config?.features, config.features);
    this._config = minimal(config, this._hass);
    this._setTileEditorHass();
    this._setTileEditorConfig();
    this.requestUpdate();
    if (JSON.stringify(this._config) !== JSON.stringify(config)) this._fire();
  }

  /** The tile editor gets Home Assistant's own hass; the states context, which its State content picker reads, carries the card's attributes. */
  private _setTileEditorHass(): void {
    if (!this._hass) return;
    this._statesProvider.states = withSensorAttributes(this._hass, this._config?.entity).states;
    if (this._tileEditor) this._tileEditor.hass = this._hass;
  }

  private async _setTileEditorConfig(): Promise<void> {
    this._loading ??= this._loadTileEditor();
    await this._loading;
    this._configureTileEditor();
  }

  /** The tile editor's options, without the gestures set to the card's actions, and the gesture menus for its Interactions (see withGestures). */
  private _configureTileEditor(): void {
    const editor = this._tileEditor;
    const c = this._config;
    if (!editor || !c) return;
    const menus = gestureMenus(c);
    const tile = tileConfig(c);
    for (const g of GESTURES) if (menus[g.action] !== "action") delete tile[g.action];
    if (editor.prusaPatched) {
      editor.prusaMenus = menus;
      editor.prusaAdded = OPTIONAL_GESTURES.filter((action) => c[action] !== undefined);
    }
    editor.setConfig(tile);
  }

  private async _loadTileEditor(): Promise<void> {
    const helpers = await window.loadCardHelpers!();
    helpers.createCardElement({ type: "tile", entity: this._config?.entity });
    await customElements.whenDefined("hui-tile-card");
    const original = await (customElements.get("hui-tile-card") as unknown as TileCard).getConfigElement();
    const type = tileEditorType();
    const editor = type ? document.createElement(type) as TileEditor : original;
    editor.id = "tile";
    editor.addEventListener("config-changed", (ev) => {
      // The tile card's options changed: keep ours and pass the whole card on
      ev.stopPropagation();
      const c = this._config!;
      const own = Object.fromEntries(OWN_KEYS.filter((k) => k in c).map((k) => [k, c[k]]));
      const detail = (ev as CustomEvent).detail.config;
      const next: Config = { ...fromMenus(detail, detail, c), ...own, type: c.type };
      delete next.show_entity_picture;
      this._config = minimal(next, this._hass);
      this._fire();
      this.requestUpdate();
      this._configureTileEditor();
    });
    if (this._lovelace) editor.lovelace = this._lovelace;
    this._tileEditor = editor;
    this._setTileEditorHass();
    this.requestUpdate();
  }

  protected override render(): TemplateResult {
    const c = this._config;
    const hass = this._hass;
    const style = c ? styleOptions(c, hass) : undefined;
    const look = c && style && hass ? lookOf(style, hass) : undefined;
    return html`
      <ha-form id="printer" .hass=${hass} .schema=${c ? this._printerSchema() : []} .data=${{ device: c && hass?.entities?.[c.entity]?.device_id }}
        .computeLabel=${label} @value-changed=${this._printerChanged}></ha-form>
      ${this._tileEditor ?? html`<div id="tile"></div>`}
      <ha-expansion-panel outlined expanded>
        <ha-domain-icon slot="leading-icon" .hass=${hass} domain=${DOMAIN} brand-fallback></ha-domain-icon>
        <div slot="header" role="heading" aria-level="3">Prusa</div>
        <div class="content">
          <ha-expansion-panel id="style-panel" outlined>
            <div slot="header" role="heading" aria-level="3">Style</div>
            <div class="group">
              <ha-form id="style" .hass=${hass} .schema=${style ? this._styleSchema(style.family) : []}
                .data=${style ? { family: style.family, frame: style.frame ?? "", door: style.door ?? "" } : {}}
                .computeLabel=${label} .computeHelper=${helper} @value-changed=${this._styleChanged}></ha-form>
              <div class="row" id="row" style=${look?.door ? "" : "display: none"}><ha-button id="randomize" @click=${this._randomize}>Randomize reflections</ha-button></div>
              <ha-form id="status-bar" .hass=${hass} .schema=${look?.door ? STATUS_BAR_SCHEMA : []} .data=${{ status_bar: style?.status_bar }}
                .computeLabel=${label} .computeHelper=${helper} @value-changed=${this._styleChanged}></ha-form>
            </div>
          </ha-expansion-panel>
          <ha-form id="form" .hass=${hass} .schema=${c ? this._schema(c, !!look) : []} .data=${c ? this._data(c) : {}}
            .computeLabel=${label} .computeHelper=${helper} @value-changed=${this._changed}></ha-form>
        </div>
      </ha-expansion-panel>`;
  }

  private _printerSchema(): Config[] {
    return [{
      name: "device", label: "Printer", required: true,
      selector: { device: { integration: DOMAIN, entity: [{ integration: DOMAIN, domain: "sensor", device_class: "enum" }] } },
    }];
  }

  private _styleSchema(family: string): Config[] {
    return [
      {
        name: "family", label: "Style",
        helper: choiceHelp("The frame and door drawn behind the card. Defaults to the printer's family.",
          family === "none" || family === "custom" ? family : "family", {
            none: "None: the card follows the theme.",
            custom: "Custom: the card uses the Frame color and Door color below.",
            family: "The family's frame and door colors, unless the colors below are set.",
          }),
        selector: select(FAMILY_OPTIONS),
      },
      ...(family !== "none" ? [{
        type: "grid", name: "", schema: [
          { name: "frame", label: "Frame color", helper: "A color such as #434242. Empty: the frame color of the printer's family.", selector: { text: {} } },
          { name: "door", label: "Door color", helper: "A color such as #141619. Adds a door to the card for any family. Empty: the door color of the printer's family (only the CORE family has a door).", selector: { text: {} } },
        ],
      }] : []),
    ];
  }

  private _schema(c: Config, styled: boolean): Config[] {
    const views = viewOptions(c);
    const edge = progressOptions(c);
    const features = featuresOptions(c);
    const collapsedHelp = features.title_row === true && (c.features_position ?? DEFAULT_FEATURES_POSITION) === "inline"
      ? "Collapsed: shows the title row, plus the first feature when that feature fits beside the title."
      : "Collapsed: shows the title row only.";
    const inline = (c.features_position ?? DEFAULT_FEATURES_POSITION) === "inline";
    return [
      {
        type: "expandable", name: "badges", title: "Badges",
        schema: [
          {
            name: "status", label: "Status badge",
            helper: "Shown at the top right of the card's icon. When several of the statuses chosen apply, the badge shows the first one in this list; when none applies, the badge is hidden.",
            selector: { select: { multiple: true, reorder: true, mode: "dropdown", options: STATUS_BADGES.map(([value, text]) => ({ value, label: text })) } },
          },
          {
            name: "connection", label: "Connection badge",
            helper: "Shown at the bottom right of the card's icon: whether Prusa Connect reaches the printer. When the printer is unavailable, the badge shows Unavailable even with this off.",
            selector: { boolean: {} },
          },
        ],
      },
      {
        type: "expandable", name: "features_options", title: "Features",
        schema: [
          ...(inline ? [
            {
              name: "title_row", label: "Features in title row",
              helper: "On: the first feature sits beside the title when that feature fits there, also in the collapsed view. Off: the title row shows only the title, and every feature sits below it in two columns.",
              selector: { boolean: {} },
            },
            {
              name: "last_full_width", label: "Last feature full width",
              helper: "Features sit below the title in two columns. When the last feature ends up alone in a row, the last feature stretches across both columns instead of leaving the second column empty.",
              selector: { boolean: {} },
            },
          ] : []),
          ...(styled ? [{
            name: "style", label: "Features style",
            helper: choiceHelp("", features.style, {
              match: "Match style: the controls sit directly on the frame.",
              flat: "Flat: each control sits on a plain patch in the frame's color.",
              console: "Console: each control sits in a channel pressed into the frame.",
            }),
            selector: select(FEATURES_STYLES),
          }] : []),
          {
            name: "enabled_color", label: "Enabled color",
            helper: "The color of buttons that are on, and of sliders. The Pause and Stop buttons keep their own colors.",
            selector: { ui_color: { default_color: ENABLED_COLOR, extra_options: STATE_COLORS } },
          },
        ],
      },
      {
        type: "expandable", name: "views", title: "Views",
        schema: [
          {
            name: "card_load", label: "When the card loads", required: true, selector: select(CARD_LOADS),
            helper: choiceHelp("The view the first time the card loads in this browser; after that, the card loads in the view it was left in.", views.card_load, {
              collapsed: collapsedHelp,
              compact: "Compact: shows the title row and the features turned on for a print start while a print is under way, or for a print end otherwise.",
              expanded: "Expanded: shows every feature.",
            }),
          },
          {
            name: "print_start", label: "When a print starts", required: true, selector: select(PRINT_STARTS),
            helper: choiceHelp("", views.print_start, {
              none: "The view stays as it is.",
              compact: compactHelp(c, "print_start"),
              expanded: "Expanded: shows every feature.",
            }),
          },
          {
            name: "print_end", label: "When a print ends", required: true, selector: select(PRINT_ENDS),
            helper: choiceHelp("A print ends when it finishes or is stopped.", views.print_end, {
              none: "The view stays as it is.",
              compact: compactHelp(c, "print_end"),
              collapsed: collapsedHelp,
            }),
          },
          // Without the tile editor's Interactions to hold them, the gesture menus are here
          ...(this._tileEditor?.prusaPatched ? [] : GESTURES.flatMap((g) => gestureItems(g.action, undefined, gestureMenus(c)))),
        ],
      },
      {
        type: "expandable", name: "progress_edge", title: "Progress edge",
        schema: [
          {
            name: "edge", label: "Edge", selector: select(EDGES),
            helper: choiceHelp("", edge.edge, {
              none: "No progress edge.", top: "Along the top of the card.", bottom: "Along the bottom of the card.",
              left: "Up the left side of the card.", right: "Up the right side of the card.", around: "Around the whole card.",
            }),
          },
          {
            type: "grid", name: "", schema: [
              { name: "thickness", label: "Thickness", selector: { number: { mode: "box", min: 1, max: 24, step: 1, unit_of_measurement: "px" } } },
              { name: "starts_at", label: "Starts at", selector: { number: { mode: "box", min: 0, max: 100, step: 1, unit_of_measurement: "%" } } },
              { name: "ends_at", label: "Ends at", selector: { number: { mode: "box", min: 0, max: 100, step: 1, unit_of_measurement: "%" } } },
            ],
          },
          {
            name: "direction", label: "Direction", selector: select(DIRECTIONS),
            helper: GROWS[edge.edge]?.[edge.direction === "counterclockwise" ? 1 : 0] ?? "",
          },
          {
            name: "color", label: "Color",
            helper: choiceHelp("", ["state", "thresholds"].includes(edge.color) ? edge.color : "color", {
              state: "State: follows the printer's state, as the state's icon does (orange while printing, amber when paused, green when finished).",
              thresholds: "Thresholds: the color of the range the progress is in, set below.",
              color: "The edge is always this color.",
            }),
            selector: { ui_color: { include_state: true, default_color: "state", extra_options: [{ value: "thresholds", label: "Thresholds", icon: "mdi:gauge" }] } },
          },
          ...(edge.color === "thresholds" ? [
            {
              type: "grid", name: "", schema: [
                { name: "color_1", label: "Low color", selector: { ui_color: {} } },
                { name: "split_1", label: "Up to", selector: { number: { mode: "box", min: 0, max: 100, step: 1, unit_of_measurement: "%" } } },
              ],
            },
            {
              type: "grid", name: "", schema: [
                { name: "color_2", label: "Middle color", selector: { ui_color: {} } },
                { name: "split_2", label: "Up to", selector: { number: { mode: "box", min: 0, max: 100, step: 1, unit_of_measurement: "%" } } },
              ],
            },
            { name: "color_3", label: "High color", helper: "Above the middle range, up to 100%.", selector: { ui_color: {} } },
          ] : []),
          { name: "show_percentage", label: "Show percentage", selector: { boolean: {} } },
          {
            name: "show_while", label: "Show while",
            selector: { select: { multiple: true, mode: "list", options: SHOW_WHILE.map(([value, text]) => ({ value, label: text })) } },
          },
        ],
      },
    ];
  }

  private _data(c: Config): Config {
    return {
      badges: badgeOptions(c),
      features_options: featuresOptions(c),
      progress_edge: edgeData(c),
      views: { ...viewOptions(c), ...(this._tileEditor?.prusaPatched ? {} : menusData(c)) },
    };
  }

  private _printerChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const state = printerState(this._hass, ev.detail.value?.device);
    if (state && state !== this._config?.entity) this._update({ entity: state });
  }

  private _styleChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    this._update({ style: { ...(this._config?.style ?? {}), ...ev.detail.value } });
  }

  private _randomize(): void {
    this._update({ style: { ...(this._config?.style ?? {}), reflections: 1 + Math.floor(Math.random() * 99999) } });
  }

  private _changed(ev: CustomEvent): void {
    ev.stopPropagation();
    const v = ev.detail.value;
    this._update({
      badges: { ...v.badges, status: v.badges?.status ?? [] },
      features_options: v.features_options,
      progress_edge: edgeConfig(v.progress_edge ?? {}),
      views: Object.fromEntries(["card_load", "print_start", "print_end"].map((key) => [key, v.views?.[key]])),
      ...(this._tileEditor?.prusaPatched ? {} : fromMenus({}, v.views ?? {}, this._config!)),
    });
  }

  private _update(changes: Config): void {
    this._config = minimal({ ...this._config, ...changes }, this._hass);
    this.requestUpdate();
    if ("entity" in changes) {
      this._setTileEditorHass();
      this._setTileEditorConfig();
    }
    this._fire();
  }

  private _fire(): void {
    fire(this, "config-changed", { config: this._config });
  }
}

