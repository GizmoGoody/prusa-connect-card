// The card's editor: the printer (a device of the integration), the tile
// card's own editor without the options the card decides, and the card's
// own options under Prusa.
import {
  bindEntities,
  fromChoose,
  loadConditionsEditor,
  PROGRESS_BINDABLE,
  progressFormData,
  progressFromForm,
  progressSchema,
  toChoose,
  type Choices,
  type EditorCard,
  type SchemaItem,
} from "@gizmogoody/card-package";
import { css, html, LitElement, type TemplateResult } from "lit";
import { DOMAIN, ENABLED_COLOR, STATE_COLORS, TILE_EDITOR_TYPE } from "../const";
import {
  choiceHelp,
  featuresStyleField,
  connectionBadgeField,
  createTileEditor,
  fire,
  fromForm,
  memo,
  menuField,
  StatesProvider,
  toForm,
  type Config,
  type HomeAssistant,
  type TileEditor,
} from "@gizmogoody/card-package";
import { PREVIEW_OPEN } from "../card/card";
import { noteFeatures } from "./features-sync";
import {
  badgeOptions,
  CARD_LOADS,
  INTERACTIONS,
  cardGroups,
  DEFAULT_FEATURES_POSITION,
  featuresOptions,
  inCompact,
  minimal,
  OWN_KEYS,
  PRINT_ENDS,
  PRINT_STARTS,
  PROGRESS_DEFAULTS,
  PROGRESS_ITEMS,
  progressVisibility,
  STATUS_BADGES,
  tileConfig,
  viewOptions,
  type Moment,
} from "../card/options";
import { printerState, sensorAttributes } from "../printer/device";
import { FAMILY_OPTIONS } from "../printer/families";
import { lookOf, styleOptions } from "../printer/look";

/** What the compact view shows for a print's start or end, and whether any feature is in it yet. */
function compactHelp(c: Config, moment: Moment): string {
  const when = moment === "print_start" ? "starts" : "ends";
  const shown = (Array.isArray(c.features) ? c.features : []).some((f: Config) => inCompact(f, moment));
  return (
    `Compact: shows the title row and the features that have "Show when a print ${when}" turned on (under Compact view, in each feature's editor).` +
    (shown ? "" : " No feature has this turned on yet, so only the title row shows.")
  );
}

/** hass with the card's entity carrying the printer's sensors as attributes, so State content can offer every one. */
function withSensorAttributes(hass: HomeAssistant, entityId?: string): HomeAssistant {
  const stateObj = entityId ? hass.states[entityId] : undefined;
  if (!stateObj) return hass;
  const attributes = { ...sensorAttributes(hass, entityId!, true), ...stateObj.attributes };
  return { ...hass, states: { ...hass.states, [entityId!]: { ...stateObj, attributes } } };
}

const label = (s: Config) => s.label ?? s.title ?? s.name;
// The progress edge's fields (the shared progress bar's), with the card's own defaults, State color and text items
const PROGRESS_EDITOR: EditorCard = {
  defaults: PROGRESS_DEFAULTS as Config,
  color: {
    include_state: true,
    default_color: "state",
    help: {
      state:
        "State: follows the printer's state, as the state's icon does (orange while printing, amber when paused, green when finished).",
    },
  },
  items: PROGRESS_ITEMS,
};
const edgeGiven = (c: Config): Config =>
  c.progress_edge && typeof c.progress_edge === "object" ? c.progress_edge : {};

// The door's RGB status bar, below Randomize reflections (only with a door)
const STATUS_BAR_SCHEMA = [
  {
    name: "status_bar",
    label: "RGB status bar",
    helper:
      "The door lights up as the printer's RGB status bar does: blue while printing, green when finished, yellow pulsing when paused or needing attention, red pulsing on an error, and dark otherwise.",
    selector: { boolean: {} },
  },
];
const helper = (s: Config) => s.helper;

