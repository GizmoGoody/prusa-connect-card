// Crop presets, set up in the cameras feature's editor on the camera's own
// picture (Home Assistant's hui-image, the whole picture). Calibrate bed and
// Add preset are marked the same way as a custom crop on the dashboard:
// points tapped around the part, in any order, then Done (see
// features/crops.ts). The bed gives the Bed preset; a preset is named in the
// list below, where it can be renamed or deleted. Fires crops-changed with
// the feature's new `crops`.
import { css, html, LitElement, nothing, svg, type TemplateResult } from "lit";
import { entityName, fire, select, type Config, type HomeAssistant } from "../ha";
import { boxOf, cameraCrops, outline, rounded, type Point } from "../features/crops";

type Image = HTMLElement & { hass?: HomeAssistant; entity?: string; cameraImage?: string };
type Mode = "idle" | "bed" | "preset";

export class PrusaCropSetup extends LitElement {
  static override properties = {
    hass: { attribute: false }, cameras: { attribute: false }, crops: { attribute: false },
    _camera: { state: true }, _mode: { state: true }, _points: { state: true },
  };

  hass?: HomeAssistant;
  cameras: string[] = [];
  crops: Config = {};
  private _camera?: string;
  private _mode: Mode = "idle";
  private _points: Point[] = [];
  private _image?: Image;
  private _loading = false;

  static override styles = css`
    :host { display: block; margin-top: 24px; }
    h3 { margin: 0 0 4px; font-size: var(--ha-font-size-l, 16px); font-weight: var(--ha-font-weight-medium, 500); }
    p { margin: 0 0 12px; color: var(--secondary-text-color); }
    .picture { position: relative; border-radius: var(--ha-card-border-radius, 12px); overflow: hidden; background: #111; touch-action: manipulation; }
    .picture.tapping { cursor: crosshair; }
    .picture hui-image { display: block; }
    svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
    .bed { fill: rgba(33, 150, 243, .15); stroke: var(--info-color, #2196f3); stroke-width: 2; vector-effect: non-scaling-stroke; }
    .preset { fill: none; stroke: var(--warning-color, #ff9800); stroke-width: 2; vector-effect: non-scaling-stroke; stroke-dasharray: 6 4; }
    .point { fill: var(--primary-color, #03a9f4); stroke: #fff; stroke-width: 2; vector-effect: non-scaling-stroke; }
    .hint { margin: 8px 0; color: var(--primary-text-color); }
    ul { margin: 0 0 12px; padding-inline-start: 20px; color: var(--secondary-text-color); }
    li { margin-bottom: 4px; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 16px; }
    .preset-row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .preset-row ha-form { flex: 1 1 auto; }
  `;

  /** The camera set up: the one chosen, or the feature's first. */
  private get _shown(): string | undefined {
    return this._camera && this.cameras.includes(this._camera) ? this._camera : this.cameras[0];
  }

