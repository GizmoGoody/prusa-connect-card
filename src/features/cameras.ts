// Prusa cameras: a camera, with keys to switch between the cameras chosen
// (the printer's own, or any other camera entities). The picture is Home
// Assistant's own hui-image, the element its picture cards show a camera
// with: snapshots it refreshes itself (Auto), or the camera's live stream
// (Live), filling its box as the xTool card's does (cover). Crop, as the
// xTool card's: a selector of the crop presets (Uncropped, Bed, Print and
// Nozzle once the camera is calibrated, and the presets made in the
// feature's editor; see crops.ts) and Custom, showing the one in use.
// Custom: two opposite corners of the crop area tapped on the picture; it
// stays until something else is chosen. Both are kept in this browser, also through page reloads (the camera
// is not changed). A crop only zooms the picture in its box: the box and
// the picture keep their shape, so a crop can neither collapse nor stretch them.
import { css, html, nothing, unsafeCSS, type TemplateResult } from "lit";
import { ENABLED, TIME_FORMATS } from "../const";
import {
  entityName,
  findDeep,
  fire,
  menuField,
  moreInfo,
  showField,
  showOption,
  type Config,
  type HomeAssistant,
  type OptionGroup,
} from "@gizmogoody/card-package";
import { deviceOf, type Camera, type Device } from "../printer/device";
import { zMovesOf } from "../printer/families";
import { cardOf, displayOf, PrusaFeature, type FeatureForm } from "./base";
import {
  boxOf,
  cropShape,
  presetsOf,
  PRINT_MARGIN,
  UNCROPPED,
  type Crop,
  type Motion,
  type Point,
  type Preset,
} from "./crops";
import type { Item } from "./keys";

const CAMERA_VIEWS: [string, string][] = [
  ["auto", "Auto"],
  ["live", "Live"],
];
// Each camera's custom crop (shares of the whole picture), the cameras with
// Custom chosen, and each camera's crop preset chosen
const CROPS = new Map<string, Crop>();
const CROPPING = new Set<string>();
// The cameras whose custom crop is being marked (on the whole picture)
const MARKING = new Set<string>();
const CHOSEN = new Map<string, string>();
// Each camera's crop is kept in this browser, through page reloads, as the card keeps its view
const STORAGE = "prusa-connect-card:crop:";
const LOADED = new Set<string>();
const isCrop = (c: unknown): c is Crop =>
  !!c &&
  typeof c === "object" &&
  ["x", "y", "w", "h"].every((k) => typeof (c as Record<string, unknown>)[k] === "number");

/** A camera's crop as this browser last kept it (once a page): the custom crop, whether Custom is chosen, and the preset chosen. */
function loadCrop(camera: string): void {
  if (LOADED.has(camera)) return;
  LOADED.add(camera);
  try {
    const kept = JSON.parse(window.localStorage.getItem(STORAGE + camera) ?? "{}");
    if (isCrop(kept.crop)) CROPS.set(camera, kept.crop);
    if (kept.custom === true && CROPS.has(camera)) CROPPING.add(camera);
    if (typeof kept.chosen === "string") CHOSEN.set(camera, kept.chosen);
  } catch {
    // Nothing kept, or storage that cannot be read: the camera starts uncropped
  }
}

/** Keep a camera's crop in this browser (Custom counts only once a custom crop is marked). */
function storeCrop(camera: string): void {
  try {
    window.localStorage.setItem(
      STORAGE + camera,
      JSON.stringify({
        crop: CROPS.get(camera),
        custom: CROPPING.has(camera) && CROPS.has(camera),
        chosen: CHOSEN.get(camera),
      }),
    );
  } catch {
    // Storage that cannot be written: the crop lasts until the page is reloaded
  }
}
// The Crop choice that marks a crop of its own
const CUSTOM = "custom";
// A tap moves the pointer less than this between press and release (px)
const TAP_SLOP = 10;
type Image = HTMLElement & {
  hass?: HomeAssistant;
  entity?: string;
  cameraImage?: string;
  cameraView?: string;
  fitMode?: string;
  updateComplete?: Promise<unknown>;
};
type Stamp = HTMLElement & { hass?: HomeAssistant; ts?: Date; format?: string };
interface Place {
  left: number;
  top: number;
}

