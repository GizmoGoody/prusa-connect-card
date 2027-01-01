// The card's style: the printer family's frame behind the card, and the
// door behind the title (the CORE One's).
import {
  contrastOf,
  darkMode,
  readableColor,
  READABLE,
  type Config,
  type HomeAssistant,
} from "@gizmogoody/card-package";
import { deviceOf } from "./device";
import { FAMILIES, FAMILY_IDS } from "./families";
import { over } from "./history";

export const DEFAULT_REFLECTIONS = 4242;

export interface StyleOptions {
  family: string;
  frame?: string;
  door?: string;
  reflections: number;
  status_bar: boolean;
}

/** The card's style options with their defaults: the printer's family, its own frame and door. */
export function styleOptions(config: Config | undefined, hass?: HomeAssistant): StyleOptions {
  const own: Config = config?.style && typeof config.style === "object" ? config.style : {};
  const family = FAMILY_IDS.includes(own.family)
    ? own.family
    : hass
      ? deviceOf(hass, config?.entity).profile.family
      : "none";
  return {
    family,
    frame: typeof own.frame === "string" && own.frame ? own.frame : undefined,
    door: typeof own.door === "string" && own.door ? own.door : undefined,
    reflections: Number.isFinite(own.reflections) ? own.reflections : DEFAULT_REFLECTIONS,
    status_bar: own.status_bar !== false,
  };
}

// A color made lighter (amount above 0) or darker, as the frames' own shades are
const shade = (color: string, amount: number) =>
  `color-mix(in srgb, ${color} ${100 - Math.abs(amount)}%, ${amount < 0 ? "#000" : "#fff"})`;

const HEX = /^#[0-9a-f]{6}$/i;
const WHITE = "#ffffff",
  BLACK = "#000000";

/** The same shade as #rrggbb, for the contrast helpers. */
const shadeHex = (hex: string, amount: number) =>
  over(amount < 0 ? BLACK : WHITE, Math.abs(amount) / 100, hex);

/** A gradient's colors (stops: [#rrggbb, at]) at the points given, from 0 to 1. */
function along(stops: [string, number][], points: number[]): string[] {
  return points.map((t) => {
    const i = Math.max(0, stops.findIndex(([, at], j) => j > 0 && t <= at) - 1);
    const [[from, a], [to, b]] = [stops[i], stops[i + 1]];
    return over(to, (t - a) / (b - a), from);
  });
}

// Where the title's text sits on the gradients (measured on cards from compact to tall: card.html "readable on the
// style"): on the frame's from 5% to 55%, and on the door's glass from 10% to 75%. Each part between two stops
// only grows lighter or darker, so its ends and the stops within are where text is hardest to read.
const FRAME_TEXT = [0.05, 0.55];
const DOOR_TEXT = [0.1, 0.6, 0.75];

/** The tone of the text that reads best on every color given: light text (a dark tone) or dark text. */
function toneOn(backs: string[]): Look["tone"] {
  const worst = (text: string) => Math.min(...backs.map((back) => contrastOf(text, back) ?? 0));
  return worst(WHITE) >= worst(BLACK) ? "dark" : "light";
}

/**
 * A custom color's gradient: its lighter shade at 0, the color at `at`, its
 * darker shade at 1 (amounts as shade takes them), and its colors at the
 * points where text sits. The shades are as given, unless neither white nor
 * black text would reach 4.5:1 on them (a middle color, such as a middle
 * blue, whose lighter shade is too light for white): then softer, only as far
 * as one of them reaches it. At the color itself, one always does.
 */
function gradientOf(color: string, light: number, dark: number, at: number, points: number[]) {
  const worst = (text: string, backs: string[]) =>
    Math.min(...backs.map((back) => contrastOf(text, back) ?? 0));
  let shades = { light, dark, backs: [] as string[] };
  for (let k = 100; k >= 0; k -= 5) {
    const [l, d] = [(light * k) / 100, (dark * k) / 100];
    const backs = along(
      [
        [shadeHex(color, l), 0],
        [color, at],
        [shadeHex(color, d), 1],
      ],
      points,
    );
    shades = { light: l, dark: d, backs };
    if (Math.max(worst(WHITE, backs), worst(BLACK, backs)) >= READABLE) break;
  }
  return shades;
}

