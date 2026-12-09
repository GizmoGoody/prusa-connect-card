// Crop presets, set up in the cameras feature's editor on the camera's
// whole view (Home Assistant's hui-image). Calibrate bed and Add preset mark
// a crop area the same way as a custom crop on the dashboard: taps at its
// far left, far right, top and bottom, in any order, then Done (see
// features/crops.ts). The bed
// gives the Bed preset; a preset is named once it is marked. Both are listed
// below the view, where a preset can be renamed, and either deleted. Fires
// crops-changed with the feature's new `crops`.
import { css, html, LitElement, nothing, svg, type TemplateResult } from "lit";
import { entityName, fire, select, type Config, type HomeAssistant } from "../ha";
import { boxOf, cameraCrops, withCameraCrops, type CameraCrops, type Crop, type Point } from "../features/crops";

type Image = HTMLElement & { hass?: HomeAssistant; entity?: string; cameraImage?: string };
type Mode = "idle" | "bed" | "preset" | "name";
// Names the Crop key gives its own presets
const RESERVED = ["uncropped", "bed", "custom"];

export class PrusaCropSetup extends LitElement {
  static override properties = {
    hass: { attribute: false }, cameras: { attribute: false }, config: { attribute: false },
    _camera: { state: true }, _mode: { state: true }, _points: { state: true }, _name: { state: true }, _drafts: { state: true },
  };

  hass?: HomeAssistant;
  cameras: string[] = [];
  /** The cameras feature's configuration, whose `crops` this sets up. */
  config: Config = {};
  private _camera?: string;
  private _mode: Mode = "idle";
  private _points: Point[] = [];
  // A preset marked, waiting for its name
  private _marked?: Crop;
  private _name = "";
  // Names typed in the list that are not saved yet (empty or already used), by preset
  private _drafts = new Map<number, string>();
  private _image?: Image;
  private _loading = false;

  static override styles = css`
    :host { display: block; margin-top: 24px; }
    h3 { margin: 0 0 4px; font-size: var(--ha-font-size-l, 16px); font-weight: var(--ha-font-weight-medium, 500); }
    p { margin: 0 0 12px; color: var(--secondary-text-color); }
    ul { margin: 0 0 12px; padding-inline-start: 20px; color: var(--secondary-text-color); }
    li { margin-bottom: 4px; }
    .picture { position: relative; border-radius: var(--ha-card-border-radius, 12px); overflow: hidden; background: #111; touch-action: manipulation; }
    .picture.tapping { cursor: crosshair; }
    .picture hui-image { display: block; }
    svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
    .bed { fill: rgba(33, 150, 243, .15); stroke: var(--info-color, #2196f3); stroke-width: 2; vector-effect: non-scaling-stroke; }
    .marking { fill: none; stroke: var(--primary-color, #03a9f4); stroke-width: 2; vector-effect: non-scaling-stroke; }
    .preset { fill: none; stroke: var(--warning-color, #ff9800); stroke-width: 2; vector-effect: non-scaling-stroke; stroke-dasharray: 6 4; }
    .point { fill: var(--primary-color, #03a9f4); stroke: #fff; stroke-width: 2; vector-effect: non-scaling-stroke; }
    .hint { margin: 8px 0; color: var(--primary-text-color); }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 8px 0 16px; }
    .naming ha-form { flex: 1 1 200px; }
    .row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .row ha-form, .row .name { flex: 1 1 auto; }
    .row .name { padding: 0 16px; }
  `;

  /** The camera set up: the one chosen, or the feature's first. */
  private get _shown(): string | undefined {
    return this._camera && this.cameras.includes(this._camera) ? this._camera : this.cameras[0];
  }

  private get _crops(): CameraCrops {
    return cameraCrops(this.config, this._shown ?? "");
  }