  protected override render(): TemplateResult | typeof nothing {
    const camera = this._shown;
    if (!this.hass || !camera) return nothing;
    const { bed, presets } = cameraCrops(this.crops, camera);
    const image = this._imageOf(camera);
    const points = this._points;
    const marking = this._mode !== "idle";
    const counted = points.length ? ` ${points.length === 1 ? "1 point" : `${points.length} points`} so far.` : "";
    const hint = this._mode === "bed"
      ? `Tap points around the bed, in any order: its corners, and where it runs out of the picture, the picture's edge. Then press Done.${counted}`
      : this._mode === "preset" ? `Tap points around the part to show, in any order (two opposite corners are enough). Then press Done.${counted}` : "";
    const marked = boxOf(points);
    return html`
      <h3>Crop presets</h3>
      <p>The parts of this camera's picture that the Crop key on the card can zoom to. It always offers Uncropped, the whole picture.</p>
      <ul>
        <li><b>Calibrate bed</b>: mark the bed on the picture below, and the Crop key offers Bed.</li>
        <li><b>Add preset</b>: mark any other part, such as one side of the bed, then name it in the list below.</li>
      </ul>
      <p>Presets are saved with the card, for everyone who sees it.</p>
      ${this.cameras.length > 1 ? html`<ha-form .hass=${this.hass} .data=${{ camera }}
        .schema=${[{ name: "camera", selector: select(this.cameras.map((id) => [id, entityName(this.hass, id) ?? id])) }]}
        .computeLabel=${() => "Camera"} @value-changed=${this._pickCamera}></ha-form>` : nothing}
      <div class="picture ${marking ? "tapping" : ""}" @click=${this._tap}>
        ${image ?? nothing}
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          ${bed && this._mode !== "bed" ? svg`<polygon class="bed" points=${outline(bed).map((p) => p.join(",")).join(" ")}></polygon>` : nothing}
          ${presets.map((p) => svg`<rect class="preset" x=${p.x} y=${p.y} width=${p.w} height=${p.h}></rect>`)}
          ${marking && points.length > 1 ? svg`<polygon class="bed" points=${outline(points).map((p) => p.join(",")).join(" ")}></polygon>` : nothing}
          ${marked ? svg`<rect class="preset" x=${marked.x} y=${marked.y} width=${marked.w} height=${marked.h}></rect>` : nothing}
          ${points.map((p) => svg`<circle class="point" cx=${p[0]} cy=${p[1]} r="0.008"></circle>`)}
        </svg>
      </div>
      ${hint ? html`<div class="hint">${hint}</div>` : nothing}
      <div class="actions">
        ${this._mode === "idle" ? html`
          <ha-button @click=${() => this._start("bed")}>${bed ? "Calibrate bed again" : "Calibrate bed"}</ha-button>
          <ha-button @click=${() => this._start("preset")}>Add preset</ha-button>
          ${bed ? html`<ha-button @click=${this._forgetBed}>Forget the bed</ha-button>` : nothing}`
        : html`
          <ha-button ?disabled=${!marked} @click=${this._done}>Done</ha-button>
          <ha-button appearance="plain" ?disabled=${!points.length} @click=${this._undo}>Undo the last point</ha-button>
          <ha-button appearance="plain" @click=${() => this._start("idle")}>Cancel</ha-button>`}
      </div>
      ${presets.map((p, i) => html`<div class="preset-row">
        <ha-form .hass=${this.hass} .data=${{ name: p.name }} .schema=${[{ name: "name", selector: { text: {} } }]}
          .computeLabel=${() => "Preset name"} @value-changed=${(ev: CustomEvent) => this._rename(i, ev.detail.value.name)}></ha-form>
        <ha-button @click=${() => this._delete(i)}>Delete</ha-button>
      </div>`)}`;
  }

  /** Home Assistant's image of the camera: the whole picture, as its picture cards load it. */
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
  }

  /** A tap on the picture, as shares of its width and height, while the bed or a preset is marked. */
  private _tap = (ev: MouseEvent) => {
    if (this._mode === "idle") return;
    const box = (this._image ?? (ev.currentTarget as HTMLElement)).getBoundingClientRect();
    if (!box.width || !box.height) return;
    const point = [(ev.clientX - box.left) / box.width, (ev.clientY - box.top) / box.height].map((n) => rounded(Math.min(1, Math.max(0, n)))) as Point;
    this._points = [...this._points, point];
  };

  private _undo = () => {
    this._points = this._points.slice(0, -1);
  };

  /** Done: the bed's points are saved as they are; a preset is the box around its points, named in the list. */
  private _done = () => {
    const points = this._points;
    const box = boxOf(points);
    if (!box) return;
    if (this._mode === "bed") {
      this._save({ bed: points });
    } else {
      const { presets } = cameraCrops(this.crops, this._shown!);
      const crop = Object.fromEntries(Object.entries(box).map(([k, n]) => [k, rounded(n)]));
      this._save({ presets: [...presets, { name: `Preset ${presets.length + 1}`, ...crop }] });
    }
    this._start("idle");
  };

  private _forgetBed = () => this._save({ bed: undefined });

  private _rename(index: number, name: string): void {
    const { presets } = cameraCrops(this.crops, this._shown!);
    this._save({ presets: presets.map((p, i) => (i === index ? { ...p, name: name ?? "" } : p)) });
  }

  private _delete(index: number): void {
    const { presets } = cameraCrops(this.crops, this._shown!);
    this._save({ presets: presets.filter((_, i) => i !== index) });
  }

  /** The shown camera's bed or presets changed: the feature's crops, an empty camera left out. */
  private _save(change: Partial<{ bed: Point[] | undefined; presets: Config[] }>): void {
    const camera = this._shown!;
    const entry: Config = { ...(this.crops[camera] ?? {}), ...change };
    if (!entry.bed) delete entry.bed;
    if (!entry.presets?.length) delete entry.presets;
    const crops: Config = { ...this.crops, [camera]: entry };
    if (!Object.keys(entry).length) delete crops[camera];
    this.crops = crops;
    fire(this, "crops-changed", { crops });
  }
}
