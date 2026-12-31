// The Prusa Connect card's page tests, in the real Home Assistant with its
// own frontend: the shared standard tests every card takes (cardUi.standard),
// then the card's own.
(() => {
  const {
    deep,
    expect,
    featuresShown,
    formOf,
    gallery,
    host,
    show,
    sleep,
    standard,
    test,
    tileEditorIn,
    tileOf,
    until,
  } = window.cardUi;
  const printing = "sensor.office_core_one_state";
  const features = [
    { type: "custom:prusa-print", views: { compact: { print_start: true, print_end: true } } },
    { type: "custom:prusa-temperatures" },
  ];
  const config = { entity: printing, features };

  standard({ config });

  test("K-1 tile: the tile card, named for the printer's device", async () => {
    const card = await show(config);
    const name = await until(
      () => textOf(tileOf(card).shadowRoot.querySelector("ha-tile-info")),
      "the tile card's name",
    );
    expect(name.includes("Office CORE One"), `the name is not the device's (${name})`);
  });

  test("K-6 progress edge: shown while the printer prints", async () => {
    const card = await show(config);
    await until(() => deep(card, ".over path.pb-fill")[0], "the progress edge");
  });

  test("K-8 views: expanded at load shows every feature, in order", async () => {
    localStorage.clear();
    const card = await show({ ...config, views: { card_load: "expanded" } });
    await until(() => featuresShown(card).length === features.length, "both features");
    localStorage.clear();
  });

  test("O-1 editor: opening it saves nothing, and its interaction menus are in the tile card's form", async () => {
    const full = { type: "custom:prusa-connect-card", ...config };
    const { editor, saved } = host(await customElements.get("prusa-connect-card").getConfigElement(), full);
    const tile = await tileEditorIn(editor);
    await sleep(500);
    expect(!saved.length, `opening the editor saved ${JSON.stringify(saved[0])}`);
    expect("card_tap_action" in formOf(tile).data, "Tap behavior is not in the tile card's form");
  });

  const textOf = (el) => el?.textContent.replace(/\s+/g, " ").trim() ?? "";

  const cameras = {
    entity: "sensor.garage_xl_state",
    features: [
      { type: "custom:prusa-cameras", controls: ["camera_buttons"], show: "both" },
      { type: "custom:prusa-movement" },
      { type: "custom:prusa-nozzles" },
    ],
  };
  test("S-2 selected key: a camera button is selected, white on its blue; the other has the card's text color", async () => {
    const card = await show({ ...cameras, views: { card_load: "expanded" } });
    const keys = await until(() => {
      const found = deep(card, "prusa-cameras").flatMap((el) => deep(el, ".key"));
      return found.length === 2 && found;
    }, "both camera buttons");
    const selected = keys.filter((key) => key.getAttribute("aria-pressed") === "true");
    expect(selected.length === 1, `${selected.length} buttons are selected`);
    const other = keys.find((key) => key !== selected[0]);
    const colorsOf = (key) =>
      [key, ...deep(key, "ha-state-icon, span")].map((el) => getComputedStyle(el).color);
    const white = colorsOf(selected[0]);
    expect(
      white.length > 2 && white.every((color) => color === "rgb(255, 255, 255)"),
      `the selected button has ${white}`,
    );
    const text = getComputedStyle(deep(card, "prusa-movement .readout, .readout")[0]).color;
    expect(
      colorsOf(other).every((color) => color === text),
      `the other button has ${colorsOf(other)}, not ${text}`,
    );
  });

  // A picture of each style, printing, and of an idle printer
  gallery(() => [
    { name: "theme", config: { ...config, style: { family: "none" } } },
    { name: "CORE", config: { ...config, style: { family: "core" } } },
    { name: "MK", config: { ...config, entity: "sensor.workshop_mk4s_state", style: { family: "mk" } } },
    { name: "XL, paused", config: { ...config, entity: "sensor.garage_xl_state", style: { family: "xl" } } },
    // A selected camera button, and read-outs
    { name: "theme, cameras", config: { ...cameras, style: { family: "none" } } },
    { name: "XL, cameras", config: { ...cameras, style: { family: "xl" } } },
    { name: "MINI, cameras", config: { ...cameras, style: { family: "mini" } } },
  ]);
})();
