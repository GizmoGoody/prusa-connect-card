import { describe, expect, it } from "vitest";
import { featurePlaces } from "../../src/card/layout";
import { checkFeatures } from "../../src/features";
import {
  checkConfig,
  innerTileConfig,
  minimal,
  progressOf,
  progressVisibility,
  setCompact,
  showsCompact,
  viewChanges,
  viewOptions,
} from "../../src/card/options";

const small = { tall: false, full: false, height: 36 };

describe("featurePlaces (L-1: half width, as the xTool card places features)", () => {
  it("alternates left and right, and stretches a last feature alone in its row", () => {
    const { places } = featurePlaces([small, small, small], 12, true);
    expect(places).toEqual([
      { column: "1", row: "1", columns: 2 },
      { column: "2", row: "1", columns: 2 },
      { column: "1 / -1", row: "2", columns: 1 },
    ]);
  });
  it("leaves a last feature alone in one column without Last feature full width", () => {
    expect(featurePlaces([small, small, small], 12, false).places[2]).toEqual({
      column: "1",
      row: "2",
      columns: 2,
    });
  });
  it("fills the column beside a tall feature, one feature per row", () => {
    const { places, rows } = featurePlaces(
      [{ tall: true, full: false, height: 200 }, small, small],
      12,
      true,
    );
    expect(places).toEqual([
      { column: "1", row: "1 / span 2", columns: 2 },
      { column: "2", row: "1", columns: 2 },
      { column: "2", row: "2", columns: 2 },
    ]);
    expect(rows).toEqual(["auto", "1fr"]);
  });
  it("never leaves an empty half before a full width feature, whatever Last feature full width is (L-1)", () => {
    expect(featurePlaces([small, { tall: true, full: true, height: 200 }], 12, false).places[0]).toEqual({
      column: "1 / -1",
      row: "1",
      columns: 1,
    });
  });
  it("gives a full width feature both columns", () => {
    expect(featurePlaces([{ tall: true, full: true, height: 200 }, small], 12, true).places[0]).toEqual({
      column: "1 / -1",
      row: "1",
      columns: 1,
    });
  });
});

describe("options (O-1: saved without defaults)", () => {
  it("leaves out every option at its default", () => {
    expect(
      minimal({
        entity: "sensor.a",
        features_options: { style: "console", title_row: false },
        badges: { connection: true, status: ["active_tool", "server_update"] },
        views: { card_load: "collapsed" },
        tap_action: { action: "view-compact" },
      }),
    ).toEqual({ entity: "sensor.a" });
  });
  it("leaves out the progress edge thresholds when they are the defaults", () => {
    const defaults = [{ below: 20, color: "error" }, { below: 60, color: "warning" }, { color: "success" }];
    expect(
      minimal({ entity: "sensor.a", progress_edge: { color: "thresholds", thresholds: defaults } }),
    ).toEqual({ entity: "sensor.a", progress_edge: { color: "thresholds" } });
  });
  it("keeps only the progress edge options that differ", () => {
    expect(
      minimal({
        entity: "sensor.a",
        progress_edge: { path: "top", thickness: 6, start_at: "left", text: { enabled: false } },
      }),
    ).toEqual({ entity: "sensor.a", progress_edge: { thickness: 6 } });
  });
});

