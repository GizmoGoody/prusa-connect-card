import { describe, expect, it } from "vitest";
import { formatShortDuration, formatShortTime, type HomeAssistant } from "@gizmogoody/card-package";

const hass = (locale: Record<string, string>) =>
  ({ locale, config: { time_zone: "UTC" } }) as unknown as HomeAssistant;

describe("short formats for State content", () => {
  it("shows a moment today as a time alone, in the profile's 12 or 24 hours", () => {
    const today = new Date();
    today.setHours(15, 4, 0, 0);
    expect(formatShortTime(hass({ language: "en", time_format: "12" }), today.toISOString())).toBe("3:04 PM");
    expect(formatShortTime(hass({ language: "en", time_format: "24" }), today.toISOString())).toBe("15:04");
  });

  it("puts a short weekday before a moment that is not today", () => {
    const later = new Date(Date.now() + 2 * 86400000);
    later.setHours(9, 30, 0, 0);
    const day = new Intl.DateTimeFormat("en", { weekday: "short" }).format(later);
    expect(formatShortTime(hass({ language: "en", time_format: "12" }), later.toISOString())).toBe(
      `${day} 9:30 AM`,
    );
  });

  it("shows minutes as hours and minutes", () => {
    const text = formatShortDuration(hass({ language: "en" }), 77);
    expect(text?.replace(/\s+/g, " ")).toMatch(/^1h 17m(in)?$/);
    expect(formatShortDuration(hass({ language: "en" }), 13.4)?.replace(/\s+/g, "")).toMatch(/^13m(in)?$/);
  });
});