/**
 * A text color (rgba) that reaches 4.5:1 on every color given: as given
 * where it does, or else made lighter or darker as far as it needs to be
 * (solid), and at most white or black, as the tone has it.
 */
function readableText(text: string, backs: string[], tone: Look["tone"]): string {
  const [r, g, b, a = 1] = (text.match(/[\d.]+/g) ?? []).map(Number);
  const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  const shown = (back: string) => over(hex, a, back);
  if (backs.every((back) => (contrastOf(shown(back), back) ?? 0) >= READABLE)) return text;
  const worst = backs.reduce((x, y) =>
    (contrastOf(shown(x), x) ?? 0) <= (contrastOf(shown(y), y) ?? 0) ? x : y,
  );
  let solid = shown(worst);
  for (const back of [worst, ...backs]) solid = readableColor(solid, back);
  return backs.every((back) => (contrastOf(solid, back) ?? 0) >= READABLE)
    ? solid
    : tone === "dark"
      ? WHITE
      : BLACK;
}

// The text in each tone, before it is made readable on the style's colors
export const FRAME_TONES = {
  dark: { primary: "rgba(255, 255, 255, 0.95)", secondary: "rgba(235, 235, 240, 0.7)" },
  light: { primary: "rgba(0, 0, 0, 0.85)", secondary: "rgba(40, 40, 48, 0.62)" },
};
const DOOR_TONES = {
  dark: {
    primary: "rgba(255, 255, 255, .95)",
    secondary: "rgba(235, 235, 240, .76)",
    ink: "rgba(255, 255, 255, .95)",
  },
  light: { primary: "rgba(0, 0, 0, .85)", secondary: "rgba(40, 40, 48, .7)", ink: "rgba(0, 0, 0, .85)" },
};
const DARK_EDGE =
  "inset 0 1px 0 rgba(255, 255, 255, .18), inset 0 0 0 1px rgba(255, 255, 255, .06), inset 0 3px 8px rgba(0, 0, 0, .6)";

export interface Door {
  glass: string;
  edge: string;
  text: string;
  ink: string;
  // The part of the glass a number field's text is hardest to read on: its lightest for light ink, its darkest for dark
  pane: string;
  glare: number;
}

/** The title's text on a style: its primary and secondary colors. */
export interface Text {
  primary: string;
  secondary: string;
}

export interface Look {
  body: string;
  tone: "light" | "dark";
  flat: string;
  // The darkest color of a frame with dark text (#rrggbb), where a number is hardest to read; undefined for the others
  low?: string;
  // The text on the frame, readable where it sits; undefined where the frame's colors cannot be read (the theme's, or not #rrggbb)
  text?: Text;
  door?: Door;
}

/** The text on a frame or a door with these colors under it: its tone, and each color made readable. */
function textOn<T extends Record<string, string>>(
  backs: string[],
  tones: Record<Look["tone"], T>,
): { tone: Look["tone"]; text: T } {
  const tone = toneOn(backs);
  const text = Object.fromEntries(
    Object.entries(tones[tone]).map(([name, color]) => [name, readableText(color, backs, tone)]),
  ) as T;
  return { tone, text };
}

/**
 * The look of a style: its frame (body, tone and colors of the text on it,
 * and its base color for Flat) and its door (glass, edge, the title's text
 * on it, and a number field's ink), or undefined for None. A door given adds
 * a door to any family; Custom has a door only when one is given. The text
 * reaches 4.5:1 where it sits.
 */
