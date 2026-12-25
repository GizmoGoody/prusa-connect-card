// Crops of a camera's view: Uncropped, Bed, Print and Nozzle (once the camera
// is calibrated in the cameras feature's editor) and the presets made
// there, kept in the feature's configuration under `crops`, one entry per
// camera. In the editor a crop area is marked by taps at its left, right,
// top and bottom edges, in any order, and its sides pass through the
// outermost taps; on the dashboard, Custom takes two opposite corners. A camera sees the bed at an
// angle, so the bed is not a rectangle in the view; and where the bed leaves
// the view, the view's edge is tapped.
//
// The calibration is two crop areas, Top and Bottom, each with the printer's
// Z height when it was marked. What they mark depends on what moves up and
// down as a print grows (see zMovesOf):
// - The bed (CoreXY: CORE One, XL): Top is the bed raised to the nozzle,
//   Bottom the bed lowered. The bed at any Z is between them.
// - The print head (the bed slingers and the HT90): Bottom is the bed,
//   marked across its travel; Top is where the nozzle tip reaches with the
//   head raised. The height of any Z is between them.
// Bed is the bed where it is now; Print takes in the print too, from the
// bed up to the nozzle, with a margin above (the feature's print_margin, in
// mm); Nozzle is only the top of the print, where the nozzle is, and the
// margin above it.
//
//   crops:
//     - camera: camera.core_one_front
//       top: { left: 20.1, top: 30.2, width: 60.3, height: 50.4, z: 0.2 }
//       bottom: { left: 25.7, top: 34.8, width: 52.5, height: 64.8, z: 225.2 }
//       presets:
//         - name: Front half
//           left: 44.9
//           top: 55
//           width: 17.7
//           height: 24.1
//
// In the configuration, every number of an area is a percentage of the
// view's width or height, from its top left (in the card, a share, 0 to 1),
// and z is in mm.
import type { Config } from "@gizmogoody/card-package";

export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Point = [number, number];
export interface Preset {
  id: string;
  name: string;
  crop: Crop;
}
// A calibration: a crop area and the Z height it was marked at (mm)
export type Level = Crop & { z: number };
export interface CameraCrops {
  top?: Level;
  bottom?: Level;
  presets: (Crop & { name: string })[];
}
// What the Bed, Print and Nozzle crops follow: what moves in Z, the Z height now (mm), and the margin above the print (mm)
export interface Motion {
  zMoves: "bed" | "head";
  z?: number;
  margin: number;
}

export const UNCROPPED: Crop = { x: 0, y: 0, w: 1, h: 1 };
// The taps that mark a crop area, at the least (two opposite corners)
export const MIN_POINTS = 2;
// One tap for each side of the crop area
export const MAX_POINTS = 4;
// A crop narrower than this share of the view is a slip, not a crop
export const MIN_CROP = 0.02;
// The margin above the print, unless the feature sets one (mm)
export const PRINT_MARGIN = 10;
// Top and Bottom this far apart in Z, at the least, to tell the height of any Z (mm)
const MIN_TRAVEL = 1;
// Around the bed, so its edges show (a share of the view)
const BED_MARGIN = 0.02;

const percent = (n: unknown): n is number => typeof n === "number" && n >= 0 && n <= 100;
const share = (n: number) => n / 100;
const toPercent = (n: number) => Math.round(n * 1000) / 10;

/** The configuration's entry for a camera, if any. */
const entryOf = (crops: unknown, camera: string): Config | undefined =>
  Array.isArray(crops) ? crops.find((e: Config) => e?.camera === camera) : undefined;

/** A crop area given in the configuration (percentages), or undefined when it is not one. */
function areaOf(given: Config | undefined): Crop | undefined {
  if (
    !given ||
    ![given.left, given.top, given.width, given.height].every(percent) ||
    !given.width ||
    !given.height
  )
    return undefined;
  const x = share(given.left),
    y = share(given.top);
  return { x, y, w: Math.min(share(given.width), 1 - x), h: Math.min(share(given.height), 1 - y) };
}

