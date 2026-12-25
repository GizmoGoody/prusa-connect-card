// The features' editor: one element; the form is the feature's (its static editor).
import { html, LitElement, nothing, type TemplateResult } from "lit";
import { PENDING_URL } from "../const";
import { fire, memo, type Config, type FeatureContext, type HomeAssistant } from "@gizmogoody/card-package";
import { inCompact, type Moment } from "../card/options";
import { FEATURES, minimalFeature } from "../features";
import { deviceOf } from "../printer/device";
import type { FeatureForm } from "../features/base";
import { latestOf } from "./features-sync";

const label = (s: Config) => s.label ?? s.name;

// The compact view's switches, by their names in the form (saved as views.compact.print_start and print_end)
const COMPACT_FIELDS: Record<string, Moment> = {
  compact_print_start: "print_start",
  compact_print_end: "print_end",
};

/** A form with each menu's help for the option chosen (an item's choices), after its own help. */
function withChoiceHelp(schema: Config[], data: Config): Config[] {
  return schema.map((item) => {
    if (Array.isArray(item.schema))
      return {
        ...item,
        schema: withChoiceHelp(item.schema, item.name && !item.flatten ? (data?.[item.name] ?? {}) : data),
      };
    if (!item.choices) return item;
    const { choices, ...rest } = item;
    return { ...rest, helper: [item.helper, choices[data?.[item.name]]].filter(Boolean).join(" ") };
  });
}

/** The feature's options with the compact view's switches saved as views.compact, each left out when off. */
function withCompactViews(value: Config): Config {
  const out = { ...value };
  const views: Config = { ...(out.views ?? {}) };
  const compact: Config = { ...(views.compact ?? {}) };
  for (const [field, moment] of Object.entries(COMPACT_FIELDS)) {
    if (field in out) {
      if (out[field] === true) compact[moment] = true;
      else delete compact[moment];
    }
    delete out[field];
  }
  if (Object.keys(compact).length) views.compact = compact;
  else delete views.compact;
  if (Object.keys(views).length) out.views = views;
  else delete out.views;
  return out;
}
const helper = (s: Config) => s.helper;

export class PrusaFeatureEditor extends LitElement {
  private _hass?: HomeAssistant;
  private _context?: FeatureContext;
  private _config?: Config;

  set hass(hass: HomeAssistant) {
    this._hass = hass;
    this.requestUpdate();
  }

  get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  set context(context: FeatureContext) {
    this._context = context;
    this.requestUpdate();
  }

  get context(): FeatureContext | undefined {
    return this._context;
  }

  setConfig(config: Config): void {
    // Changed in the card's YAML since Home Assistant took its copy: the
    // latest, told back to Home Assistant so its copy is current too
    const latest = latestOf(config);
    this._config = latest ?? config;
    this.requestUpdate();
    if (latest) this.updateComplete.then(() => fire(this, "config-changed", { config: latest }));
  }

  /** The feature's own form, with the compact view's switches after it (see COMPACT_FIELDS). */
  private _form(): FeatureForm | undefined {
    const form =
      this._hass && this._config
        ? FEATURES[`${this._config.type ?? ""}`.replace(/^custom:/, "")]?.editor(
            this._hass,
            this._context?.entity_id,
          )
        : undefined;
    if (!form) return undefined;
    return {
      ...form,
      schema: [
        ...form.schema,
        {
          type: "expandable",
          name: "",
          flatten: true,
          title: "Compact view",
          schema: [
            {
              name: "compact_print_start",
              label: "Show when a print starts",
              helper:
                "Includes this feature in the compact view while a print is under way, from when the print starts.",
              selector: { boolean: {} },
            },
            {
              name: "compact_print_end",
              label: "Show when a print ends",
              helper:
                "Includes this feature in the compact view while no print is under way, from when a print ends.",
              selector: { boolean: {} },
            },
          ],
        },
      ],
      data: (c) => ({
        ...form.data(c),
        compact_print_start: inCompact(c, "print_start"),
        compact_print_end: inCompact(c, "print_end"),
      }),
    };
  }

  protected override render(): TemplateResult | typeof nothing {
    const form = this._form();
    if (!form) return nothing;
    const pending = form.pending;
    return html`${
        pending.length
          ? html`<ha-alert alert-type="info" style="display: block; margin-bottom: 16px">
              Not offered by the Prusa Connect integration yet: ${pending.join(", ")}. They show here once it
              offers them. Add your support to
              <a href=${PENDING_URL} target="_blank" rel="noreferrer">the request for them</a> on the
              integration's repository.</ha-alert
            >`
          : nothing
      }
      <ha-form
        .hass=${this._hass}
        .schema=${memo(withChoiceHelp(form.schema, form.data(this._config!)))}
        .data=${form.data(this._config!)}
        .computeLabel=${label}
        .computeHelper=${helper}
        @value-changed=${this._changed}
      ></ha-form
      >${form.extra?.({ config: this._config!, change: this._patch }) ?? nothing}`;
  }

  /** Only what differs from the feature's defaults is written (see minimalFeature, which the card's Save uses too). */
  private _changed(ev: CustomEvent): void {
    ev.stopPropagation();
    const form = this._form();
    if (!form) return;
    // The form's values, and what is set up outside it (extra) kept
    const shown = form.data(this._config!);
    const outside = Object.fromEntries(
      Object.entries(this._config!).filter(([key]) => key !== "type" && !(key in shown)),
    );
    const value: Config = { ...outside, ...ev.detail.value };
    for (const [key, option] of Object.entries(value)) if (option === "") delete value[key];
    for (const field of Object.keys(COMPACT_FIELDS)) if (!(field in value)) value[field] = false;
    const entityId = this._context?.entity_id;
    this._config = minimalFeature(
      { type: this._config!.type, ...withCompactViews(value) },
      deviceOf(this._hass, entityId),
      entityId,
    );
    fire(this, "config-changed", { config: this._config });
    this.requestUpdate();
  }

  /** A change set up outside the form (see FeatureForm.extra): its keys, an empty one left out. */
  private _patch = (patch: Config): void => {
    const config: Config = { ...this._config, ...patch };
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || (typeof value === "object" && value && !Object.keys(value).length))
        delete config[key];
    }
    this._config = config;
    fire(this, "config-changed", { config });
    this.requestUpdate();
  };
}