export function lookOf(style: StyleOptions, hass?: HomeAssistant): Look | undefined {
  if (style.family === "none") return undefined;
  const family = FAMILIES.find((f) => f.id === style.family);
  let body: string, flat: string, low: string | undefined;
  // The colors where the title's text sits on the frame, when they can be read
  let backs: string[] | undefined;
  if (style.frame) {
    const shades = HEX.test(style.frame) ? gradientOf(style.frame, 25, -30, 0.55, FRAME_TEXT) : undefined;
    const [light, dark] = shades ? [shades.light, shades.dark] : [25, -30];
    body = `linear-gradient(160deg, ${shade(style.frame, light)} 0%, ${style.frame} 55%, ${shade(style.frame, dark)} 100%)`;
    flat = style.frame;
    backs = shades?.backs;
    if (shades) low = shadeHex(style.frame, dark);
  } else if (family) {
    const [hi, mid, lo] = family.frame;
    body = `linear-gradient(160deg, ${hi} 0%, ${mid} 55%, ${lo} 100%)`;
    flat = mid;
    low = lo;
    backs = along(
      [
        [hi, 0],
        [mid, 0.55],
        [lo, 1],
      ],
      FRAME_TEXT,
    );
  } else {
    // Custom without a frame: the theme's own card
    body = "var(--ha-card-background, var(--card-background-color, #fff))";
    flat = body;
  }
  let tone: Look["tone"], text: Text | undefined;
  if (backs) ({ tone, text } = textOn(backs, FRAME_TONES));
  else tone = style.frame ? "dark" : darkMode(hass) ? "dark" : "light";
  const doorColor = style.door ?? family?.door;
  let door: Door | undefined;
  if (doorColor) {
    const glassOf = (light: number, dark: number) =>
      `linear-gradient(175deg, ${shade(doorColor, light)} 0%, ${doorColor} 60%, ${shade(doorColor, dark)} 100%)`;
    const css = (t: { primary: string; secondary: string }, tone: Look["tone"]) =>
      `--primary-text-color: ${t.primary}; --secondary-text-color: ${t.secondary}; text-shadow: ${tone === "dark" ? "0 1px 2px rgba(0, 0, 0, .8)" : "none"}`;
    if (HEX.test(doorColor)) {
      const shades = gradientOf(doorColor, 12, -25, 0.6, DOOR_TEXT);
      const { tone: doorTone, text: doorText } = textOn(shades.backs, DOOR_TONES);
      const pane = doorTone === "light" ? over(BLACK, 0.25, doorColor) : over(WHITE, 0.12, doorColor);
      door = {
        glass: glassOf(shades.light, shades.dark),
        edge: DARK_EDGE,
        text: css(doorText, doorTone),
        ink: readableText(DOOR_TONES[doorTone].ink, [pane], doorTone),
        pane,
        glare: 0.5,
      };
    } else {
      // A door color the contrast helpers cannot read (not #rrggbb): light text, as on a dark glass
      door = {
        glass: glassOf(12, -25),
        edge: DARK_EDGE,
        text: css(DOOR_TONES.dark, "dark"),
        ink: DOOR_TONES.dark.ink,
        pane: shade(doorColor, 12),
        glare: 0.5,
      };
    }
  }
  return { body, tone, flat, low: tone === "light" ? low : undefined, text, door };
}

// How dark the Console channel is behind a number (black, at this opacity): see .area.console in the card's styles
const CHANNEL_SHADE = 0.2;

/**
 * What a heater's numbers are read against, before the field's own tint:
 * the style's flat color, except on a frame with dark text. There its
 * darkest part is the hardest to read on, and the Console channel darkens
 * it further.
 */
export function fieldBase(look: Look, featuresStyle: string): string {
  if (!look.low || featuresStyle === "flat") return look.flat;
  return featuresStyle === "console" ? over(BLACK, CHANNEL_SHADE, look.low) : look.low;
}

/** A seeded random number generator: the same seed, the same numbers. */
export function seeded(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The door's glass: a sheen along the top and two to four reflections
 * falling across it at an angle, their places from the reflections number
 * (Randomize reflections in the editor picks a new one).
 */
export function glassReflections(glare: number, pattern: number): string {
  const r = seeded(pattern);
  const white = (a: number) => `rgba(255, 255, 255, ${(a * glare).toFixed(3)})`;
  const angle = Math.round((r() < 0.5 ? 100 : 30) + r() * 50);
  const layers = [`linear-gradient(to bottom, ${white(0.3)} 0%, ${white(0.1)} 14%, transparent 42%)`];
  const count = 2 + Math.floor(r() * 3);
  for (let i = 0; i < count; i++) {
    const at = 4 + r() * 84,
      width = 3 + r() * 16,
      peak = 0.14 + r() * 0.26;
    const mid = (at + width / 2).toFixed(1),
      end = (at + width).toFixed(1),
      start = at.toFixed(1);
    layers.push(
      i === 0
        ? `linear-gradient(${angle}deg, transparent ${start}%, ${white(peak)} ${start}%, ${white(peak * 0.25)} ${end}%, transparent ${end}%)`
        : `linear-gradient(${angle}deg, transparent ${start}%, ${white(peak)} ${mid}%, transparent ${end}%)`,
    );
  }
  return layers.join(", ");
}
