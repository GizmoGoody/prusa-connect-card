// Crops of a camera's view: Uncropped, the bed (once the camera is
// calibrated in the cameras feature's editor) and the presets made there,
// kept in the feature's configuration under `crops`, one entry per camera.
// Every crop area is marked the same way, on the dashboard as in the
// editor: taps at its far left, far right, top and bottom, in any order, and
// its sides pass through the outermost taps. A camera sees the bed at an
// angle, so the bed is not a rectangle in the view; and where the bed leaves
// the view, the view's edge is tapped.
//
//   crops:
//     - camera: camera.core_one_front
//       bed:
//         left: 25.7
//         top: 34.8
//         width: 52.5
//         height: 64.8
//       presets:
//         - name: Front half
//           left: 44.9
//           top: 55
//           width: 17.7
//           height: 24.1
//
// In the configuration, every number is a percentage of the view's width or
// height, from its top left; in the card, a share (0 to 1).
import type { Config } from "../ha";

export interface Crop { x: number; y: number; w: number; h: number }
export type Point = [number, number];
export interface Preset { id: string; name: string; crop: Crop }
export interface CameraCrops { bed?: Crop; presets: (Crop & { name: string })[] }

export const UNCROPPED: Crop = { x: 0, y: 0, w: 1, h: 1 };
// The taps that mark a crop area, at the least (two opposite corners)
export const MIN_POINTS = 2;
// A crop narrower than this share of the view is a slip, not a crop
export const MIN_CROP = 0.02;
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
  if (!given || ![given.left, given.top, given.width, given.height].every(percent) || !given.width || !given.height) return undefined;
  const x = share(given.left), y = share(given.top);
  return { x, y, w: Math.min(share(given.width), 1 - x), h: Math.min(share(given.height), 1 - y) };
}

/** A crop area as the configuration has it (percentages). */
const areaConfig = ({ x, y, w, h }: Crop): Config => ({ left: toPercent(x), top: toPercent(y), width: toPercent(w), height: toPercent(h) });

/** One camera's bed and presets, as given in the feature's configuration (anything malformed left out). */
export function cameraCrops(config: Config | undefined, camera: string): CameraCrops {
  const given = entryOf(config?.crops, camera);
  const presets = (Array.isArray(given?.presets) ? given.presets : []).flatMap((p: Config) => {
    const area = typeof p?.name === "string" && p.name.trim() ? areaOf(p) : undefined;
    return area ? [{ name: p.name.trim(), ...area }] : [];
  });
  return { bed: areaOf(given?.bed), presets };
}

/** The feature's crops with one camera's bed and presets in place of its own (an empty entry left out). */
export function withCameraCrops(config: Config | undefined, camera: string, { bed, presets }: CameraCrops): Config[] {
  const others = (Array.isArray(config?.crops) ? config!.crops : []).filter((e: Config) => e?.camera && e.camera !== camera);
  const entry: Config = { camera };
  if (bed) entry.bed = areaConfig(bed);
  if (presets.length) entry.presets = presets.map(({ name, ...area }) => ({ name, ...areaConfig(area) }));
  return entry.bed || entry.presets ? [...others, entry] : others;
}

/** The crop area whose sides pass through the outermost taps, or undefined when it is too small to be one. */
export function boxOf(points: Point[]): Crop | undefined {
  if (points.length < MIN_POINTS) return undefined;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  return w >= MIN_CROP && h >= MIN_CROP ? { x, y, w, h } : undefined;
}

/** The bed's crop area, with a margin within the view, so its edges show. */
export function bedCrop({ x, y, w, h }: Crop): Crop {
  const left = Math.max(0, x - BED_MARGIN), top = Math.max(0, y - BED_MARGIN);
  return { x: left, y: top, w: Math.min(1, x + w + BED_MARGIN) - left, h: Math.min(1, y + h + BED_MARGIN) - top };
}

/** The presets of a camera, in order: Uncropped, Bed (once calibrated), then those made in the editor. */
export function presetsOf(config: Config | undefined, camera: string): Preset[] {
  const { bed, presets } = cameraCrops(config, camera);
  return [
    { id: "uncropped", name: "Uncropped", crop: UNCROPPED },
    ...(bed ? [{ id: "bed", name: "Bed", crop: bedCrop(bed) }] : []),
    ...presets.map(({ name, ...crop }) => ({ id: `preset:${name}`, name, crop })),
  ];
}