export class PrusaCameras extends PrusaFeature {
  /** A picture is several rows tall: never beside the title. */
  static override besideTitle(): boolean {
    return false;
  }

  static override label = "Cameras";
  static override pickerName = "Prusa cameras";
  static override controls = ["camera_buttons", "camera_toggle", "crop"];
  static override defaults = ["camera_buttons", "crop"];
  // As the xTool card's camera controls: keys with keys, and a selector on its own, in cells of two columns
  static override sections = true;

  // Any printer can show a camera: its own, or any other camera entity
  static override supports(): boolean {
    return true;
  }

  static override offered() {
    return [
      { value: "camera_buttons", label: "Camera buttons" },
      { value: "camera_toggle", label: "Camera toggle" },
      { value: "crop", label: "Crop" },
    ];
  }

  static override settings(device?: Device): OptionGroup {
    // The editor's defaults (see editor): the printer's cameras, and the controls offered
    return {
      cameras: device ? { default: device.cameras.map((camera) => camera.entityId) } : {},
      camera_view: { choices: CAMERA_VIEWS, default: "auto" },
      tap_action: {},
      controls: {
        choices: this.offered().map(({ value, label }) => [value, label] as const),
        list: true,
        default: this.defaults,
      },
      show: showOption("icons"),
      keep_aspect_ratio: { type: "boolean", default: true },
      show_last_updated: { type: "boolean", default: true },
      full_width: { type: "boolean", default: true },
      crops: {},
      print_margin: { type: "number", default: PRINT_MARGIN },
      views: {},
    };
  }

  static override editor(hass: HomeAssistant, entityId?: string, config: Config = {}): FeatureForm {
    const device = deviceOf(hass, entityId);
    const offered = this.offered();
    const own = device.cameras.map((camera) => camera.entityId);
    return {
      pending: [],
      schema: [
        {
          name: "cameras",
          label: "Cameras",
          helper:
            "The printer's cameras from Prusa Connect, or any other camera entities, such as a camera with a better view of the printer. The first camera in the list shows when the card loads; the camera buttons switch between the cameras.",
          selector: { entity: { domain: "camera", multiple: true, reorder: true } },
        },
        menuField({
          name: "camera_view",
          label: "Camera view",
          choices: CAMERA_VIEWS,
          chosen: config.camera_view === "live" ? "live" : "auto",
          lead: "How the picture follows the camera.",
          help: {
            auto: "Auto: a still picture that Home Assistant refreshes about every 10 seconds.",
            live: "Live: the camera's video stream, or, for a camera without a video stream, the camera's pictures as often as Home Assistant can fetch them.",
          },
        }),
        {
          name: "tap_action",
          label: "Tap behavior",
          helper:
            "What a tap on the picture does: by default, open the camera's more info dialog. To watch a camera that Home Assistant only has still pictures of, such as a Prusa Connect camera, choose Open URL with the Cameras page of the printer in Prusa Connect.",
          selector: { ui_action: { default_action: "more-info" } },
        },
        {
          name: "controls",
          label: "Controls",
          helper:
            "Camera buttons: a button for each camera. Camera toggle: one button that switches to the next camera. Both appear only with two or more cameras. Crop: choose a crop preset (set up under Crop presets, below), or Custom, then tap two opposite corners of the crop area on the picture. The chosen crop, and the custom crop, are kept in this browser, also through page reloads.",
          selector: { select: { multiple: true, reorder: true, mode: "dropdown", options: offered } },
        },
        showField(displayOf(config)),
        {
          name: "keep_aspect_ratio",
          label: "Keep camera aspect ratio",
          helper:
            "On: the picture keeps the camera's shape whatever the crop, showing a little more around the crop area. Off: the picture takes the crop's shape (from square to 21:9), so the card's height changes with the crop, and with Bed, Print and Nozzle as the print grows.",
          selector: { boolean: {} },
        },
        {
          name: "show_last_updated",
          label: "Show the last updated time",
          helper:
            "Shown in the Auto view, along the bottom of the picture, in the card's Time format (under Content).",
          selector: { boolean: {} },
        },
        {
          name: "full_width",
          label: "Full width",
          helper:
            "Features sit below the title in two columns. On: the picture stretches across both columns. Off: the picture takes one column, and the next features sit beside the picture.",
          selector: { boolean: {} },
        },
      ],
      data: (c: Config) => ({
        cameras: Array.isArray(c.cameras) && c.cameras.length ? c.cameras : own,
        camera_view: c.camera_view === "live" ? "live" : "auto",
        tap_action: c.tap_action,
        // Only the controls offered now (custom_crop is part of Crop now)
        controls: (Array.isArray(c.controls) ? c.controls : this.defaults).filter((id: string) =>
          offered.some((o) => o.value === id),
        ),
        show: displayOf(c),
        keep_aspect_ratio: c.keep_aspect_ratio !== false,
        show_last_updated: c.show_last_updated !== false,
        full_width: c.full_width !== false,
      }),
      // Crop presets: each camera's Top and Bottom, the margin above the print, and its presets, on its picture
      extra: ({ config, change }) =>
        html`<prusa-crop-setup
          .hass=${hass}
          .zMoves=${zMovesOf(device.profile.model)}
          .zEntity=${device.roles.axis_z}
          .cameras=${Array.isArray(config.cameras) && config.cameras.length ? config.cameras : own}
          .config=${config}
          @crops-changed=${(ev: CustomEvent) => change({ crops: ev.detail.crops })}
          @margin-changed=${(ev: CustomEvent) => change({ print_margin: ev.detail.margin })}
        ></prusa-crop-setup>`,
    };
  }

