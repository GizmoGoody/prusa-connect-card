import { describe, expect, it } from "vitest";
import { featurePlaces } from "../../src/card/layout";
import { innerTileConfig, minimal, printActions } from "../../src/card/options";

const small = { tall: false, full: false, height: 36 };

describe("featurePlaces (L-1: half width, as the xTool card places features)", () => {
  it("alternates left and right, and stretches a last feature alone in its row", () => {
    const { places } = featurePlaces([small, small, small], 12, true);
    expect(places).toEqual([
      { column: "1", row: "1", columns: 2 }, { column: "2", row: "1", columns: 2 }, { column: "1 / -1", row: "2", columns: 1 },
    ]);
  });
  it("leaves a last feature alone in one column without Last feature full width", () => {
    expect(featurePlaces([small, small, small], 12, false).places[2]).toEqual({ column: "1", row: "2", columns: 2 });
  });
  it("fills the column beside a tall feature, one feature per row", () => {
    const { places, rows } = featurePlaces([{ tall: true, full: false, height: 200 }, small, small], 12, true);
    expect(places).toEqual([
      { column: "1", row: "1 / span 2", columns: 2 }, { column: "2", row: "1", columns: 2 }, { column: "2", row: "2", columns: 2 },
    ]);
    expect(rows).toEqual(["auto", "1fr"]);
  });
  it("never leaves an empty half before a full width feature, whatever Last feature full width is (L-1)", () => {
    expect(featurePlaces([small, { tall: true, full: true, height: 200 }], 12, false).places[0]).toEqual({ column: "1 / -1", row: "1", columns: 1 });
  });
  it("gives a full width feature both columns", () => {
    expect(featurePlaces([{ tall: true, full: true, height: 200 }, small], 12, true).places[0]).toEqual({ column: "1 / -1", row: "1", columns: 1 });
  });
});

describe("options (O-1: saved without defaults)", () => {
  it("leaves out every option at its default", () => {
    expect(minimal({ entity: "sensor.a", collapsible: true, features_style: "console", connection_badge: true, expanded_at_load: false }))
      .toEqual({ entity: "sensor.a" });
  });
  it("keeps only the progress edge options that differ", () => {
    expect(minimal({ entity: "sensor.a", progress_edge: { edge: "top", thickness: 6 } })).toEqual({ entity: "sensor.a", progress_edge: { thickness: 6 } });
  });
});

describe("the compact views (K-8)", () => {
  const features = [
    { type: "custom:prusa-print", compact_when_print_starts: true },
    { type: "custom:prusa-history" },
    { type: "custom:prusa-cameras", compact_when_print_ends: true },
  ];
  it("shows only the features turned on for that event", () => {
    expect(innerTileConfig({ entity: "sensor.a", features }, "compact_start").features).toEqual([features[0]]);
    expect(innerTileConfig({ entity: "sensor.a", features }, "compact_end").features).toEqual([features[2]]);
  });
  it("puts its first feature beside the title only when that feature fits there; otherwise every feature goes below", () => {
    const fits = (f: { type: string }) => f.type !== "custom:prusa-cameras";
    expect(innerTileConfig({ entity: "sensor.a", features }, "compact_start", fits).features_position).toBe("inline");
    const end = innerTileConfig({ entity: "sensor.a", features }, "compact_end", fits);
    expect([end.features_position, end.features]).toEqual(["bottom", [features[2]]]);
  });
  it("collapsed: the title row alone when the first feature does not fit beside the title", () => {
    const fits = (f: { type: string }) => f.type !== "custom:prusa-print";
    expect(innerTileConfig({ entity: "sensor.a", features }, "collapsed", fits).features).toEqual([]);
  });
  it("expands when a print starts and collapses when it ends unless set, and saves only what differs", () => {
    expect(printActions({})).toEqual({ starts: "expand", ends: "collapse" });
    expect(minimal({ entity: "sensor.a", when_print_starts: "expand", when_print_ends: "compact" })).toEqual({ entity: "sensor.a", when_print_ends: "compact" });
  });
});

describe("the tile card inside (K-1: collapsible, features inline)", () => {
  const config = { entity: "sensor.a", features: [{ type: "custom:prusa-print" }, { type: "custom:prusa-temperatures" }] };
  it("collapsed: only the feature beside the title", () => expect(innerTileConfig(config, "collapsed").features).toEqual([config.features[0]]));
  it("expanded: every feature, and a tap toggles", () => {
    const tile = innerTileConfig(config, "expanded");
    expect(tile.features).toHaveLength(2);
    expect(tile.tap_action).toEqual({ action: "fire-dom-event", prusa_connect_card: "toggle" });
    expect(tile.features_position).toBe("inline");
    expect(tile.state_content).toEqual(["state", "progress", "time_remaining"]);
  });
});
