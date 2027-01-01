import { contrastOf } from "@gizmogoody/card-package";
import { describe, expect, it } from "vitest";
import { controlOf, heaterIds, pairOf, targetOf } from "../../src/printer/controls";
import { heaterState, type Device } from "../../src/printer/device";
import { familyOf } from "../../src/printer/families";
import {
  dim,
  fieldColors,
  heaterColors,
  historyColors,
  historyName,
  over,
  READING_OVER_TARGET,
} from "../../src/printer/history";
import { fieldBase, lookOf, styleOptions } from "../../src/printer/look";

const device = (tools: number[]): Device => ({
  entities: [],
  roles: {},
  tools,
  cameras: [],
  profile: { family: "core", model: "" },
  ids: [],
});

describe("heaterState (H-2: as Prusa Connect works it out)", () => {
  it("is at temperature within 2 °C of its target", () =>
    expect(heaterState(199, 200)).toBe("at_temperature"));
  it("heats below and cools above", () => {
    expect(heaterState(100, 200)).toBe("heating");
    expect(heaterState(205, 200)).toBe("cooling");
  });
  it("with no target: cooling above 40 °C, off below", () => {
    expect(heaterState(50, 0)).toBe("cooling");
    expect(heaterState(25, 0)).toBe("off");
  });
  it("a chamber with no target is off whatever the air", () => expect(heaterState(50, 0, true)).toBe("off"));
  it("unknown without a reading", () => expect(heaterState(NaN, 200)).toBe("unknown"));
});

describe("controls (T-1: ids follow the integration's entities)", () => {
  it("a tool's heater and its target as one control", () => {
    const control = controlOf("tool_2_nozzle_temperature_and_target")!;
    expect(control.kind).toBe("pair");
    expect(control.tool).toBe(2);
    expect(control.parts).toEqual(["tool_2_nozzle_temperature", "tool_2_nozzle_target_temperature"]);
  });
  it("each heater: every nozzle, the bed and the chamber", () => {
    expect(heaterIds(device([1, 2]))).toEqual([
      "tool_1_nozzle_temperature",
      "tool_2_nozzle_temperature",
      "bed_temperature",
      "chamber_temperature",
    ]);
    expect(pairOf("bed_temperature")).toBe("bed_temperature_and_target");
    expect(targetOf("bed_temperature")).toBe("bed_target_temperature");
  });
  it("an unknown control is none", () => expect(controlOf("tool_1_laser")).toBeUndefined());
});

describe("history (G-1, G-2: Prusa Connect's palette, targets dimmed, short names)", () => {
  it("dims a color half way to the background", () => {
    expect(dim("#fd5000", true)).toBe("#873109");
    expect(dim("#000000", false)).toBe("#808080");
  });
  it("gives each heater a color and its target the same, dimmed", () => {
    expect(
      historyColors(
        [
          "tool_1_nozzle_temperature",
          "tool_1_nozzle_target_temperature",
          "bed_temperature",
          "bed_target_temperature",
        ],
        true,
      ),
    ).toEqual(["#fd5000", "#873109", "#547aeb", "#33467e"]);
  });
  it("keeps each heater's color whichever lines are shown, unless one is given (H-7, G-5)", () => {
    const heaters = ["tool_1_nozzle_temperature", "bed_temperature"];
    expect(heaterColors(heaters, true)).toEqual({
      tool_1_nozzle_temperature: "#fd5000",
      bed_temperature: "#547aeb",
    });
    expect(heaterColors(heaters, true, { bed_temperature: "#4caf50" }).bed_temperature).toBe("#4caf50");
  });
  it("names each line short", () => {
    expect(historyName("tool_1_nozzle_temperature", device([1]))).toBe("Nozzle");
    expect(historyName("tool_2_nozzle_target_temperature", device([1, 2]))).toBe("Nozzle 2 target");
    expect(historyName("bed_temperature", device([1]))).toBe("Bed");
    expect(historyName("chamber_target_temperature", device([1]))).toBe("Chamber target");
  });
});

