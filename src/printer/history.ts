// The history graph's lines: their colors and their names in the legend.
import { contrastOf, dimmedColor, readableColor } from "@gizmogoody/card-package";
import { PALETTE } from "../const";
import { controlOf } from "./controls";
import type { Device } from "./device";

/** A color half way to the theme's background (#rrggbb). */
export function dim(hex: string, dark: boolean): string {
  const background = dark ? [17, 17, 17] : [255, 255, 255];
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${rgb
    .map((c, i) =>
      Math.round((c + background[i]) / 2)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** A color (#rrggbb) at an opacity over another (#rrggbb), as #rrggbb. */
export function over(color: string, opacity: number, base: string): string {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [top, under] = [rgb(color), rgb(base)];
  return `#${top
    .map((c, i) =>
      Math.round(c * opacity + under[i] * (1 - opacity))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

// The reading's contrast while its target shows under it: higher than 4.5:1, so the target can be dimmer and still be read
export const READING_OVER_TARGET = 6;
// On a middle background, where black has less contrast than this, 6:1 would leave nearly black: the reading keeps its hue at 4.5:1
const ROOM_TO_DIM = 9;

/**
 * A heater's field colors on what is behind them: the reading in the
 * heater's own hue (its line's in the history), lighter or darker only as
 * far as it needs to be read; the target dimmed toward the background,
 * never below 4.5:1 (on a middle background there is no room to dim it: both
 * are at 4.5:1). A number alone (no target under it) is not dimmed.
 */
export function fieldColors(
  color: string,
  background: string,
  withTarget: boolean,
): { reading: string; target: string } {
  const black = contrastOf("#000000", background) ?? 21;
  const middle = black < ROOM_TO_DIM && black > (contrastOf("#ffffff", background) ?? 0);
  const reading = readableColor(color, background, withTarget && !middle ? READING_OVER_TARGET : 4.5);
  return { reading, target: withTarget ? dimmedColor(reading, background) : reading };
}

/**
 * The colors of the history's lines: each heater keeps one color of Prusa
 * Connect's palette, in its order, and its target the same color dimmed.
 * Past five heaters (an XL with five tools), the tools keep the five colors
 * and the bed and chamber take the text's tones.
 */
export function historyColors(ids: string[], dark: boolean): string[] {
  const palette = PALETTE[dark ? "dark" : "light"];
  const heaterOf = (id: string) => id.replace("_target_temperature", "_temperature");
  const heaters = [...new Set(ids.map(heaterOf))];
  const toneOf = (heater: string) =>
    heater === "bed_temperature" ? (dark ? "#e1e1e3" : "#1c1c1e") : dark ? "#9b9ea4" : "#5d6168";
  return ids.map((id) => {
    const heater = heaterOf(id);
    const at =
      heaters.length <= 5
        ? heaters.indexOf(heater)
        : heaters.filter((h) => h.startsWith("tool_")).indexOf(heater);
    const color = at >= 0 ? palette[at % palette.length] : toneOf(heater);
    return id === heater ? color : dim(color, dark);
  });
}

/**
 * Each heater's color (by its reading's id): the one given (the history's
 * Colors), or else Prusa Connect's palette, in the order of all the
 * printer's heaters, so a heater keeps its color whichever lines are shown.
 */
export function heaterColors(
  heaters: string[],
  dark: boolean,
  given: Record<string, string | undefined> = {},
): Record<string, string> {
  const defaults = historyColors(heaters, dark);
  return Object.fromEntries(heaters.map((heater, i) => [heater, given[heater] ?? defaults[i]]));
}

/** A heater's short name in the legend: Nozzle (Nozzle 2 with several tools), Bed, Chamber, and "target" after a target. */
export function historyName(id: string, device: Device): string {
  const tool = controlOf(id)?.tool;
  const heater =
    tool !== undefined
      ? `Nozzle${device.tools.length > 1 ? ` ${tool}` : ""}`
      : id.startsWith("bed")
        ? "Bed"
        : "Chamber";
  return /_target_temperature$/.test(id) ? `${heater} target` : heater;
}
