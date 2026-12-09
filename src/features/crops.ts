// Crops of a camera's picture: Uncropped, the bed (once the camera is
// calibrated in the cameras feature's editor) and the presets made there,
// each kept in the feature's configuration under `crops`, by camera.
// Every crop is marked the same way, on the dashboard as in the editor:
// points tapped around the part to show, in any order, and the crop is the
// box around them. A camera sees the bed at an angle, so a part of it is
// seldom a rectangle in the picture; and where the bed runs out of the
// picture, the points are tapped on the picture's edge.
//
//   crops:
//     camera.core_one_front:
//       bed: [[0.12, 1], [0.9, 0.84], [0.78, 0.3], [0.22, 0.31], [0, 0.7]]
//       presets:
//         - { name: Left half, x: 0.1, y: 0.3, w: 0.4, h: 0.55 }
//
// Every number is a share of the picture's width or height, from its top left.
import type { Config } from "../ha";

export interface Crop { x: number; y: number; w: number; h: number }
export type Point = [number, number];
export interface Preset { id: string; name: string; crop: Crop }
export interface CameraCrops { bed?: Point[]; presets: (Crop & { name: string })[] }

export const UNCROPPED: Crop = { x: 0, y: 0, w: 1, h: 1 };
// The points that mark a crop, at the least (two opposite corners)
export const MIN_POINTS = 2;
// A crop narrower than this share of the picture is a slip, not a crop
export const MIN_CROP = 0.02;
// Around the bed, so its edges show (a share of the picture)
const BED_MARGIN = 0.02;

const share = (n: unknown): n is number => typeof n === "number" && n >= 0 && n <= 1;

/** A crop given in the configuration, or undefined when it is not one. */
export function cropOf(value: unknown): Crop | undefined {
  const c = value as Partial<Crop> | undefined;
  if (!c || !share(c.x) || !share(c.y) || !share(c.w) || !share(c.h) || !c.w || !c.h) return undefined;
  return { x: c.x, y: c.y, w: Math.min(c.w, 1 - c.x), h: Math.min(c.h, 1 - c.y) };
}

/** One camera's bed and presets, as given in the feature's configuration (anything malformed left out). */
export function cameraCrops(config: Config | undefined, camera: string): CameraCrops {
  const given = config?.crops?.[camera];
  const points = Array.isArray(given?.bed) && given.bed.length >= MIN_POINTS
    && given.bed.every((p: unknown) => Array.isArray(p) && share(p[0]) && share(p[1])) ? given.bed as Point[] : undefined;
  const bed = points && boxOf(points) ? points : undefined;
  const presets = (Array.isArray(given?.presets) ? given.presets : []).flatMap((p: Config) => {
    const crop = cropOf(p);
    return crop && typeof p.name === "string" && p.name.trim() ? [{ name: p.name.trim(), ...crop }] : [];
  });
  return { bed, presets };
}

/** The box around points marked (with a margin, within the picture), or undefined when it is too small to be a crop. */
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

/** A share rounded for the configuration. */
export const rounded = (n: number) => Math.round(n * 1000) / 1000;

/** The presets of a camera, in order: Uncropped, Bed (once calibrated), then those made in the editor. */
export function presetsOf(config: Config | undefined, camera: string): Preset[] {
  const { bed, presets } = cameraCrops(config, camera);
  return [
    { id: "uncropped", name: "Uncropped", crop: UNCROPPED },
    ...(bed ? [{ id: "bed", name: "Bed", crop: bedCrop(bed) }] : []),
    ...presets.map(({ name, ...crop }) => ({ id: `preset:${name}`, name, crop })),
  ];
}
