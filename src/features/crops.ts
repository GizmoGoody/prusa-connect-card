// Crops of a camera's view: Uncropped, the bed (once the camera is
// calibrated in the cameras feature's editor) and the presets made there,
// kept in the feature's configuration under `crops`, one entry per camera.
// Every crop is marked the same way, on the dashboard as in the editor:
// points tapped around the area to show, in any order, and the crop is the
// box around them. A camera sees the bed at an angle, so an area of it is
// seldom a rectangle in the view; and where the bed runs out of the view,
// the points are tapped on the view's edge.
//
//   crops:
//     - camera: camera.core_one_front
//       bed:
//         - left: 25.7
//           top: 66.6
//         - left: 51.1
//           top: 34.8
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
export interface CameraCrops { bed?: Point[]; presets: (Crop & { name: string })[] }

export const UNCROPPED: Crop = { x: 0, y: 0, w: 1, h: 1 };
// The points that mark a crop, at the least (two opposite corners)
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

/** One camera's bed and presets, as given in the feature's configuration (anything malformed left out). */
export function cameraCrops(config: Config | undefined, camera: string): CameraCrops {
  const given = entryOf(config?.crops, camera);
  const points = Array.isArray(given?.bed) && given.bed.every((p: Config) => percent(p?.left) && percent(p?.top))
    ? (given.bed as Config[]).map((p): Point => [share(p.left), share(p.top)]) : [];
  const bed = boxOf(points) ? points : undefined;
  const presets = (Array.isArray(given?.presets) ? given.presets : []).flatMap((p: Config) => {
    if (typeof p?.name !== "string" || !p.name.trim() || ![p.left, p.top, p.width, p.height].every(percent) || !p.width || !p.height) return [];
    const x = share(p.left), y = share(p.top);
    return [{ name: p.name.trim(), x, y, w: Math.min(share(p.width), 1 - x), h: Math.min(share(p.height), 1 - y) }];
  });
  return { bed, presets };
}

/** The feature's crops with one camera's bed and presets in place of its own (an empty entry left out). */
export function withCameraCrops(config: Config | undefined, camera: string, { bed, presets }: CameraCrops): Config[] {
  const others = (Array.isArray(config?.crops) ? config!.crops : []).filter((e: Config) => e?.camera && e.camera !== camera);
  const entry: Config = { camera };
  if (bed?.length) entry.bed = bed.map(([x, y]) => ({ left: toPercent(x), top: toPercent(y) }));
  if (presets.length) {
    entry.presets = presets.map(({ name, x, y, w, h }) => ({ name, left: toPercent(x), top: toPercent(y), width: toPercent(w), height: toPercent(h) }));
  }
  return entry.bed || entry.presets ? [...others, entry] : others;
}

/** The box around points marked (with a margin, within the view), or undefined when it is too small to be a crop. */
export function boxOf(points: Point[], margin = 0): Crop | undefined {
  if (points.length < MIN_POINTS) return undefined;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x = Math.max(0, Math.min(...xs) - margin), y = Math.max(0, Math.min(...ys) - margin);
  const w = Math.min(1, Math.max(...xs) + margin) - x, h = Math.min(1, Math.max(...ys) + margin) - y;
  return w >= MIN_CROP && h >= MIN_CROP ? { x, y, w, h } : undefined;
}

/** The box around the bed's points, with a margin, so its edges show. */
export function bedCrop(bed: Point[]): Crop {
  return boxOf(bed, BED_MARGIN) ?? UNCROPPED;
}

/** Points tapped in any order, in order around their middle, to draw their outline. */
export function outline(points: Point[]): Point[] {
  const cx = points.reduce((n, p) => n + p[0], 0) / points.length, cy = points.reduce((n, p) => n + p[1], 0) / points.length;
  return [...points].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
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