describe("the compact views (K-8)", () => {
  const features = [
    { type: "custom:prusa-print", views: { compact: { print_start: true } } },
    { type: "custom:prusa-history" },
    { type: "custom:prusa-cameras", views: { compact: { print_end: true } } },
  ];
  it("shows only the features turned on for the moment: a print start's while a print is under way, a print end's otherwise", () => {
    expect(innerTileConfig({ entity: "sensor.a", features }, "compact", true).features).toEqual([
      features[0],
    ]);
    expect(innerTileConfig({ entity: "sensor.a", features }, "compact", false).features).toEqual([
      features[2],
    ]);
  });
  it("puts its first feature beside the title only when that feature fits there; otherwise every feature goes below", () => {
    const fits = (f: { type: string }) => f.type !== "custom:prusa-cameras";
    const titleRow = { features_options: { title_row: true } };
    expect(
      innerTileConfig({ entity: "sensor.a", features, ...titleRow }, "compact", true, fits).features_position,
    ).toBe("inline");
    const end = innerTileConfig({ entity: "sensor.a", features, ...titleRow }, "compact", false, fits);
    expect([end.features_position, end.features]).toEqual(["bottom", [features[2]]]);
  });
  it("collapsed: the title row alone when the first feature does not fit beside the title", () => {
    const fits = (f: { type: string }) => f.type !== "custom:prusa-print";
    expect(
      innerTileConfig(
        { entity: "sensor.a", features, features_options: { title_row: true } },
        "collapsed",
        false,
        fits,
      ).features,
    ).toEqual([]);
  });
  it("with Features in title row off (the default), every feature goes below the title, and collapsed shows the title row alone", () => {
    const expanded = innerTileConfig({ entity: "sensor.a", features }, "expanded");
    expect([expanded.features_position, expanded.features]).toEqual(["bottom", features]);
    expect(innerTileConfig({ entity: "sensor.a", features }, "collapsed").features).toEqual([]);
  });
  it("expands when a print starts and collapses when it ends unless set, and saves only what differs", () => {
    expect(viewOptions({})).toEqual({
      card_load: "collapsed",
      print_start: "expanded",
      print_end: "collapsed",
    });
    expect(minimal({ entity: "sensor.a", views: { print_start: "expanded", print_end: "compact" } })).toEqual(
      { entity: "sensor.a", views: { print_end: "compact" } },
    );
  });
});

describe("interactions (K-11)", () => {
  it("saves only what differs from the card's defaults", () => {
    expect(
      minimal({
        entity: "sensor.a",
        tap_action: { action: "view-compact" },
        double_tap_action: { action: "view-expanded" },
        hold_action: { action: "view-cycle" },
      }),
    ).toEqual({ entity: "sensor.a", hold_action: { action: "view-cycle" } });
  });
  it("a feature's switch for a moment is saved in the feature, and leaves nothing when off (K-8)", () => {
    const own = { type: "custom:prusa-print", views: { compact: { print_end: true } } };
    const both = setCompact(own, "print_start", true);
    expect(both.views).toEqual({ compact: { print_start: true, print_end: true } });
    expect(setCompact(both, "print_start", false)).toEqual(own);
    expect(setCompact(own, "print_end", false)).toEqual({ type: "custom:prusa-print" });
    expect(own.views).toEqual({ compact: { print_end: true } });
  });
  it("the card can show its compact view through a view option or an interaction (K-8)", () => {
    const none = { entity: "sensor.a", tap_action: { action: "none" } };
    expect(showsCompact({ entity: "sensor.a" })).toBe(true);
    expect(showsCompact(none)).toBe(false);
    expect(showsCompact({ ...none, views: { print_end: "compact" } })).toBe(true);
    expect(showsCompact({ ...none, hold_action: { action: "view-cycle" } })).toBe(true);
  });
  it("the card changes views only when something can change them", () => {
    expect(viewChanges({})).toBe(true);
    const fixed = {
      views: { card_load: "expanded", print_start: "none", print_end: "none" },
      tap_action: { action: "more-info" },
      double_tap_action: { action: "none" },
    };
    expect(viewChanges(fixed)).toBe(false);
  });
});