export class PrusaConnectCardEditor extends LitElement {
  static override styles = css`
    #tile {
      display: block;
    }
    #printer {
      display: block;
      margin-bottom: 24px;
    }
    ha-expansion-panel {
      display: block;
      margin-top: 24px;
      --expansion-panel-content-padding: 0;
      border-radius: var(--ha-border-radius-md, 8px);
      --ha-card-border-radius: var(--ha-border-radius-md, 8px);
    }
    ha-expansion-panel > [slot="header"] {
      margin: 0;
      font-size: inherit;
      font-weight: inherit;
    }
    .content {
      padding: 12px;
      display: grid;
      gap: 16px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .group {
      padding: 12px;
      display: grid;
      gap: 16px;
    }
    .visibility .heading {
      font-weight: 500;
    }
    .visibility .help {
      margin: 4px 0 12px;
      color: var(--secondary-text-color);
    }
  `;

  private _hass?: HomeAssistant;
  private _config?: Config;
  private _lovelace?: unknown;
  private _tileEditor?: TileEditor;
  private _loading?: Promise<void>;
  private _statesProvider = new StatesProvider(this);
  // Home Assistant's conditions editor, for the progress edge's visibility, once it is loaded
  private _conditionsReady = false;

  constructor() {
    super();
    loadConditionsEditor().then(() => {
      this._conditionsReady = true;
      this.requestUpdate();
    });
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

  /** The tile editor's options: the tile card's, with the card's menus in its Interactions (the shared tile editor). */
  private _configureTileEditor(): void {
    const editor = this._tileEditor;
    const c = this._config;
    if (!editor || !c) return;
    editor.setConfig(tileConfig(c));
  }

  private async _loadTileEditor(): Promise<void> {
    const editor = await createTileEditor({
      type: TILE_EDITOR_TYPE,
      entity: this._config?.entity,
      interactions: INTERACTIONS,
    });
    editor.id = "tile";
    editor.addEventListener("config-changed", (ev) => {
      // The tile card's options changed: keep ours and pass the whole card on
      ev.stopPropagation();
      const c = this._config!;
      const own = Object.fromEntries(OWN_KEYS.filter((k) => k in c).map((k) => [k, c[k]]));
      const next: Config = { ...(ev as CustomEvent).detail.config, ...own, type: c.type };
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
    const edge = c ? this._edgeForm(c, hass) : undefined;
    return html` <ha-form
        id="printer"
        .hass=${hass}
        .schema=${c ? memo(this._printerSchema()) : []}
        .data=${{ device: c && hass?.entities?.[c.entity]?.device_id }}
        .computeLabel=${label}
        @value-changed=${this._printerChanged}
      ></ha-form>
      ${this._tileEditor ?? html`<div id="tile"></div>`}
      <ha-expansion-panel outlined expanded>
        <ha-domain-icon slot="leading-icon" .hass=${hass} domain=${DOMAIN} brand-fallback></ha-domain-icon>
        <div slot="header" role="heading" aria-level="3">Prusa Connect</div>
        <div class="content">
          <ha-expansion-panel id="style-panel" outlined>
            <div slot="header" role="heading" aria-level="3">Style</div>
            <div class="group">
              <ha-form
                id="style"
                .hass=${hass}
                .schema=${style ? memo(this._styleSchema(style.family)) : []}
                .data=${style ? { family: style.family, frame: style.frame ?? "", door: style.door ?? "" } : {}}
                .computeLabel=${label}
                .computeHelper=${helper}
                @value-changed=${this._styleChanged}
              ></ha-form>
              <div class="row" id="row" style=${look?.door ? "" : "display: none"}>
                <ha-button id="randomize" @click=${this._randomize}>Randomize reflections</ha-button>
              </div>
              <ha-form
                id="status-bar"
                .hass=${hass}
                .schema=${look?.door ? STATUS_BAR_SCHEMA : []}
                .data=${{ status_bar: style?.status_bar }}
                .computeLabel=${label}
                .computeHelper=${helper}
                @value-changed=${this._styleChanged}
              ></ha-form>
            </div>
          </ha-expansion-panel>
          <ha-form
            id="form"
            .hass=${hass}
            .schema=${c ? memo(this._schema(c, !!look)) : []}
            .data=${c ? this._data(c) : {}}
            .computeLabel=${label}
            .computeHelper=${helper}
            @value-changed=${this._changed}
          ></ha-form>
          <ha-expansion-panel id="progress-panel" outlined>
            <div slot="header" role="heading" aria-level="3">Progress edge</div>
            <div class="group">
              <ha-form
                id="progress"
                .hass=${hass}
                .schema=${edge ? memo(edge.schema) : []}
                .data=${edge?.data ?? {}}
                .computeLabel=${label}
                .computeHelper=${helper}
                @value-changed=${this._progressChanged}
              ></ha-form>
              <div class="visibility">
                <div class="heading">Visibility</div>
                <p class="help">
                  The progress edge shows when all conditions below are met. With no conditions, the edge
                  always shows. By default, the edge shows while the printer is printing or paused. While the
                  dashboard is edited, and in this preview, the edge always shows, with a sample print at 75%
                  when the printer has no print.
                </p>
                ${
                  this._conditionsReady && c
                    ? html`<ha-card-conditions-editor
                        id="visibility"
                        .hass=${hass}
                        .conditions=${this._visibility(c, hass)}
                        @value-changed=${this._visibilityChanged}
                      ></ha-card-conditions-editor>`
                    : ""
                }
              </div>
            </div>
          </ha-expansion-panel>
        </div>
      </ha-expansion-panel>`;
  }

  private _printerSchema(): Config[] {
    return [
      {
        name: "device",
        label: "Printer",
        required: true,
        selector: {
          device: {
            integration: DOMAIN,
            entity: [{ integration: DOMAIN, domain: "sensor", device_class: "enum" }],
          },
        },
      },
    ];
  }

  private _styleSchema(family: string): Config[] {
    return [
      {
        ...menuField({
          name: "family",
          label: "Style",
          choices: FAMILY_OPTIONS,
          chosen: family,
          lead: "The frame and door drawn behind the card. Defaults to the printer's family.",
          help: {
            none: "None: the card follows the theme.",
            custom: "Custom: the card uses the Frame color and Door color below.",
          },
        }),
        // A family's own help: one sentence for every family
        ...(family === "none" || family === "custom"
          ? {}
          : {
              helper: choiceHelp(
                "The frame and door drawn behind the card. Defaults to the printer's family.",
                "family",
                { family: "The family's frame and door colors, unless the colors below are set." },
              ),
            }),
      },
      ...(family !== "none"
        ? [
            {
              type: "grid",
              name: "",
              schema: [
                {
                  name: "frame",
                  label: "Frame color",
                  helper: "A color such as #434242. Empty: the frame color of the printer's family.",
                  selector: { text: {} },
                },
                {
                  name: "door",
                  label: "Door color",
                  helper:
                    "A color such as #141619. Adds a door to the card for any family. Empty: the door color of the printer's family (only the CORE family has a door).",
                  selector: { text: {} },
                },
              ],
            },
          ]
        : []),
    ];
  }

  private _schema(c: Config, styled: boolean): Config[] {
    const views = viewOptions(c);
    const features = featuresOptions(c);
    const collapsedHelp =
      features.title_row === true && (c.features_position ?? DEFAULT_FEATURES_POSITION) === "inline"
        ? "Collapsed: shows the title row, plus the first feature when that feature fits beside the title."
        : "Collapsed: shows the title row only.";
    const inline = (c.features_position ?? DEFAULT_FEATURES_POSITION) === "inline";
    return [
      {
        type: "expandable",
        name: "badges",
        title: "Badges",
        schema: [
          {
            name: "status",
            label: "Status badge",
            helper:
              "Shown at the top right of the card's icon. When several of the statuses chosen apply, the badge shows the first one in this list; when none applies, the badge is hidden.",
            selector: {
              select: {
                multiple: true,
                reorder: true,
                mode: "dropdown",
                options: STATUS_BADGES.map(([value, text]) => ({ value, label: text })),
              },
            },
          },
          connectionBadgeField(badgeOptions(c).connection, "printer", {
            true: "Show: whether Prusa Connect reaches the printer, or Unavailable while the printer is unavailable.",
            disconnected:
              "Show only when not connected: only while Prusa Connect does not reach the printer, or the printer is unavailable.",
          }),
        ],
      },
      {
        type: "expandable",
        name: "features_options",
        title: "Features",
        schema: [
          ...(inline
            ? [
                {
                  name: "title_row",
                  label: "Features in title row",
                  helper:
                    "On: the first feature sits beside the title when that feature fits there, also in the collapsed view. Off: the title row shows only the title, and every feature sits below it in two columns.",
                  selector: { boolean: {} },
                },
                {
                  name: "last_full_width",
                  label: "Last feature full width",
                  helper:
                    "Features sit below the title in two columns. When the last feature ends up alone in a row, the last feature stretches across both columns instead of leaving the second column empty.",
                  selector: { boolean: {} },
                },
              ]
            : []),
          ...(styled ? [featuresStyleField(features.style, "frame")] : []),
          {
            name: "enabled_color",
            label: "Enabled color",
            helper:
              "The color of buttons that are on, and of sliders. The Pause and Stop buttons keep their own colors.",
            selector: { ui_color: { default_color: ENABLED_COLOR, extra_options: STATE_COLORS } },
          },
        ],
      },
      {
        type: "expandable",
        name: "views",
        title: "Views",
        schema: [
          menuField({
            name: "card_load",
            label: "When the card loads",
            choices: CARD_LOADS,
            chosen: views.card_load,
            lead: "The view the first time the card loads in this browser; after that, the card loads in the view it was left in.",
            help: {
              collapsed: collapsedHelp,
              compact:
                "Compact: shows the title row and the features turned on for a print start while a print is under way, or for a print end otherwise.",
              expanded: "Expanded: shows every feature.",
            },
          }),
          menuField({
            name: "print_start",
            label: "When a print starts",
            choices: PRINT_STARTS,
            chosen: views.print_start,
            lead: "The view the card changes to when a print starts.",
            help: {
              none: "Do nothing: the view stays as it is.",
              compact: compactHelp(c, "print_start"),
              expanded: "Expanded: shows every feature.",
            },
          }),
          menuField({
            name: "print_end",
            label: "When a print ends",
            choices: PRINT_ENDS,
            chosen: views.print_end,
            lead: "The view the card changes to when a print ends: when it finishes or is stopped.",
            help: {
              none: "Do nothing: the view stays as it is.",
              compact: compactHelp(c, "print_end"),
              collapsed: collapsedHelp,
            },
          }),
        ],
      },
    ];
  }

  private _data(c: Config): Config {
    return {
      badges: toForm(badgeOptions(c), cardGroups().badges),
      features_options: featuresOptions(c),
      views: viewOptions(c),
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
    this._update({
      style: { ...(this._config?.style ?? {}), reflections: 1 + Math.floor(Math.random() * 99999) },
    });
  }

  private _changed(ev: CustomEvent): void {
    ev.stopPropagation();
    const v = ev.detail.value;
    this._update({
      badges: fromForm({ ...v.badges, status: v.badges?.status ?? [] }, cardGroups().badges),
      features_options: v.features_options,
      views: Object.fromEntries(
        ["card_load", "print_start", "print_end"].map((key) => [key, v.views?.[key]]),
      ),
    });
  }

  /**
   * The progress edge's fields and data: each field that takes an entity is a Value or Entity field
   * (Home Assistant's choose selector), showing the choice kept in _edgeChoices.
   */
  private _edgeChoices: Choices = {};
  private _edgeForm(config: Config, hass: HomeAssistant | undefined): { schema: Config[]; data: Config } {
    const data = toChoose(
      progressFormData(edgeGiven(config), PROGRESS_EDITOR),
      PROGRESS_BINDABLE,
      this._edgeChoices,
    );
    const fields = progressSchema(edgeGiven(config), PROGRESS_EDITOR) as unknown as SchemaItem[];
    return { schema: bindEntities(fields, PROGRESS_BINDABLE, hass, data) as Config[], data };
  }

  private _progressChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const data = fromChoose(structuredClone(ev.detail.value), PROGRESS_BINDABLE, this._edgeChoices);
    this._update({ progress_edge: progressFromForm(data, edgeGiven(this._config!)) });
  }

  /**
   * The progress edge's visibility conditions, the same list while they do not change: a new list
   * makes Home Assistant's conditions editor check every condition again, and its badges flash.
   */
  private _shownVisibility?: { key: string; conditions: unknown[] };
  private _visibility(config: Config, hass: HomeAssistant | undefined): unknown[] {
    const conditions = progressVisibility(config, hass);
    const key = JSON.stringify(conditions);
    if (this._shownVisibility?.key !== key) this._shownVisibility = { key, conditions };
    return this._shownVisibility.conditions;
  }

  private _visibilityChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    this._update({ progress_edge: { ...edgeGiven(this._config!), visibility: ev.detail.value } });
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