/** A calibration given in the configuration, or undefined when it is not one. */
function levelOf(given: Config | undefined): Level | undefined {
  const area = areaOf(given);
  return area && typeof given?.z === "number" && Number.isFinite(given.z)
    ? { ...area, z: given.z }
    : undefined;
}

/** A crop area as the configuration has it (percentages). */
const areaConfig = ({ x, y, w, h }: Crop): Config => ({
  left: toPercent(x),
  top: toPercent(y),
  width: toPercent(w),
  height: toPercent(h),
});

/** One camera's calibration and presets, as given in the feature's configuration (anything malformed left out). */
export function cameraCrops(config: Config | undefined, camera: string): CameraCrops {
  const given = entryOf(config?.crops, camera);
  const presets = (Array.isArray(given?.presets) ? given.presets : []).flatMap((p: Config) => {
    const area = typeof p?.name === "string" && p.name.trim() ? areaOf(p) : undefined;
    return area ? [{ name: p.name.trim(), ...area }] : [];
  });
  return { top: levelOf(given?.top), bottom: levelOf(given?.bottom), presets };
}

/** The feature's crops with one camera's calibration and presets in place of its own (an empty entry left out). */
export function withCameraCrops(
  config: Config | undefined,
  camera: string,
  { top, bottom, presets }: CameraCrops,
): Config[] {
  const others = (Array.isArray(config?.crops) ? config!.crops : []).filter(
    (e: Config) => e?.camera && e.camera !== camera,
  );
  const entry: Config = { camera };
  if (top) entry.top = { ...areaConfig(top), z: Math.round(top.z * 100) / 100 };
  if (bottom) entry.bottom = { ...areaConfig(bottom), z: Math.round(bottom.z * 100) / 100 };
  if (presets.length) entry.presets = presets.map(({ name, ...area }) => ({ name, ...areaConfig(area) }));
  return entry.top || entry.bottom || entry.presets ? [...others, entry] : others;
}

/** The crop area whose sides pass through the outermost taps, or undefined when it is too small to be one. */
export function boxOf(points: Point[]): Crop | undefined {
  if (points.length < MIN_POINTS) return undefined;
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  return w >= MIN_CROP && h >= MIN_CROP ? { x, y, w, h } : undefined;
}

// A box shaped to a crop is no taller than square and no wider than 21:9 (or the camera's own shape beyond them)
const SQUARE = 1;
const WIDEST = 21 / 9;

/**
 * The part of the view that shows for a crop in a box of a shape (its width
 * over its height, as shares of the view's: 1 is the camera's own shape).
 * The view zooms the same in both directions, so the whole crop shows,
 * widened or heightened to the box's shape, centered on the crop as far as
 * the view reaches.
 */
export function shownArea(crop: Crop, shape = 1): Crop {
  let w = crop.w / crop.h > shape ? crop.w : crop.h * shape;
  let h = w / shape;
  // Never more than the whole view (a crop then loses a little at its sides)
  const over = Math.max(w, h);
  if (over > 1) [w, h] = [w / over, h / over];
  if (w >= 0.999 && h >= 0.999) return UNCROPPED;
  const start = (from: number, length: number, size: number) =>
    Math.min(1 - size, Math.max(0, from + length / 2 - size / 2));
  return { x: start(crop.x, crop.w, w), y: start(crop.y, crop.h, h), w, h };
}

/**
 * How a crop shows: the area shown, and the box's aspect ratio (width over
 * height). Keeping the camera's aspect ratio, the box has the camera's;
 * otherwise the crop's own, within square and 21:9.
 */
export function cropShape(
  crop: Crop,
  natural: { width: number; height: number } | undefined,
  keep: boolean,
): { shown: Crop; aspect?: number } {
  if (keep || !natural?.width || !natural.height) return { shown: shownArea(crop) };
  const camera = natural.width / natural.height;
  const aspect = Math.min(
    Math.max(WIDEST, camera),
    Math.max(Math.min(SQUARE, camera), (crop.w * natural.width) / (crop.h * natural.height)),
  );
  const shown = shownArea(crop, aspect / camera);
  return { shown, aspect: shown.w >= 1 ? undefined : aspect };
}