  static override styles = [
    PrusaFeature.styles,
    css`
      .shot {
        position: relative;
        display: block;
        width: 100%;
        padding: 0;
        border: 0;
        cursor: pointer;
        border-radius: var(--feature-border-radius, 12px);
        overflow: hidden;
        background: #111;
        touch-action: manipulation;
        user-select: none;
        -webkit-user-select: none;
      }
      .shot:has(~ .rows .row) {
        margin-bottom: var(--ha-card-feature-gap, 12px);
      }
      .shot.cropping {
        cursor: crosshair;
      }
      .view {
        position: relative;
        overflow: hidden;
      }
      .view hui-image {
        display: block;
        transform-origin: 0 0;
      }
      .area {
        position: absolute;
        pointer-events: none;
        box-sizing: border-box;
        border: 2px solid ${unsafeCSS(ENABLED)};
        box-shadow:
          0 0 0 1px rgba(0, 0, 0, 0.6),
          0 0 0 100vmax rgba(0, 0, 0, 0.35);
      }
      .area[hidden] {
        display: none;
      }
      .mark {
        position: absolute;
        width: 10px;
        height: 10px;
        margin: -5px 0 0 -5px;
        border-radius: 50%;
        pointer-events: none;
        background: ${unsafeCSS(ENABLED)};
        box-shadow:
          0 0 0 2px #fff,
          0 0 0 3px rgba(0, 0, 0, 0.6);
      }
      .hint,
      .time {
        position: absolute;
        left: 0;
        right: 0;
        text-align: start;
        pointer-events: none;
        font-size: var(--ha-font-size-s, 12px);
        color: #fff;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
      }
      .hint {
        top: 0;
        padding: 6px 12px 16px;
        background: linear-gradient(to bottom, rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0));
      }
      .time {
        bottom: 0;
        padding: 16px 12px 6px;
        background: linear-gradient(to top, rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0));
      }
      .hint:empty,
      .time:empty {
        display: none;
      }
    `,
  ];

  private _camera?: string;
  private _picked?: string;
  private _image?: Image;
  private _stamp?: Stamp;
  private _pictureAt?: Date;
  // The points tapped for a custom crop so far: in the picture (shares) and in its box (px)
  private _marks: { point: Point; at: Place }[] = [];
  // The picture's size, the last one known (for taps while the next picture loads)
  private _natural?: { width: number; height: number };
  private _area?: Place & { width: number; height: number };
  private _down?: { x: number; y: number };
  private _tapped = false;
  private _loading = false;
  private _watchedRoot?: ShadowRoot;

  private get _cameraView(): string {
    return this._config?.camera_view === "live" ? "live" : "auto";
  }