  protected override render(): TemplateResult | typeof nothing {
    const camera = this._shown;
    if (!this.hass || !camera) return nothing;
    const { bed, presets } = this._crops;
    const image = this._imageOf(camera);
    const points = this._points;
    const marking = this._mode === "bed" || this._mode === "preset";
    const counted = points.length ? ` ${points.length === 1 ? "1 point" : `${points.length} points`} so far.` : "";
    const hint = this._mode === "bed"
      ? `Tap the bed's far left, far right, top and bottom, in any order; where the bed leaves the view, tap the view's edge. The crop area's sides pass through the outermost taps. Then press Done.${counted}`
      : this._mode === "preset" ? `Tap the far left, far right, top and bottom of the crop area, in any order. Its sides pass through the outermost taps. Then press Done.${counted}` : "";
    const marked = this._mode === "name" ? this._marked : boxOf(points);
    return html`
      <h3>Crop presets</h3>
      <p>Areas of this camera's view that the Crop key can zoom to.</p>
      <ul>
        <li><b>Calibrate bed</b>: Mark the bed's crop area in the view below to add Bed to the Crop key.</li>
        <li><b>Add preset</b>: Mark any other crop area, such as one side of the bed, and give it a name.</li>
      </ul>
      <p>Presets are saved with the card.</p>
      ${this.cameras.length > 1 ? html`<ha-form .hass=${this.hass} .data=${{ camera }}
        .schema=${[{ name: "camera", selector: select(this.cameras.map((id) => [id, entityName(this.hass, id) ?? id])) }]}
        .computeLabel=${() => "Camera"} @value-changed=${this._pickCamera}></ha-form>` : nothing}
      <div class="picture ${marking ? "tapping" : ""}" @click=${this._tap}>
        ${image ?? nothing}
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          ${bed && this._mode !== "bed" ? svg`<rect class="bed" x=${bed.x} y=${bed.y} width=${bed.w} height=${bed.h}></rect>` : nothing}
          ${presets.map((p) => svg`<rect class="preset" x=${p.x} y=${p.y} width=${p.w} height=${p.h}></rect>`)}
          ${marked ? svg`<rect class="marking" x=${marked.x} y=${marked.y} width=${marked.w} height=${marked.h}></rect>` : nothing}
          ${marking ? points.map((p) => svg`<circle class="point" cx=${p[0]} cy=${p[1]} r="0.008"></circle>`) : nothing}
        </svg>
      </div>
      ${hint ? html`<div class="hint">${hint}</div>` : nothing}
      ${this._actions(!!bed, !!marked, points.length > 0)}
      ${bed ? html`<div class="row"><span class="name">Bed</span>
        <ha-icon-button .label=${"Delete Bed"} @click=${this._deleteBed}><ha-icon icon="mdi:delete"></ha-icon></ha-icon-button></div>` : nothing}
      ${presets.map((p, i) => html`<div class="row">
        <ha-form .hass=${this.hass} .data=${{ name: this._drafts.get(i) ?? p.name }} .schema=${[{ name: "name", required: true, selector: { text: {} } }]}
          .computeLabel=${() => "Name"} .computeError=${() => "Another preset has this name"}
          .error=${this._drafts.has(i) && this._drafts.get(i)!.trim() ? { name: "taken" } : undefined}
          @value-changed=${(ev: CustomEvent) => this._rename(i, ev.detail.value.name ?? "")}></ha-form>
        <ha-icon-button .label=${`Delete ${p.name}`} @click=${() => this._delete(i)}><ha-icon icon="mdi:delete"></ha-icon></ha-icon-button>
      </div>`)}`;
  }

  private _actions(calibrated: boolean, marked: boolean, tapped: boolean): TemplateResult {
    if (this._mode === "idle") {
      return html`<div class="actions">
        <ha-button @click=${() => this._start("bed")}>${calibrated ? "Calibrate bed again" : "Calibrate bed"}</ha-button>
        <ha-button @click=${() => this._start("preset")}>Add preset</ha-button>
      </div>`;
    }
    if (this._mode === "name") {
      const name = this._name.trim();
      const taken = !this._free(name);
      return html`<div class="actions naming">
        <ha-form .hass=${this.hass} .data=${{ name: this._name }} .schema=${[{ name: "name", required: true, selector: { text: {} } }]}
          .computeLabel=${() => "Preset name"} .computeError=${() => "Another preset has this name"}
          .error=${taken && name ? { name: "taken" } : undefined}
          @value-changed=${(ev: CustomEvent) => (this._name = ev.detail.value.name ?? "")}
          @keydown=${(ev: KeyboardEvent) => ev.key === "Enter" && this._addPreset()}></ha-form>
        <ha-button ?disabled=${!name || taken} @click=${this._addPreset}>Save</ha-button>
        <ha-button appearance="plain" @click=${() => this._start("idle")}>Cancel</ha-button>
      </div>`;
    }
    return html`<div class="actions">
      <ha-button ?disabled=${!marked} @click=${this._done}>Done</ha-button>
      <ha-button appearance="plain" ?disabled=${!tapped} @click=${this._undo}>Undo the last point</ha-button>
      <ha-button appearance="plain" @click=${() => this._start("idle")}>Cancel</ha-button>
    </div>`;
  }

