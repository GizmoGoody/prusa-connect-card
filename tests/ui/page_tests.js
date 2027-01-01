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

  test("L-4 columns: 12 px and no line between them, the feature beside the title over the second, 36 px high", async () => {
    localStorage.clear();
    const four = {
      ...config,
      features_options: { title_row: true },
      features: [
        { type: "custom:prusa-print" },
        { type: "custom:prusa-temperatures" },
        { type: "custom:prusa-movement" },
      ],
      views: { card_load: "expanded" },
    };
    // grid: as in a dashboard section
    for (const layout of [undefined, "grid"]) {
      const card = await show(four);
      if (layout) card.layout = layout;
      card.setConfig({ type: "custom:prusa-connect-card", ...four });
      await until(() => featuresShown(card).length === 3, "the features");
      const measure = () => {
        const [beside, left, right] = featuresShown(card).map((el) => el.getBoundingClientRect());
        return {
          gap: right.left - left.right,
          start: beside.left - right.left,
          end: beside.right - right.right,
          height: beside.height - 36,
        };
      };
      await until(
        () => {
          const { gap, ...off } = measure();
          return [gap - 12, ...Object.values(off)].every((px) => Math.abs(px) < 0.6);
        },
        `the columns (${layout ?? "no layout"})`,
      ).catch((err) => {
        throw new Error(`${err.message}: ${JSON.stringify(measure())}`);
      });
      const lines = featuresShown(card).filter(
        (el) => parseFloat(getComputedStyle(el).borderInlineStartWidth) > 0,
      );
      expect(!lines.length, `${lines.length} lines between the columns`);
    }
    localStorage.clear();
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

  // The printer as it is while Home Assistant cannot reach it
  const gone = (...entities) => {
    const states = { ...window.cardUi.hass().states };
    for (const entity of entities) states[entity] = { ...states[entity], state: "unavailable" };
    return states;
  };
  // Every camera unavailable: disabled keys, and the Crop menu (Home Assistant's) disabled
  const noCamera = {
    entity: "sensor.garage_xl_state",
    features: [{ type: "custom:prusa-cameras", controls: ["camera_buttons", "crop"], show: "both" }],
  };
  const camerasGone = () => gone("camera.garage_xl_camera_front", "camera.garage_xl_camera_top");
  const titleRow = {
    features_options: { title_row: true },
    features: [
      { type: "custom:prusa-print" },
      { type: "custom:prusa-temperatures" },
      { type: "custom:prusa-movement" },
    ],
  };
  const mk = "sensor.workshop_mk4s_state";
  const xl = "sensor.garage_xl_state";

  // A card on a dashboard being edited, with no feature in its compact view: a note above it. The gallery has no
  // edit mode, so it is turned on for these cards, by their name, once they are there
  const EDITED = "Edited dashboard";
  const edited = { entity: mk, name: EDITED, features: [{ type: "custom:prusa-movement" }] };
  const editCards = (count) =>
    until(
      () => {
        const cards = [...window.cardUi.stage().children].filter((card) => card.config?.name === EDITED);
        for (const card of cards) card.preview = true;
        return cards.length === count;
      },
      "the edited cards",
      60000,
    );

  // A picture of each style, printing, and of an idle printer
  gallery(() => {
    void editCards(2);
    return [
      { name: "theme", config: { ...config, style: { family: "none" } } },
      { name: "CORE", config: { ...config, style: { family: "core" } } },
      { name: "MK", config: { ...config, entity: "sensor.workshop_mk4s_state", style: { family: "mk" } } },
      {
        name: "XL, paused",
        config: { ...config, entity: "sensor.garage_xl_state", style: { family: "xl" } },
      },
      // A selected camera button, and read-outs
      { name: "theme, cameras", config: { ...cameras, style: { family: "none" } } },
      { name: "XL, cameras", config: { ...cameras, style: { family: "xl" } } },
      { name: "MINI, cameras", config: { ...cameras, style: { family: "mini" } } },
      // The feature beside the title over the second column, and an unavailable printer, on a dark and a light style
      { name: "MK, title row", config: { ...titleRow, entity: mk, style: { family: "mk" } } },
      { name: "MINI, title row", config: { ...titleRow, entity: xl, style: { family: "mini" } } },
      {
        name: "MK, unavailable",
        config: { ...config, entity: mk, style: { family: "mk" } },
        states: gone(mk),
      },
      {
        name: "MINI, unavailable",
        config: { ...config, entity: xl, style: { family: "mini" } },
        states: gone(xl),
      },
      { name: "MK, no camera", config: { ...noCamera, style: { family: "mk" } }, states: camerasGone() },
      { name: "MINI, no camera", config: { ...noCamera, style: { family: "mini" } }, states: camerasGone() },
      { name: "MK, edited", config: { ...edited, style: { family: "mk" } } },
      { name: "MINI, edited", config: { ...edited, style: { family: "mini" } } },
    ];
  });
})();
