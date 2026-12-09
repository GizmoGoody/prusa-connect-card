// Crops of a camera's picture: Uncropped, the bed (once the camera is
// calibrated: the bed's four corners tapped in the cameras feature's
// editor) and the presets made there, each kept in the feature's
// configuration under `crops`, by camera:
//
//   crops:
//     camera.core_one_front:
//       bed: [[0.12, 0.85], [0.9, 0.84], [0.78, 0.3], [0.22, 0.31]]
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
// The bed's corners, in the order they are tapped
export const BED_CORNERS = ["front left", "front right", "back right", "back left"];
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
  const bed = Array.isArray(given?.bed) && given.bed.length === 4
    && given.bed.every((p: unknown) => Array.isArray(p) && share(p[0]) && share(p[1])) ? given.bed as Point[] : undefined;
  const presets = (Array.isArray(given?.presets) ? given.presets : []).flatMap((p: Config) => {
    const crop = cropOf(p);
    return crop && typeof p.name === "string" && p.name.trim() ? [{ name: p.name.trim(), ...crop }] : [];
  });
  return { bed, presets };
}

/** The box around the bed's corners, with a margin, within the picture. */
export function bedCrop(bed: Point[]): Crop {
  const xs = bed.map((p) => p[0]), ys = bed.map((p) => p[1]);
  const x = Math.max(0, Math.min(...xs) - BED_MARGIN), y = Math.max(0, Math.min(...ys) - BED_MARGIN);
  return { x, y, w: Math.min(1, Math.max(...xs) + BED_MARGIN) - x, h: Math.min(1, Math.max(...ys) + BED_MARGIN) - y };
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