  /** The cameras shown, in order: those chosen (cameras), or else the printer's own. */
  private _cameras(): Camera[] {
    const chosen: unknown[] = Array.isArray(this._config?.cameras) ? this._config!.cameras : [];
    const ids = chosen.filter((id): id is string => typeof id === "string" && id.startsWith("camera."));
    return ids.length ? ids.map((entityId) => ({ entityId, id: entityId })) : this._device.cameras;
  }

  protected override _watched(): string[] {
    // The Z height, which Bed, Print and Nozzle follow
    const z = this._device.roles.axis_z;
    return this._config ? [...this._cameras().map((camera) => camera.entityId), ...(z ? [z] : [])] : [];
  }

  /** What Bed, Print and Nozzle follow: what moves in Z on this printer, its Z height now, and the margin above the print. */
  private _motion(): Motion {
    const z = Number.parseFloat(this._hass?.states[this._device.roles.axis_z ?? ""]?.state ?? "");
    const margin = this._config?.print_margin;
    return {
      zMoves: zMovesOf(this._device.profile.model),
      z: Number.isFinite(z) ? z : undefined,
      margin: typeof margin === "number" && margin >= 0 ? margin : PRINT_MARGIN,
    };
  }

  /**
   * Home Assistant's image stops fetching photos when the connection to
   * Home Assistant drops, and does not start again after it returns while it
   * stays on screen; a camera that was unavailable can leave it on a broken
   * picture. Either way, the image is made anew.
   */
  override set hass(hass: HomeAssistant) {
    const before = this._hass;
    if (before && this._image) {
      const camera = this._image.cameraImage ?? "";
      const back = before.connected === false && hass.connected !== false;
      const returned =
        before.states[camera]?.state === "unavailable" &&
        hass.states[camera] &&
        hass.states[camera].state !== "unavailable";
      if (back || returned) this._image = undefined;
    }
    super.hass = hass;
  }

  override get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  /** Whether the picture is waiting for the crop's corners: Custom is chosen, with no crop marked yet. */
  private get _choosing(): boolean {
    return !!this._camera && MARKING.has(this._camera);
  }

  /** The shown camera's crop presets. */
  private _presets(): Preset[] {
    return this._camera ? presetsOf(this._config, this._camera, this._motion()) : [];
  }

  /** The crop preset chosen for the shown camera (Uncropped unless one was chosen, or once it is gone). */
  private _preset(): Preset | undefined {
    const presets = this._presets();
    return presets.find((p) => p.id === CHOSEN.get(this._camera ?? "")) ?? presets[0];
  }

  /** The crop shown now: the custom crop while it is on and chosen, else the preset's. */
  private _shownCrop(): Crop {
    if (this._choosing) return UNCROPPED;
    return (
      (this._camera && CROPPING.has(this._camera) && CROPS.get(this._camera)) ||
      this._preset()?.crop ||
      UNCROPPED
    );
  }

  protected override _lines(): Item[][] {
    const moment = this._moment();
    const cameras = this._cameras();
    const current = this._camera;
    const nameOf = (c: Camera) => entityName(moment.hass, c.entityId) ?? c.id;
    const shortOf = (c: Camera) => nameOf(c).replace(/^Camera\s+/i, "");
    const keys: Record<string, () => Item[]> = {
      camera_buttons: () =>
        cameras.length < 2
          ? []
          : cameras.map((c) => ({
              key: c.entityId,
              entity: c.entityId,
              label: nameOf(c),
              text: shortOf(c),
              pressed: c.entityId === current,
              disabled: !this._usable(c.entityId),
              action: () => this._pick(c.entityId),
            })),
      camera_toggle: () => {
        if (cameras.length < 2) return [];
        const at = cameras.findIndex((c) => c.entityId === current);
        const next = [...cameras.slice(at + 1), ...cameras.slice(0, at)].find((c) =>
          this._usable(c.entityId),
        );
        const shown = cameras[Math.max(0, at)];
        return [
          {
            key: "camera_toggle",
            entity: shown.entityId,
            text: shortOf(shown),
            label: next ? `${nameOf(shown)}. Tap for ${nameOf(next)}` : nameOf(shown),
            pressed: false,
            disabled: !next,
            action: () => next && this._pick(next.entityId),
          },
        ];
      },
      // A selector of the crop presets and Custom, showing the one in use; Custom (chosen again for a new
      // one) marks a crop area of its own on the picture
      crop: () => {
        if (!current) return [];
        const presets = this._presets();
        const custom = CROPPING.has(current);
        const shown = custom ? { id: CUSTOM, name: "Custom" } : (this._preset() ?? presets[0]);
        return [
          {
            key: "crop",
            icon: "mdi:crop",
            text: shown.name,
            disabled: !this._usable(current),
            label: "Crop",
            select: {
              value: shown.id,
              choose: (id: string) => (id === CUSTOM ? this._markCustom() : this._choosePreset(id)),
              options: [
                ...presets.map((p) => ({ value: p.id, label: p.name })),
                { value: CUSTOM, label: "Custom" },
              ],
            },
          },
        ];
      },
    };
    const cells: Item[][] = [];
    for (const item of this._chosen().flatMap((id) => keys[id]?.() ?? [])) {
      const last = cells.at(-1);
      if (last && !item.select && !last[0].select) last.push(item);
      else cells.push([item]);
    }
    return cells;
  }