describe("the tile card inside (K-1: features inline)", () => {
  const config = {
    entity: "sensor.a",
    features: [{ type: "custom:prusa-print" }, { type: "custom:prusa-temperatures" }],
    features_options: { title_row: true },
  };
  it("collapsed: only the feature beside the title", () =>
    expect(innerTileConfig(config, "collapsed").features).toEqual([config.features[0]]));
  it("expanded: every feature; a tap shows the compact view, a double tap the expanded view, and a hold is the tile card's", () => {
    const tile = innerTileConfig(
      { ...config, hold_action: { action: "navigate", navigation_path: "/printer" } },
      "expanded",
    );
    expect(tile.features).toHaveLength(2);
    expect(tile.tap_action).toEqual({ action: "fire-dom-event", gizmogoody_action: "view-compact" });
    expect(tile.double_tap_action).toEqual({ action: "fire-dom-event", gizmogoody_action: "view-expanded" });
    expect(tile.hold_action).toEqual({ action: "navigate", navigation_path: "/printer" });
    expect([tile.icon_tap_action, tile.icon_double_tap_action, tile.icon_hold_action]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    const icon = innerTileConfig(
      { ...config, icon_tap_action: { action: "view-cycle" }, icon_hold_action: { action: "none" } },
      "expanded",
    );
    expect([icon.icon_tap_action, icon.icon_hold_action]).toEqual([
      { action: "fire-dom-event", gizmogoody_action: "view-cycle" },
      { action: "none" },
    ]);
    expect(tile.features_position).toBe("inline");
    expect(tile.state_content).toEqual(["state", "progress", "time_remaining"]);
  });
});

describe("the progress edge (K-6: the shared progress bar)", () => {
  it("runs along the top with a track in its dimmed color, in the state's color, without text, by default", () => {
    const o = progressOf({});
    expect([o.enabled, o.path, o.track, o.color, o.text.enabled, o.text.style]).toEqual([
      true,
      "top",
      "match",
      "state",
      false,
      "outlined",
    ]);
  });
  it("shows while the printer is printing or paused, unless its visibility says otherwise", () => {
    expect(progressVisibility({ entity: "sensor.core_one_state" }, undefined)).toEqual([
      { condition: "state", entity: "sensor.core_one_state", state: ["printing", "paused"] },
    ]);
    expect(progressVisibility({ entity: "sensor.a", progress_edge: { visibility: [] } }, undefined)).toEqual(
      [],
    );
  });
  it("keeps an empty visibility, so the edge always shows", () => {
    expect(minimal({ entity: "sensor.a", progress_edge: { visibility: [] } })).toEqual({
      entity: "sensor.a",
      progress_edge: { visibility: [] },
    });
  });
  it("names a wrong option", () => {
    expect(() => checkConfig({ entity: "sensor.a", progress_edge: { path: "around" } })).toThrow(
      /progress_edge.path/,
    );
    expect(() =>
      checkConfig({ entity: "sensor.a", progress_edge: { path: "full", ends: "spoke", effect: "comet" } }),
    ).not.toThrow();
  });
  it("takes combined effects and values from entities", () => {
    expect(() =>
      checkConfig({
        entity: "sensor.a",
        progress_edge: { effect: ["halo", "flicker"], rhythm_speed: 150, thickness: "input_number.width" },
      }),
    ).not.toThrow();
    expect(() => checkConfig({ entity: "sensor.a", progress_edge: { effect: "glow" } })).toThrow(
      /Unknown progress_edge.effect: glow/,
    );
    expect(() =>
      checkConfig({ entity: "sensor.a", progress_edge: { effect: ["comet", "marquee"] } }),
    ).toThrow(/only one/);
  });
});

describe("wrong options (O-2)", () => {
  it("takes the README's example", () => {
    const example = {
      type: "custom:prusa-connect-card",
      entity: "sensor.core_one_state",
      style: { family: "core", status_bar: true },
      features_options: { style: "console" },
      progress_edge: { path: "full", text: { enabled: true } },
      features: [
        { type: "custom:prusa-print" },
        {
          type: "custom:prusa-temperatures",
          controls: [
            "tool_1_nozzle_temperature_and_target",
            "bed_temperature_and_target",
            "chamber_temperature_and_target",
            "chamber_fan",
            "presets",
            "cool_down",
          ],
        },
        { type: "custom:prusa-history", hours_to_show: 3 },
        { type: "custom:prusa-cameras", camera_view: "auto", full_width: true },
      ],
    };
    expect(() => checkConfig(example)).not.toThrow();
    expect(() => checkFeatures(example.features)).not.toThrow();
  });
  it("names the allowed values in every group", () => {
    expect(() => checkConfig({ entity: "sensor.a", badges: { connection: "yes" } })).toThrow(
      "Unknown badges.connection: yes. Use true, disconnected or false",
    );
    expect(() => checkConfig({ entity: "sensor.a", views: { print_end: "expanded" } })).toThrow(
      "Unknown views.print_end: expanded. Use none, compact or collapsed",
    );
    expect(() => checkConfig({ entity: "sensor.a", features_options: { titlerow: true } })).toThrow(
      "Unknown option: features_options.titlerow. Use title_row, last_full_width, style or enabled_color",
    );
    expect(() => checkConfig({ entity: "sensor.a", tap_action: { action: "view-compat" } })).toThrow(
      "Unknown tap_action.action: view-compat. Use view-compact, view-expanded or view-cycle, or a Home Assistant action",
    );
  });
});
