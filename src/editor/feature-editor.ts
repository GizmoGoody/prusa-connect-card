// The features' editor: one element; the form is the feature's (its static editor).
import { html, LitElement, nothing, type TemplateResult } from "lit";
import { PENDING_URL } from "../const";
import {
  fire,
  latestOf,
  memo,
  type Config,
  type FeatureContext,
  type HomeAssistant,
} from "@gizmogoody/card-package";
import { FEATURES, minimalFeature } from "../features";
import { deviceOf } from "../printer/device";
import type { FeatureForm } from "../features/base";

const label = (s: Config) => s.label ?? s.name;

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

  /** The feature's own form. */
  private _form(): FeatureForm | undefined {
    return this._hass && this._config
      ? FEATURES[`${this._config.type ?? ""}`.replace(/^custom:/, "")]?.editor(
          this._hass,
          this._context?.entity_id,
          this._config,
        )
      : undefined;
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
        .schema=${memo(form.schema)}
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
    const entityId = this._context?.entity_id;
    this._config = minimalFeature(
      { type: this._config!.type, ...value },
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
