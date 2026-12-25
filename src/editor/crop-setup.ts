// Crop presets, set up in the cameras feature's editor on the camera's
// whole view (Home Assistant's hui-image). Calibrate top, Calibrate bottom
// and Add preset mark a crop area by taps at its left, right, top and
// bottom edges, in any order, then Done (see features/crops.ts). Top and Bottom keep the printer's Z
// height, and give Bed, Print and Nozzle; a preset is named once it is marked.
// All are listed below the view, where a preset can be renamed, and each
// deleted. The margin above the print, which Print and Nozzle show, is set
// here too. Fires crops-changed with the feature's new `crops`, and
// margin-changed with its `print_margin`.
import { css, html, LitElement, nothing, svg, type TemplateResult } from "lit";
import { entityName, fire, memo, select, type Config, type HomeAssistant } from "@gizmogoody/card-package";
import {
  boxOf,
  cameraCrops,
  cropShape,
  MAX_POINTS,
  PRINT_MARGIN,
  withCameraCrops,
  type CameraCrops,
  type Crop,
  type Level,
  type Point,
} from "../features/crops";

type Image = HTMLElement & { hass?: HomeAssistant; entity?: string; cameraImage?: string };
type Mode = "idle" | "top" | "bottom" | "preset" | "name";
// Names the Crop key gives its own presets
const RESERVED = ["uncropped", "bed", "print", "nozzle", "custom"];
// What each calibration marks, by what moves in Z (see features/crops.ts)
const EDGE = "Where the bed leaves the view, tap the view's edge.";
const MARKS: Record<"bed" | "head", Record<"top" | "bottom", string>> = {
  bed: {
    top: `Raise the bed to the nozzle (Z near 0), then tap the left, right, top and bottom edges of the bed, in any order. ${EDGE}`,
    bottom: `Lower the bed all the way, then tap the left, right, top and bottom edges of the bed, in any order. ${EDGE}`,
  },
  head: {
    top: "Raise the print head all the way, then move it to the left, right, front and back of its travel, and tap the nozzle tip at each.",
    bottom: `Tap the left, right, top and bottom edges of the bed, in any order, moving the bed so that its whole travel is marked. ${EDGE}`,
  },
};
const PRESET_MARK = "Tap the left, right, top and bottom edges of the crop area, in any order.";
// The name field of a crop
const NAME_SCHEMA = [{ name: "name", required: true, selector: { text: {} } }];

export class PrusaCropSetup extends LitElement {
  static override properties = {
    hass: { attribute: false },
    cameras: { attribute: false },
    config: { attribute: false },
    zMoves: { attribute: false },
    zEntity: { attribute: false },
    _camera: { state: true },
    _mode: { state: true },
    _points: { state: true },
    _name: { state: true },
    _drafts: { state: true },
  };