/** Whether Top and Bottom are far enough apart in Z to tell the height of any Z. */
export const calibrated = ({ top, bottom }: CameraCrops): boolean =>
  !!top && !!bottom && Math.abs(bottom.z - top.z) >= MIN_TRAVEL;

/** The crop area at a Z height, its sides in proportion between two calibrations' (beyond them, on the same line). */
function areaAt(one: Level, other: Level, z: number): Crop {
  const t = (z - one.z) / (other.z - one.z);
  const at = (a: number, b: number) => a + (b - a) * t;
  const x = at(one.x, other.x),
    y = at(one.y, other.y);
  return { x, y, w: at(one.x + one.w, other.x + other.w) - x, h: at(one.y + one.h, other.y + other.h) - y };
}

/** The box around crop areas, with a margin, within the view. */
function around(areas: Crop[], margin: number): Crop {
  const left = Math.max(0, Math.min(...areas.map((a) => a.x)) - margin),
    top = Math.max(0, Math.min(...areas.map((a) => a.y)) - margin);
  const right = Math.min(1, Math.max(...areas.map((a) => a.x + a.w)) + margin),
    bottom = Math.min(1, Math.max(...areas.map((a) => a.y + a.h)) + margin);
  return { x: left, y: top, w: Math.max(MIN_CROP, right - left), h: Math.max(MIN_CROP, bottom - top) };
}

/** Bed: the bed where it is now (a bed that moves in Z, at the Z height now), or undefined until it can be told. */
export function bedCrop(crops: CameraCrops, { zMoves, z }: Motion): Crop | undefined {
  if (zMoves === "head") return crops.bottom && around([crops.bottom], BED_MARGIN);
  return calibrated(crops) && z !== undefined
    ? around([areaAt(crops.top!, crops.bottom!, z)], BED_MARGIN)
    : undefined;
}

/**
 * Where the nozzle is, and the margin above it, in Z: where the bed moves,
 * the nozzle is where the bed is at Z 0 (the bed raised to it), and up is
 * toward Z 0; where the head moves, the nozzle is at the Z height now.
 */
function nozzleOf(
  { top, bottom }: Required<CameraCrops>,
  { zMoves, z, margin }: Motion & { z: number },
): [Crop, Crop] {
  const at = zMoves === "bed" ? 0 : z,
    up = zMoves === "bed" ? -1 : 1;
  return [areaAt(top, bottom, at), areaAt(top, bottom, at + up * margin)];
}

/** Print: the bed where it is now and the print on it, up to the nozzle and the margin above it, or undefined until it can be told. */
export function printCrop(crops: CameraCrops, motion: Motion): Crop | undefined {
  const { z } = motion;
  if (!calibrated(crops) || z === undefined) return undefined;
  const levels = crops as Required<CameraCrops>;
  const bed = motion.zMoves === "bed" ? areaAt(levels.top, levels.bottom, z) : levels.bottom;
  return around([bed, nozzleOf(levels, { ...motion, z })[1]], BED_MARGIN);
}

/** Nozzle: only the top of the print, where the nozzle is, and the margin above it, or undefined until it can be told. */
export function nozzleCrop(crops: CameraCrops, motion: Motion): Crop | undefined {
  const { z } = motion;
  if (!calibrated(crops) || z === undefined) return undefined;
  return around(nozzleOf(crops as Required<CameraCrops>, { ...motion, z }), BED_MARGIN);
}

/** The presets of a camera, in order: Uncropped, Bed, Print and Nozzle (once calibrated), then those made in the editor. */
export function presetsOf(config: Config | undefined, camera: string, motion: Motion): Preset[] {
  const crops = cameraCrops(config, camera);
  const bed = bedCrop(crops, motion),
    print = printCrop(crops, motion),
    nozzle = nozzleCrop(crops, motion);
  return [
    { id: "uncropped", name: "Uncropped", crop: UNCROPPED },
    ...(bed ? [{ id: "bed", name: "Bed", crop: bed }] : []),
    ...(print ? [{ id: "print", name: "Print", crop: print }] : []),
    ...(nozzle ? [{ id: "nozzle", name: "Nozzle", crop: nozzle }] : []),
    ...crops.presets.map(({ name, ...crop }) => ({ id: `preset:${name}`, name, crop })),
  ];
}