describe("styles (Y-1: one per family; only the CORE family has a door)", () => {
  it("finds the family of each model", () => {
    expect(familyOf("COREONE")).toBe("core");
    expect(familyOf("CoreOne")).toBe("core");
    expect(familyOf("MK4S")).toBe("mk");
    expect(familyOf("MINI+")).toBe("mini");
    expect(familyOf("XL")).toBe("xl");
    expect(familyOf("Pro HT90")).toBe("ht90");
    expect(familyOf("Ender 3")).toBe("none");
  });
  it("gives the CORE family a door, and any family one when a door color is given", () => {
    expect(lookOf(styleOptions({ style: { family: "core" } }))?.door).toBeDefined();
    expect(lookOf(styleOptions({ style: { family: "mk" } }))?.door).toBeUndefined();
    expect(lookOf(styleOptions({ style: { family: "mk", door: "#202020" } }))?.door).toBeDefined();
    expect(lookOf(styleOptions({ style: { family: "none" } }))).toBeUndefined();
  });
  it("has the status bar on by default", () =>
    expect(styleOptions({ style: { family: "core" } }).status_bar).toBe(true));
});

describe("heater fields (H-10: readable on what is behind them)", () => {
  const glass = "#2b2b2b"; // a dark door, as on the XL
  it("mixes a color over another", () => {
    expect(over("#ffffff", 0.2, "#000000")).toBe("#333333");
    expect(over("#03a9f4", 0, "#1c1c1c")).toBe("#1c1c1c");
  });
  it("keeps a heater's color where it can already be read", () => {
    expect(fieldColors("#fd5000", "#000000", false).reading).toBe("#fd5000");
  });
  it("lightens a dark color on dark glass only as far as it needs", () => {
    const { reading } = fieldColors("#1c1c1e", glass, false);
    expect(contrastOf(reading, glass)).toBeGreaterThanOrEqual(4.5);
    expect(contrastOf(reading, glass)).toBeLessThan(5);
  });
  it("gives the reading more contrast while a target shows under it, and dims the target, never below 4.5:1", () => {
    for (const color of ["#fd5000", "#547aeb", "#443c21", "#71c7a2"]) {
      const { reading, target } = fieldColors(color, glass, true);
      expect(contrastOf(reading, glass)).toBeGreaterThanOrEqual(READING_OVER_TARGET);
      expect(contrastOf(target, glass)).toBeGreaterThanOrEqual(4.5);
      expect(contrastOf(target, glass)).toBeLessThan(contrastOf(reading, glass));
    }
  });
  it("keeps the hue on a middle background, where there is no room to dim the target", () => {
    const shaded = "#a29170";
    const { reading, target } = fieldColors("#fd5000", shaded, true);
    expect(contrastOf(reading, shaded)).toBeGreaterThanOrEqual(4.5);
    expect(contrastOf(reading, shaded)).toBeLessThan(5);
    expect(contrastOf(target, shaded)).toBeGreaterThanOrEqual(4.5);
  });
  it("reads a field's text against the frame's darkest part on a light style, with Console's shading", () => {
    const look = (family: string) => lookOf(styleOptions({ style: { family } }))!;
    expect(fieldBase(look("mini"), "flat")).toBe("#c5c6c6");
    expect(fieldBase(look("mini"), "match")).toBe("#b2b3b3");
    expect(fieldBase(look("mini"), "console")).toBe(over("#000000", 0.2, "#b2b3b3"));
    for (const style of ["flat", "match", "console"]) expect(fieldBase(look("xl"), style)).toBe("#303030");
  });
  it("does not dim a number shown alone", () => {
    const { reading, target } = fieldColors("#547aeb", "#ffffff", false);
    expect(target).toBe(reading);
  });
  it("reads a field's text against the glass where it is hardest to read", () => {
    expect(lookOf(styleOptions({ style: { family: "mk", door: "#202020" } }))?.door?.pane).toBe(
      over("#ffffff", 0.12, "#202020"),
    );
    expect(lookOf(styleOptions({ style: { family: "mk", door: "#e0e0e0" } }))?.door?.pane).toBe(
      over("#000000", 0.25, "#e0e0e0"),
    );
  });
});