  protected override render(): TemplateResult {
    const cameras = this._cameras();
    const ids = cameras.map((c) => c.entityId);
    const current = this._picked && ids.includes(this._picked) ? this._picked : ids[0];
    if (current) loadCrop(current);
    if (current !== this._camera) {
      this._camera = current;
      this._pictureAt = undefined;
      this._marks = [];
      this._area = undefined;
    }
    const rows = super.render();
    this._showNothing(cameras.length === 0);
    const image = this._showCamera();
    const choosing = this._choosing;
    const marks = this._marks;
    const hint = !choosing
      ? ""
      : marks.length
        ? "Tap the opposite corner"
        : "Tap two opposite corners of the crop area";
    const area = this._area;
    const label = this._camera
      ? `${entityName(this._hass, this._camera) ?? "Camera"}: ${CROPPING.has(this._camera) ? "crop" : "open"}`
      : "";
    return html`<button
        type="button"
        class="shot ${choosing ? "cropping" : ""}"
        aria-label=${label}
        @pointerdown=${this._pointerDown}
        @pointerup=${this._pointerUp}
        @click=${this._click}
        @pointermove=${this._pointerMove}
      >
        <div class="view">${image ?? nothing}</div>
        <span
          class="area"
          ?hidden=${!area}
          style=${area ? `left:${area.left}px;top:${area.top}px;width:${area.width}px;height:${area.height}px` : ""}
        ></span
        >${choosing ? marks.map((m) => html`<span class="mark" style="left:${m.at.left}px;top:${m.at.top}px"></span>`) : nothing}<span
          class="hint"
          >${hint}</span
        ><span class="time">${this._time()}</span></button
      >${rows}`;
  }

  protected override updated(): void {
    super.updated();
    this._watchPictures();
    this._applyCrop();
  }

  private _pick(entityId: string): void {
    this._picked = entityId;
    this.requestUpdate();
  }

  // A tap is a pointer pressed and let go in about one place; the click that follows on touch is the same tap
  private _pointerDown = (ev: PointerEvent) => {
    this._down = ev.button === 0 ? { x: ev.clientX, y: ev.clientY } : undefined;
    this._tapped = false;
  };

