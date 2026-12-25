// Prusa history: Home Assistant's own history graph card of the printer's
// entities (its state and each heater's reading and target by default):
// those without a unit are bars, which Home Assistant always draws above
// the graph, on the same hours. Its options (hours_to_show,
// expand_legend, min_y_axis, max_y_axis, fit_y_data) are in the same editor
// fields as its own editor. Each heater is in its color (Prusa Connect's
// palette, or the one given under Colors), its target the same color
// dimmed, each named short in the legend. The graph zooms and pans as
// Home Assistant's does (pinch or scroll, and drag).
import { css, html, nothing, type TemplateResult } from "lit";
import { CARD_TYPE, PLACED } from "../const";
import {
  checkGroup,
  entityName,
  type Config,
  type HomeAssistant,
  type OptionGroup,
} from "@gizmogoody/card-package";
import { heaterIds, targetOf } from "../printer/controls";
import { deviceOf, type Device } from "../printer/device";
import { historyName } from "../printer/history";
import { ANY_PRINTER, PrusaElement, type FeatureForm } from "./base";

type Card = HTMLElement & { setConfig(config: Config): void; hass?: HomeAssistant };

// As Home Assistant's history graph card: an hour unless set
const DEFAULT_HOURS = 1;

const hoursOf = (c: Config): number =>
  Number(c.hours_to_show) > 0 ? Number(c.hours_to_show) : DEFAULT_HOURS;

/**
 * The entities shown, in order: as given (an entity id, an entry with one,
 * or a heater's short id, as the feature once took them), or the printer's
 * state (the card's entity) and each heater's reading and target.
 */
const entitiesOf = (c: Config, device: Device, entityId?: string): string[] => {
  if (!Array.isArray(c.entities)) {
    return [entityId, ...PrusaHistory.controlIds(device).map((id) => device.roles[id])].filter(
      (id): id is string => !!id,
    );
  }
  return c.entities
    .map((e: unknown) =>
      typeof e === "string" ? (device.roles[e] ?? e) : (e as { entity?: string })?.entity,
    )
    .filter((id: unknown): id is string => typeof id === "string" && id.includes("."));
};

// The graph's height in dashboard rows, as the Layout tab counts them (a
// sections view's --row-height and --row-gap), and each timeline bar's
// height (px) with the gap above the timeline
const DEFAULT_ROWS = 5;
const rowsOf = (c: Config): number =>
  Number.isInteger(Number(c.rows)) && Number(c.rows) >= 2 ? Number(c.rows) : DEFAULT_ROWS;
const BAR_HEIGHT = 32;
const TIMELINE_GAP = 16;

export class PrusaHistory extends PrusaElement {
  static override label = "History";
  static override pickerName = "Prusa history";
  static override controlsKey = "entities";

  /** A graph is several rows tall: never beside the title. */
  static override besideTitle(): boolean {
    return false;
  }

  static override controlIds(device: Device): string[] {
    return heaterIds(device).flatMap((reading) => [reading, targetOf(reading)]);
  }

  static override settings(device?: Device, entityId?: string): OptionGroup {
    return {
      entities: device ? { default: entitiesOf({}, device, entityId) } : {},
      hours_to_show: { type: "number" },
      expand_legend: { type: "boolean", default: false },
      min_y_axis: { type: "number" },
      max_y_axis: { type: "number" },
      fit_y_data: { type: "boolean", default: false },
      colors: { default: {} },
      rows: { type: "number", default: DEFAULT_ROWS },
      full_width: { type: "boolean", default: false },
      views: {},
    };
  }

  /** Check the settings, and colors: a color for each heater any printer has. */
  static override check(config: Config, path = ""): void {
    super.check(config, path);
    const heaters = heaterIds(ANY_PRINTER);
    checkGroup(
      config.colors,
      Object.fromEntries(heaters.map((id) => [id, { type: "text" }])),
      path ? `${path}.colors` : "colors",
    );
  }

