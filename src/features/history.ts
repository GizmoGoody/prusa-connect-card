// Prusa history: Home Assistant's own history graph card of the heaters'
// readings and targets, and a timeline of any other entities (the
// printer's state by default) above it on the same hours, with its options (hours_to_show, expand_legend,
// min_y_axis, max_y_axis, fit_y_data) in the same editor
// fields as its own editor, each heater in its color (Prusa Connect's
// palette, or the one given under Colors) and its target the same color
// dimmed, each line named short in the legend. The graph zooms and pans as
// Home Assistant's does (pinch or scroll, and drag).
import { css, html, type TemplateResult } from "lit";
import { entityName, type Config, type HomeAssistant } from "../ha";
import { heaterIds, targetOf } from "../printer/controls";
import { deviceOf, type Device } from "../printer/device";
import { historyName } from "../printer/history";
import { PrusaElement, type FeatureForm } from "./base";

type Card = HTMLElement & { setConfig(config: Config): void; hass?: HomeAssistant };

// As Home Assistant's history graph card: an hour unless set
const DEFAULT_HOURS = 1;

const hoursOf = (c: Config): number => (Number(c.hours_to_show) > 0 ? Number(c.hours_to_show) : DEFAULT_HOURS);

// The timeline's entities: as given, or the printer's state (the card's entity)
const timelineOf = (c: Config, entityId?: string): string[] =>
  Array.isArray(c.timeline) ? c.timeline.filter((id: unknown) => typeof id === "string") : entityId ? [entityId] : [];

// The graph's height (px), and each timeline bar's with the gap above the timeline
const GRAPH_HEIGHT = 240;
const BAR_HEIGHT = 32;
const TIMELINE_GAP = 16;

export class PrusaHistory extends PrusaElement {
  static override label = "History";
  static override pickerName = "Prusa history";
  static override controlsKey = "entities";
  static override form = { label: "Entities" };

  static override controlIds(device: Device): string[] {
    return heaterIds(device).flatMap((reading) => [reading, targetOf(reading)]);
  }

  /** The editor: the lines shown, then Home Assistant's history graph options as its own editor has them, then Colors and the layout. */
  static override editor(hass: HomeAssistant, entityId?: string): FeatureForm {
    const base = super.editor(hass, entityId);
    const device = deviceOf(hass, entityId);
    const heaters = heaterIds(device);
    return {
      pending: base.pending,
      schema: [
        ...base.schema,
        {
          name: "timeline", label: "Timeline",
          helper: "Any entities, each a bar above the graph over the same hours, so the two line up. The first is on top. The printer's state by default.",
          selector: { entity: { multiple: true, reorder: true } },
        },
        {
          name: "", type: "grid", schema: [
            { name: "hours_to_show", label: "Hours to show", selector: { number: { min: 0, step: "any", mode: "box" } } },
            { name: "expand_legend", label: "Expand legend", selector: { boolean: {} } },
          ],
        },
        {
          name: "", type: "grid", schema: [
            { name: "min_y_axis", label: "Minimum Y axis", selector: { number: { mode: "box", step: "any" } } },
            { name: "max_y_axis", label: "Maximum Y axis", selector: { number: { mode: "box", step: "any" } } },
          ],
        },
        {
          name: "fit_y_data", label: "Fit Y axis to the data", selector: { boolean: {} },
          visible: { condition: "or", conditions: [{ field: "min_y_axis", operator: "exists" }, { field: "max_y_axis", operator: "exists" }] },
        },
        {
          name: "colors", type: "expandable", title: "Colors",
          schema: heaters.map((id) => ({
            name: id, label: historyName(id, device),
            helper: "Its target is the same color, dimmed. The heater's field in Prusa temperatures shows it in these colors too.",
            selector: { ui_color: {} },
          })),
        },
        {
          name: "full_width", label: "Full width",
          helper: "The features sit beside the title in two columns. On: the graph stretches across both. Off: it takes one column.",
          selector: { boolean: {} },
        },
      ],
      // Numbers left empty stay empty, as in Home Assistant's own editor (the graph shows an hour)
      data: (c) => ({
        ...base.data(c),
        timeline: timelineOf(c, entityId),
        hours_to_show: c.hours_to_show, min_y_axis: c.min_y_axis, max_y_axis: c.max_y_axis,
        expand_legend: c.expand_legend === true,
        fit_y_data: c.fit_y_data === true, colors: c.colors ?? {}, full_width: c.full_width === true,
      }),
    };
  }

  static override styles = css`
    :host { display: block; min-width: 0; max-width: 100%; height: 100%; }
    .graph {
      display: flex; flex-direction: column; height: var(--prusa-history-height); box-sizing: border-box;
      --ha-card-background: transparent; --card-background-color: transparent; --ha-card-box-shadow: none;
      --ha-card-border-width: 0; --ha-card-border-color: transparent; --ha-card-backdrop-filter: none;
      border-radius: var(--feature-border-radius, 12px); overflow: hidden;
      background: var(--prusa-feature-backing, var(--prusa-feature-scrim, transparent));
    }
    /* Home Assistant's history graph card sizes its chart from its own height: it needs a box of a set height (not a minimum) to fill, or the chart is drawn 0 px tall */
    .graph > * { display: block; flex: 1 1 auto; min-height: 0; height: 100%; }
  `;

  /** The timeline's entities, which may be outside the printer. */
  protected override _watched(): string[] {
    return this._config ? timelineOf(this._config, this._entityId) : [];
  }

  private _graph?: Card;
  private _loading = false;
  private _shown?: string;
  /** The history graph card's configuration: a fixed height (grid_options rows) makes its chart fill the feature; the legend is Home Assistant's. */
  private _graphConfig(): Config | undefined {
    const device = this._device;
    const ids = this._chosen().filter((id) => this._type.controlIds(device).includes(id) && device.roles[id]);
    const c = this._config!;
    // Home Assistant draws an entity without a unit as a timeline bar, above the lines, on the same time axis
    const timeline = timelineOf(c, this._entityId).filter((id) => this._hass?.states[id]);
    if (!ids.length && !timeline.length) return undefined;
    const colors = this._heaterColors();
    const colorOf = (id: string) => {
      const heater = colors[id.replace("_target_temperature", "_temperature")];
      return heater && (id.endsWith("_target_temperature") ? heater.target : heater.reading);
    };
    return {
      type: "history-graph",
      entities: [
        ...timeline.map((id) => ({ entity: id, name: entityName(this._hass, id) ?? id })),
        ...ids.map((id) => ({ entity: device.roles[id], name: historyName(id, device), color: colorOf(id) })),
      ],
      hours_to_show: hoursOf(c), grid_options: { rows: 4 },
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
    const bars = config ? config.entities.filter((e: { entity: string }) => !this._hass?.states[e.entity]?.attributes.unit_of_measurement).length : 0;
    const height = GRAPH_HEIGHT + (bars ? TIMELINE_GAP + bars * BAR_HEIGHT : 0);
    return html`<div class="graph" style="--prusa-history-height: ${height}px">${this._graph}</div>`;
  }
}