  private _pointerUp = (ev: PointerEvent) => {
    const down = this._down;
    this._down = undefined;
    if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > TAP_SLOP) return;
    this._tapped = true;
    this._tap(ev);
  };

  private _click = (ev: MouseEvent) => {
    ev.stopPropagation();
    ev.preventDefault();
    if (this._tapped) this._tapped = false;
    else this._tap(ev);
  };

  // Once a point is tapped, the box around the points reaches to the pointer
  private _pointerMove = (ev: PointerEvent) => {
    if (this._choosing && this._marks.length)
      this._showArea([...this._marks.map((m) => m.at), this._placeOf(ev)]);
  };

  /**
   * A tap on the picture: while a crop is being chosen it marks a point;
   * otherwise it does the feature's Tap behavior, as Home Assistant's
   * picture cards do (its more info unless one is set).
   */
  private _tap(ev: MouseEvent): void {
    if (!this._camera) return;
    if (this._choosing) this._cropTap(ev);
    else if (this._config?.tap_action)
      fire(this, "hass-action", {
        config: { entity: this._camera, tap_action: this._config.tap_action },
        action: "tap",
      });
    else moreInfo(this, this._camera);
  }

  /** A crop preset chosen: shown in place of the custom crop, which is kept for when Custom is chosen again. */
  private _choosePreset(id: string): void {
    const camera = this._camera!;
    CHOSEN.set(camera, id);
    CROPPING.delete(camera);
    MARKING.delete(camera);
    storeCrop(camera);
    this._marks = [];
    this._area = undefined;
    this.requestUpdate();
  }

  /**
   * Custom chosen: the custom crop already marked shows again; with none
   * yet, or with Custom chosen again while it is in use, a new one is marked
   * on the whole picture: two opposite corners tapped.
   */
  private _markCustom(): void {
    const camera = this._camera!;
    if (!CROPPING.has(camera) && CROPS.has(camera)) CROPPING.add(camera);
    else {
      CROPPING.add(camera);
      MARKING.add(camera);
    }
    storeCrop(camera);
    this._marks = [];
    this._area = undefined;
    this.requestUpdate();
  }

  private get _shot(): HTMLElement | null {
    return this.renderRoot.querySelector(".shot");
  }

  /** A place in the picture box (px). */
  private _placeOf(ev: MouseEvent): Place {
    const shot = this._shot!;
    const box = shot.getBoundingClientRect();
    const scale = box.width / shot.offsetWidth || 1;
    return { left: (ev.clientX - box.left) / scale, top: (ev.clientY - box.top) / scale };
  }

  /** The box around places in the picture box. */
  private _showArea(places: Place[]): void {
    const lefts = places.map((p) => p.left),
      tops = places.map((p) => p.top);
    const left = Math.min(...lefts),
      top = Math.min(...tops);
    this._area = { left, top, width: Math.max(...lefts) - left, height: Math.max(...tops) - top };
    this.requestUpdate();
  }

  /**
   * A tapped point in the picture (shares of its width and height), or
   * undefined off it. Measured on Home Assistant's image itself, which is
   * always laid out: its picture is hidden while the next one loads, and a
   * tap then counts all the same. The picture fills the box (cover): only
   * the part shown counts, by the picture's last known size.
   */
  private _pointOf(ev: MouseEvent): { x: number; y: number } | undefined {
    const image = this._image;
    if (!image) return undefined;
    const img =
      image.shadowRoot &&
      (findDeep(image.shadowRoot, "img, video", 3) as (HTMLImageElement & HTMLVideoElement) | null);
    const width = img ? img.naturalWidth || img.videoWidth : 0,
      height = img ? img.naturalHeight || img.videoHeight : 0;
    if (width && height) this._natural = { width, height };
    const box = image.getBoundingClientRect();
    if (!box.width || !box.height) return undefined;
    const natural = this._natural ?? { width: box.width, height: box.height };
    const scale = Math.max(box.width / natural.width, box.height / natural.height);
    const shownW = natural.width * scale,
      shownH = natural.height * scale;
    const x = (ev.clientX - box.left - (box.width - shownW) / 2) / shownW;
    const y = (ev.clientY - box.top - (box.height - shownH) / 2) / shownH;
    return x < 0 || x > 1 || y < 0 || y > 1 ? undefined : { x, y };
  }

  // Each tap marks a point; the box around them shows as they are tapped
  private _cropTap(ev: MouseEvent): void {
    const point = this._pointOf(ev);
    if (!point) return;
    const marks = [...this._marks, { point: [point.x, point.y] as Point, at: this._placeOf(ev) }];
    const crop = marks.length === 2 ? boxOf(marks.map((m) => m.point)) : undefined;
    if (crop) {
      // The second corner: the crop shows
      CROPS.set(this._camera!, crop);
      MARKING.delete(this._camera!);
      storeCrop(this._camera!);
      this._marks = [];
      this._area = undefined;
      this.requestUpdate();
      return;
    }
    // A first corner, or a second too close to it to make a crop (then the first is kept)
    this._marks = marks.slice(0, 1);
    this._showArea(this._marks.map((m) => m.at));
  }

  /**
   * Show the crop: the picture is zoomed (the same in both directions) so
   * the whole crop shows, centered in the box as far as the picture
   * reaches. Only a transform: the picture's own layout never changes,
   * whatever Home Assistant's image does between pictures. The box keeps the
   * camera's aspect ratio, unless the feature's Keep camera aspect ratio is
   * off: then it takes the crop's (see cropShape).
   */
  private _applyCrop(): void {
    const image = this._image;
    if (!image) return;
    const view = image.parentElement as HTMLElement | null;
    const { shown, aspect } = cropShape(
      this._shownCrop(),
      this._naturalSize(),
      this._config?.keep_aspect_ratio !== false,
    );
    // Not keeping the camera's aspect ratio, the box takes the crop's
    if (view) view.style.aspectRatio = aspect ? String(aspect) : "";
    if (shown.w >= 1 && shown.h >= 1) {
      image.style.transform = "";
      return;
    }
    const scale = 1 / shown.w;
    image.style.transform = `translate(${-shown.x * scale * 100}%, ${-shown.y * scale * 100}%) scale(${scale})`;
  }

  /** The picture's own size: as it arrived, or else as Home Assistant's image lays it out (at its own aspect ratio). */
  private _naturalSize(): { width: number; height: number } | undefined {
    const image = this._image;
    const media =
      image?.shadowRoot &&
      (findDeep(image.shadowRoot, "img, video", 3) as (HTMLImageElement & HTMLVideoElement) | null);
    const width = media ? media.naturalWidth || media.videoWidth : 0,
      height = media ? media.naturalHeight || media.videoHeight : 0;
    if (width && height) this._natural = { width, height };
    if (this._natural) return this._natural;
    return image?.offsetWidth && image.offsetHeight
      ? { width: image.offsetWidth, height: image.offsetHeight }
      : undefined;
  }

  /** Home Assistant's image of the camera shown, made once for each camera, as its picture cards have it. */
  private _showCamera(): Image | undefined {
    const camera = this._camera;
    if (!this._hass || !camera) return undefined;
    if (!customElements.get("hui-image")) {
      // Loaded with Home Assistant's picture cards: ask the card helpers for one
      if (!this._loading) {
        this._loading = true;
        window
          .loadCardHelpers?.()
          .then((helpers) =>
            helpers.createCardElement({ type: "picture-entity", entity: camera, camera_image: camera }),
          )
          .then(() => customElements.whenDefined("hui-image"))
          .then(() => {
            this._loading = false;
            this.requestUpdate();
          });
      }
      return undefined;
    }
    if (this._image?.cameraImage !== camera) {
      this._image = document.createElement("hui-image") as Image;
      Object.assign(this._image, { entity: camera, cameraImage: camera, fitMode: "cover" });
      this._watchedRoot = undefined;
    }
    if (this._image.hass !== this._hass) this._image.hass = this._hass;
    if (this._image.cameraView !== this._cameraView) this._image.cameraView = this._cameraView;
    return this._image;
  }

  // The time shown is when the latest picture arrived in Home Assistant's image
  private _watchPictures(): void {
    const image = this._image;
    const root = image?.shadowRoot;
    if (!image || !root) {
      Promise.resolve(image?.updateComplete).then(
        () => image?.shadowRoot && image === this._image && this._watchPictures(),
      );
      return;
    }
    if (this._watchedRoot === root) return;
    this._watchedRoot = root;
    root.addEventListener(
      "load",
      () => {
        this._pictureAt = new Date();
        this.requestUpdate();
      },
      true,
    );
  }

  /** The last updated time along the bottom of the picture (Auto view), in the tile card's time format. */
  private _time(): TemplateResult | typeof nothing {
    const shown = this._config?.show_last_updated !== false && this._cameraView === "auto" && this._pictureAt;
    if (!shown) return nothing;
    const card = cardOf(this);
    const chosen = card?.config?.time_format;
    this._stamp ??= document.createElement("hui-timestamp-display") as Stamp;
    this._stamp.hass = this._hass;
    this._stamp.ts = this._pictureAt;
    this._stamp.format = TIME_FORMATS.includes(chosen) ? chosen : undefined;
    return html`Updated ${this._stamp}`;
  }
}