  /** Home Assistant's image of the camera: the whole view, as its picture cards load it. */
  private _imageOf(camera: string): Image | undefined {
    if (!customElements.get("hui-image")) {
      if (!this._loading) {
        this._loading = true;
        window.loadCardHelpers?.()
          .then((helpers) => helpers.createCardElement({ type: "picture-entity", entity: camera, camera_image: camera }))
          .then(() => customElements.whenDefined("hui-image"))
          .then(() => this.requestUpdate());
      }
      return undefined;
    }
    if (this._image?.cameraImage !== camera) {
      this._image = document.createElement("hui-image") as Image;
      Object.assign(this._image, { entity: camera, cameraImage: camera });
    }
    this._image.hass = this.hass;
    return this._image;
  }

  private _pickCamera = (ev: CustomEvent) => {
    this._camera = ev.detail.value.camera;
    this._start("idle");
  };

  private _start(mode: Mode): void {
    this._mode = mode;
    this._points = [];
    this._marked = undefined;
    this._name = "";
  }

  /** A tap in the view, as shares of its width and height (on its edge when just past it), while the bed or a preset is marked. */
  private _tap = (ev: MouseEvent) => {
    if (this._mode !== "bed" && this._mode !== "preset") return;
    const box = (this._image ?? (ev.currentTarget as HTMLElement)).getBoundingClientRect();
    if (!box.width || !box.height) return;
    const point = [(ev.clientX - box.left) / box.width, (ev.clientY - box.top) / box.height].map((n) => Math.min(1, Math.max(0, n))) as Point;
    this._points = [...this._points, point];
  };

  private _undo = () => {
    this._points = this._points.slice(0, -1);
  };

  /** Done: the crop area through the outermost taps; the bed is saved, and a preset asks for its name. */
  private _done = async () => {
    const box = boxOf(this._points);
    if (!box) return;
    if (this._mode === "bed") {
      this._save({ ...this._crops, bed: box });
      this._start("idle");
      return;
    }
    this._mode = "name";
    this._marked = box;
    this._points = [];
    // The name field takes the keyboard as soon as it shows
    await this.updateComplete;
    (this.renderRoot.querySelector(".naming ha-form") as HTMLElement | null)?.focus();
  };

  /** Whether a name is free for a preset (not the Crop key's own, nor another preset's but the one renamed). */
  private _free(name: string, except?: number): boolean {
    const key = name.toLowerCase();
    return !RESERVED.includes(key) && !this._crops.presets.some((p, i) => i !== except && p.name.toLowerCase() === key);
  }

  private _addPreset = () => {
    const name = this._name.trim();
    if (!this._marked || !name || !this._free(name)) return;
    const crops = this._crops;
    this._save({ ...crops, presets: [...crops.presets, { name, ...this._marked }] });
    this._start("idle");
  };

  private _deleteBed = () => this._save({ ...this._crops, bed: undefined });

  /** A preset renamed: saved as it is typed, unless the name is empty or already used, which waits in the field. */
  private _rename(index: number, typed: string): void {
    const name = typed.trim();
    const crops = this._crops;
    if (!name || !this._free(name, index)) {
      this._drafts = new Map(this._drafts).set(index, typed);
      return;
    }
    this._drafts = new Map([...this._drafts].filter(([i]) => i !== index));
    this._save({ ...crops, presets: crops.presets.map((p, i) => (i === index ? { ...p, name } : p)) });
  }

  private _delete(index: number): void {
    this._drafts = new Map();
    const crops = this._crops;
    this._save({ ...crops, presets: crops.presets.filter((_, i) => i !== index) });
  }

  /** The shown camera's bed or presets changed: the feature's new crops. */
  private _save(crops: CameraCrops): void {
    const all = withCameraCrops(this.config, this._shown!, crops);
    this.config = { ...this.config, crops: all };
    fire(this, "crops-changed", { crops: all.length ? all : undefined });
  }
}