  /** The editor: the entities shown, then Home Assistant's history graph options as its own editor has them, then Colors and the layout. */
  static override editor(hass: HomeAssistant, entityId?: string): FeatureForm {
    const device = deviceOf(hass, entityId);
    const heaters = heaterIds(device);
    // Every entity of the printer, then the heaters the integration will offer
    const own = device.entities
      .map((e) => e.entity_id)
      .filter((id) => hass.states[id])
      .map((id) => ({ value: id, label: entityName(hass, id) ?? id }))
      .sort((a, b) => a.label.localeCompare(b.label));
    const pending = this.offered(device, hass).filter((o) => !device.roles[o.value]);
    return {
      pending: this.pendingOf(device),
      schema: [
        {
          name: "entities",
          label: "Entities",
          helper:
            "Any of the printer's entities. Entities with a unit are lines in the graph; entities without a unit are bars, which Home Assistant always draws above the graph, over the same hours.",
          selector: {
            select: { multiple: true, reorder: true, mode: "dropdown", options: [...own, ...pending] },
          },
        },
        {
          name: "",
          type: "grid",
          schema: [
            {
              name: "hours_to_show",
              label: "Hours to show",
              selector: { number: { min: 0, step: "any", mode: "box" } },
            },
            { name: "expand_legend", label: "Expand legend", selector: { boolean: {} } },
          ],
        },
        {
          name: "",
          type: "grid",
          schema: [
            {
              name: "min_y_axis",
              label: "Minimum Y axis",
              selector: { number: { mode: "box", step: "any" } },
            },
            {
              name: "max_y_axis",
              label: "Maximum Y axis",
              selector: { number: { mode: "box", step: "any" } },
            },
          ],
        },
        {
          name: "fit_y_data",
          label: "Fit Y axis to the data",
          selector: { boolean: {} },
          visible: {
            condition: "or",
            conditions: [
              { field: "min_y_axis", operator: "exists" },
              { field: "max_y_axis", operator: "exists" },
            ],
          },
        },
        {
          name: "colors",
          type: "expandable",
          title: "Colors",
          schema: heaters.map((id) => ({
            name: id,
            label: historyName(id, device),
            helper:
              "The heater's target is drawn in the same color, dimmed. The heater's field in Prusa temperatures uses these colors too.",
            selector: { ui_color: {} },
          })),
        },
        {
          name: "rows",
          label: "Height",
          helper:
            "The graph's height in dashboard rows, as a card's Layout tab counts rows. The height includes the legend; each bar above the graph adds a bar's height.",
          selector: { number: { min: 2, max: 16, step: 1, mode: "slider" } },
        },
        {
          name: "full_width",
          label: "Full width",
          helper:
            "Features sit below the title in two columns. On: the graph stretches across both columns. Off: the graph takes one column.",
          selector: { boolean: {} },
        },
      ],
      // Numbers left empty stay empty, as in Home Assistant's own editor (the graph shows an hour)
      data: (c) => ({
        entities: entitiesOf(c, device, entityId),
        hours_to_show: c.hours_to_show,
        min_y_axis: c.min_y_axis,
        max_y_axis: c.max_y_axis,
        expand_legend: c.expand_legend === true,
        fit_y_data: c.fit_y_data === true,
        rows: rowsOf(c),
        colors: c.colors ?? {},
        full_width: c.full_width === true,
      }),
    };
  }

  static override styles = css`
    :host {
      display: block;
      min-width: 0;
      max-width: 100%;
      height: 100%;
    }
    .graph {
      display: flex;
      flex-direction: column;
      height: var(--prusa-history-height);
      box-sizing: border-box;
      --ha-card-background: transparent;
      --card-background-color: transparent;
      --ha-card-box-shadow: none;
      --ha-card-border-width: 0;
      --ha-card-border-color: transparent;
      --ha-card-backdrop-filter: none;
      border-radius: var(--feature-border-radius, 12px);
      overflow: hidden;
      background: var(--prusa-feature-backing, var(--prusa-feature-scrim, transparent));
    }
    /* Home Assistant's history graph card sizes its chart from its own height: it needs a box of a set height (not a minimum) to fill, or the chart is drawn 0 px tall */
    .graph > * {
      display: block;
      flex: 1 1 auto;
      min-height: 0;
      height: 100%;
    }
  `;

  /** The entities shown, which may be outside the printer. */
  protected override _watched(): string[] {
    return this._config ? entitiesOf(this._config, this._device, this._entityId) : [];
  }

  private _graph?: Card;
  private _loading = false;
  // Whether the card has placed the feature (see PLACED), and the watch on that
  private _placed = false;
  private _placement?: MutationObserver;