  hass?: HomeAssistant;
  cameras: string[] = [];
  /** The cameras feature's configuration, whose `crops` this sets up. */
  config: Config = {};
  /** What moves up and down on the printer as a print grows. */
  zMoves: "bed" | "head" = "bed";
  /** The printer's Z height sensor, read when Top or Bottom is marked. */
  zEntity?: string;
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
    :host {
      display: block;
      margin-top: 24px;
    }
    h3 {
      margin: 0 0 4px;
      font-size: var(--ha-font-size-l, 16px);
      font-weight: var(--ha-font-weight-medium, 500);
    }
    p {
      margin: 0 0 12px;
      color: var(--secondary-text-color);
    }
    ul {
      margin: 0 0 12px;
      padding-inline-start: 20px;
      color: var(--secondary-text-color);
    }
    li {
      margin-bottom: 4px;
    }
    .picture {
      position: relative;
      border-radius: var(--ha-card-border-radius, 12px);
      overflow: hidden;
      background: #111;
      touch-action: manipulation;
    }
    .picture.tapping {
      cursor: crosshair;
    }
    .picture hui-image {
      display: block;
    }
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      overflow: visible;
    }
    .saved {
      fill: none;
      stroke: var(--info-color, #2196f3);
      stroke-width: 2;
      vector-effect: non-scaling-stroke;
    }
    .marking {
      fill: none;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 2;
      vector-effect: non-scaling-stroke;
    }
    .tag {
      position: absolute;
      margin: 2px;
      padding: 1px 4px;
      border-radius: 4px;
      pointer-events: none;
      white-space: nowrap;
      background: var(--info-color, #2196f3);
      color: #fff;
      font-size: 10px;
      font-weight: var(--ha-font-weight-medium, 500);
      letter-spacing: 0.04em;
      text-transform: uppercase;
      line-height: 14px;
    }
    .point {
      fill: var(--primary-color, #03a9f4);
      stroke: #fff;
      stroke-width: 2;
      vector-effect: non-scaling-stroke;
    }
    .hint {
      margin: 8px 0;
      color: var(--primary-text-color);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 8px 0 16px;
    }
    .naming ha-form {
      flex: 1 1 200px;
    }
    .margin {
      display: block;
      margin: 8px 0 16px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    .row ha-form,
    .row .name {
      flex: 1 1 auto;
    }
    .row .name {
      padding: 0 16px;
    }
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
    const { top, bottom, presets } = this._crops;
    const image = this._imageOf(camera);
    const points = this._points;
    const level = this._mode === "top" || this._mode === "bottom" ? this._mode : undefined;
    const marking = !!level || this._mode === "preset";
    const counted = points.length
      ? ` ${points.length === 1 ? "1 point" : `${points.length} points`} so far.`
      : "";
    const z = this._z();
    const zNow =
      z === undefined
        ? " The printer's Z height is not known now, so this cannot be saved."
        : ` Z is now ${z} mm.`;
    const hint = level
      ? `${MARKS[this.zMoves][level]} Then tap Done.${zNow}${counted}`
      : this._mode === "preset"
        ? `${PRESET_MARK} Then tap Done.${counted}`
        : "";
    const marked = this._mode === "name" ? this._marked : boxOf(points);
    const calibrations = (
      [
        ["top", top],
        ["bottom", bottom],
      ] as const
    ).filter((c): c is ["top" | "bottom", Level] => !!c[1]);
    // The saved crop areas drawn on the view, each labeled (not the one being marked again): Top and
    // Bottom as marked, which Bed, Print and Nozzle are worked out from, and each preset as it shows
    const saved: [string, Crop][] = [
      ...calibrations.filter(([name]) => name !== level),
      ...presets.map((p) => [p.name, this._shownOf(p)] as [string, Crop]),
    ];
    return html` <h3>Crop presets</h3>
      <p>Areas of this camera's view that the Crop control can zoom to.</p>
      <ul>
        ${
          this.zMoves === "bed"
            ? html`<li>
                <b>Calibrate top</b> and <b>Calibrate bottom</b>: Mark the bed in the view below, first raised
                to the nozzle, then lowered all the way. Crop then offers Bed, which follows the bed as it
                moves; Print, which also takes in the print; and Nozzle, which shows only the top of the
                print.
              </li>`
            : html`<li>
                  <b>Calibrate bottom</b>: Mark the bed in the view below, across its whole travel. Crop then
                  offers Bed.
                </li>
                <li>
                  <b>Calibrate top</b>: Mark where the nozzle reaches with the print head raised all the way.
                  Crop then also offers Print, which takes in the print too, and Nozzle, which shows only the
                  top of the print.
                </li>`
        }
        <li><b>Add preset</b>: Mark any other crop area, such as one side of the bed, and give it a name.</li>
      </ul>
      <p>Presets are saved with the card.</p>
      ${
        this.cameras.length > 1
          ? html`<ha-form
              .hass=${this.hass}
              .data=${{ camera }}
              .schema=${memo([{ name: "camera", selector: select(this.cameras.map((id) => [id, entityName(this.hass, id) ?? id])) }])}
              .computeLabel=${() => "Camera"}
              @value-changed=${this._pickCamera}
            ></ha-form>`
          : nothing
      }
      <div class="picture ${marking ? "tapping" : ""}" @click=${this._tap}>
        ${image ?? nothing}
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          ${saved.map(([, c]) => svg`<rect class="saved" x=${c.x} y=${c.y} width=${c.w} height=${c.h}></rect>`)}
          ${marked ? svg`<rect class="marking" x=${marked.x} y=${marked.y} width=${marked.w} height=${marked.h}></rect>` : nothing}
          ${marking ? points.map((p) => svg`<circle class="point" cx=${p[0]} cy=${p[1]} r="0.008"></circle>`) : nothing}
        </svg>
        ${saved.map(([name, c]) => html`<span class="tag" style=${`left: ${c.x * 100}%; top: ${c.y * 100}%`}>${name}</span>`)}
      </div>
      ${hint ? html`<div class="hint">${hint}</div>` : nothing}
      ${this._actions(!!marked && (!level || z !== undefined), points.length > 0)}
      ${calibrations.map(([name, c]) => {
        const label = name === "top" ? "Top" : "Bottom";
        return html`<div class="row">
          <span class="name">${label} (Z ${c.z} mm)</span>
          <ha-icon-button .label=${`Delete ${label}`} @click=${() => this._forget(name)}
            ><ha-icon icon="mdi:delete"></ha-icon
          ></ha-icon-button>
        </div>`;
      })}
      <ha-form
        class="margin"
        .hass=${this.hass}
        .data=${{ print_margin: typeof this.config.print_margin === "number" ? this.config.print_margin : PRINT_MARGIN }}
        .schema=${memo([{ name: "print_margin", selector: { number: { min: 0, max: 100, step: 1, mode: "box", unit_of_measurement: "mm" } } }])}
        .computeLabel=${() => "Margin above the print"}
        .computeHelper=${() => "Print and Nozzle display this amount of space above the top of the print."}
        @value-changed=${this._margin}
      ></ha-form>
      ${presets.map(
        (p, i) =>
          html`<div class="row">
            <ha-form
              .hass=${this.hass}
              .data=${{ name: this._drafts.get(i) ?? p.name }}
              .schema=${NAME_SCHEMA}
              .computeLabel=${() => "Name"}
              .computeError=${() => "Another preset has this name"}
              .error=${this._drafts.has(i) && this._drafts.get(i)!.trim() ? { name: "taken" } : undefined}
              @value-changed=${(ev: CustomEvent) => this._rename(i, ev.detail.value.name ?? "")}
            ></ha-form>
            <ha-icon-button .label=${`Delete ${p.name}`} @click=${() => this._delete(i)}
              ><ha-icon icon="mdi:delete"></ha-icon
            ></ha-icon-button>
          </div>`,
      )}`;
  }

  /** The area a preset shows, as the feature shapes its box (see cropShape). */
  private _shownOf(crop: Crop): Crop {
    const image = this._image;
    const natural =
      image?.offsetWidth && image.offsetHeight
        ? { width: image.offsetWidth, height: image.offsetHeight }
        : undefined;
    return cropShape(crop, natural, this.config.keep_aspect_ratio !== false).shown;
  }

  private _actions(marked: boolean, tapped: boolean): TemplateResult {
    if (this._mode === "idle") {
      return html`<div class="actions">
        <ha-button @click=${() => this._start("top")}>Calibrate top</ha-button>
        <ha-button @click=${() => this._start("bottom")}>Calibrate bottom</ha-button>
        <ha-button @click=${() => this._start("preset")}>Add preset</ha-button>
      </div>`;
    }
    if (this._mode === "name") {
      const name = this._name.trim();
      const taken = !this._free(name);
      return html`<div class="actions naming">
        <ha-form
          .hass=${this.hass}
          .data=${{ name: this._name }}
          .schema=${NAME_SCHEMA}
          .computeLabel=${() => "Preset name"}
          .computeError=${() => "Another preset has this name"}
          .error=${taken && name ? { name: "taken" } : undefined}
          @value-changed=${(ev: CustomEvent) => (this._name = ev.detail.value.name ?? "")}
          @keydown=${(ev: KeyboardEvent) => ev.key === "Enter" && this._addPreset()}
        ></ha-form>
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
        window
          .loadCardHelpers?.()
          .then((helpers) =>
            helpers.createCardElement({ type: "picture-entity", entity: camera, camera_image: camera }),
          )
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
    if (this._mode !== "top" && this._mode !== "bottom" && this._mode !== "preset") return;
    if (this._points.length >= MAX_POINTS) return;
    const box = (this._image ?? (ev.currentTarget as HTMLElement)).getBoundingClientRect();
    if (!box.width || !box.height) return;
    const point = [(ev.clientX - box.left) / box.width, (ev.clientY - box.top) / box.height].map((n) =>
      Math.min(1, Math.max(0, n)),
    ) as Point;
    this._points = [...this._points, point];
  };

  private _undo = () => {
    this._points = this._points.slice(0, -1);
  };

  /** The printer's Z height now (mm), or undefined when it is not known. */
  private _z(): number | undefined {
    const z = Number.parseFloat(this.hass?.states[this.zEntity ?? ""]?.state ?? "");
    return Number.isFinite(z) ? z : undefined;
  }

  /** Done: the crop area through the outermost taps; Top or Bottom is saved with the Z height now, and a preset asks for its name. */
  private _done = async () => {
    const box = boxOf(this._points);
    if (!box) return;
    if (this._mode === "top" || this._mode === "bottom") {
      const z = this._z();
      if (z === undefined) return;
      this._save({ ...this._crops, [this._mode]: { ...box, z } });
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
    return (
      !RESERVED.includes(key) &&
      !this._crops.presets.some((p, i) => i !== except && p.name.toLowerCase() === key)
    );
  }

  private _addPreset = () => {
    const name = this._name.trim();
    if (!this._marked || !name || !this._free(name)) return;
    const crops = this._crops;
    this._save({ ...crops, presets: [...crops.presets, { name, ...this._marked }] });
    this._start("idle");
  };

  /** The margin above the print, for the feature's print_margin (left out when it is the default or cleared). */
  private _margin = (ev: CustomEvent) => {
    ev.stopPropagation();
    const margin = ev.detail.value.print_margin;
    const kept = typeof margin === "number" && margin >= 0 && margin !== PRINT_MARGIN ? margin : undefined;
    this.config = { ...this.config, print_margin: kept };
    fire(this, "margin-changed", { margin: kept });
  };

  private _forget(level: "top" | "bottom"): void {
    this._save({ ...this._crops, [level]: undefined });
  }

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
