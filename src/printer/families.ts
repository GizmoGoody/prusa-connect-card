// The printer families: one for each family of PrusaSlicer's configuration
// wizard (the CORE One and CORE One INDX are one family), and the Pro HT90.
// The colors are from the printers' drawings in Prusa Connect
// (frontend/public/img/printers).

export interface Family {
  id: string;
  label: string;
  // The frame, light to dark; the middle one is its base color, for Flat
  frame: [string, string, string];
  // The door's color: only the CORE family has a door
  door?: string;
  // The models that belong, as the integration reports the device's model
  models: RegExp;
  // What moves up and down as a print grows: the bed (CoreXY: CORE, XL) or the print head (the MK and MINI bed slingers, the HT90 delta)
  zMoves: "bed" | "head";
}

export const FAMILIES: Family[] = [
  {
    id: "core",
    label: "CORE Family",
    frame: ["#5b5b5b", "#434242", "#2b2a29"],
    door: "#141619",
    models: /core/i,
    zMoves: "bed",
  },
  {
    id: "mini",
    label: "MINI Family",
    frame: ["#e2e3e3", "#c5c6c6", "#b2b3b3"],
    models: /mini/i,
    zMoves: "head",
  },
  {
    id: "mk",
    label: "MK Family",
    frame: ["#4a4a49", "#2b2a29", "#1f1e1d"],
    models: /^\s*(original\s+prusa\s+)?(i3\s+)?mk/i,
    zMoves: "head",
  },
  // The Pro HT90's body in Prusa Connect's drawing of it (frontend/public/img/printers/ht90.svg): the same grays as the CORE One's
  {
    id: "ht90",
    label: "Pro HT90",
    frame: ["#5b5b5b", "#434242", "#2b2a29"],
    models: /ht\s*90/i,
    zMoves: "head",
  },
  { id: "xl", label: "XL Family", frame: ["#4a4a4a", "#303030", "#232323"], models: /\bxl/i, zMoves: "bed" },
];

// The family ids in the style's options: the families, Custom (the frame and door given) and None (the theme's)
export const FAMILY_IDS = ["none", ...FAMILIES.map((f) => f.id), "custom"];
export const FAMILY_OPTIONS: [string, string][] = [
  ["none", "None (theme)"],
  ...FAMILIES.map((f): [string, string] => [f.id, f.label]),
  ["custom", "Custom"],
];

/** What moves up and down on a printer model as a print grows (the bed, for a model of no family known). */
export function zMovesOf(model?: string | null): "bed" | "head" {
  const name = `${model ?? ""}`;
  return FAMILIES.find((f) => f.models.test(name))?.zMoves ?? "bed";
}

/** A printer model's family (none for a model of another family or vendor). */
export function familyOf(model?: string | null): string {
  const name = `${model ?? ""}`;
  return FAMILIES.find((f) => f.models.test(name))?.id ?? "none";
}