  /**
   * Home Assistant's chart takes the width of its box when it is first
   * drawn. In this card, a feature reaches its column (or both) only once
   * the card places it, so the graph is attached only while the feature is
   * marked as placed: it draws at its final width, not at one column's
   * first. A feature that shows nothing (such as while Home Assistant's
   * entities load) is not placed, so the graph waits for the pass that
   * places it once it shows.
   */
  override connectedCallback(): void {
    super.connectedCallback();
    const wrap = this.parentElement?.closest("hui-card-feature") ?? (this.getRootNode() as ShadowRoot).host;
    if (!wrap || wrap.localName !== "hui-card-feature" || !this._inCard(wrap)) {
      this._placed = true;
      return;
    }
    const check = () => {
      const placed = wrap.hasAttribute(PLACED);
      if (placed === this._placed) return;
      this._placed = placed;
      this.requestUpdate();
    };
    this._placed = false;
    this._placement = new MutationObserver(check);
    this._placement.observe(wrap, { attributes: true, attributeFilter: [PLACED] });
    check();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._placement?.disconnect();
  }

  /** Whether an element is inside this card (outside it, as in a plain tile card, nothing places the feature). */
  private _inCard(el: Element): boolean {
    for (let node: Node | undefined = el; node; node = (node.getRootNode() as ShadowRoot).host) {
      if ((node as Element).localName === CARD_TYPE) return true;
      if (!(node.getRootNode() instanceof ShadowRoot)) return false;
    }
    return false;
  }
  private _shown?: string;
  /** The history graph card's configuration: a fixed height (grid_options rows) makes its chart fill the feature; the legend is Home Assistant's. */
  private _graphConfig(): Config | undefined {
    const device = this._device;
    const c = this._config!;
    // Home Assistant draws an entity without a unit as a timeline bar, above the lines, on the same time axis
    const shown = entitiesOf(c, device, this._entityId).filter((id) => this._hass?.states[id]);
    if (!shown.length) return undefined;
    const heaters = this._type.controlIds(device);
    const roleOf = (entity: string) => heaters.find((id) => device.roles[id] === entity);
    const colors = this._heaterColors();
    const colorOf = (id: string) => {
      const heater = colors[id.replace("_target_temperature", "_temperature")];
      return heater && (id.endsWith("_target_temperature") ? heater.target : heater.reading);
    };
    return {
      type: "history-graph",
      entities: shown.map((entity) => {
        const role = roleOf(entity);
        return role
          ? { entity, name: historyName(role, device), color: colorOf(role) }
          : { entity, name: entityName(this._hass, entity) ?? entity };
      }),
      hours_to_show: hoursOf(c),
      grid_options: { rows: 4 },
      ...(c.expand_legend === true ? { expand_legend: true } : {}),
      ...(Number.isFinite(c.min_y_axis) ? { min_y_axis: c.min_y_axis } : {}),
      ...(Number.isFinite(c.max_y_axis) ? { max_y_axis: c.max_y_axis } : {}),
      ...(c.fit_y_data === true ? { fit_y_data: true } : {}),
    };
  }

  protected override render(): TemplateResult {
    const config = this._graphConfig();
    this._showNothing(!config);
    const key = config && JSON.stringify(config);
    if (key && key !== this._shown) {
      this._shown = key;
      if (this._graph) this._graph.setConfig(config!);
      else if (!this._loading) {
        // Home Assistant's history graph card, made by its card helpers as a dashboard makes it
        this._loading = true;
        window.loadCardHelpers?.().then((helpers) => {
          this._graph = helpers.createCardElement(JSON.parse(this._shown!)) as Card;
          this.requestUpdate();
        });
      }
    }
    if (this._graph) this._graph.hass = this._hass;
    // Taller by each timeline bar, so the graph keeps its height
    const bars = config
      ? config.entities.filter(
          (e: { entity: string }) => !this._hass?.states[e.entity]?.attributes.unit_of_measurement,
        ).length
      : 0;
    const rows = rowsOf(this._config!);
    const height = `calc(${rows} * var(--row-height, 56px) + ${rows - 1} * var(--row-gap, 8px)${bars ? ` + ${TIMELINE_GAP + bars * BAR_HEIGHT}px` : ""})`;
    return html`<div class="graph" style="--prusa-history-height: ${height}">
      ${this._placed ? this._graph : nothing}
    </div>`;
  }
}
