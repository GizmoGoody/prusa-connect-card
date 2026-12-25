/**
 * The Prusa Connect card's own helpers for its test pages, beside the
 * shared ones (checks.js): the card with the settings most checks use, the
 * card with its own defaults, Home Assistant's tile card in a cell of the
 * same size, and one feature on its own.
 */

/**
 * Add a Prusa Connect card to the page: without a printer style and expanded at
 * load unless the test sets them (the card's defaults are the printer's style
 * and collapsed: see the "defaults" checks, which use addDefaultCard).
 */
// Most checks have the first feature beside the title (features_options.title_row), as before the option was added
window.addCard = (title, config, options) =>
  addDefaultCard(
    title,
    {
      style: { family: "none" },
      ...config,
      views: { card_load: "expanded", ...config?.views },
      features_options: { title_row: true, ...config?.features_options },
    },
    options,
  );

/** Add a Prusa Connect card to the page, with the card's own defaults. */
window.addDefaultCard = (title, config, { height = 120, width = 420, hass } = {}) => {
  const figure = document.createElement("figure");
  figure.innerHTML = `<figcaption>${title}</figcaption>`;
  const cell = document.createElement("div");
  cell.style.cssText = `width:${width}px;height:${typeof height === "number" ? `${height}px` : height}`;
  const card = document.createElement("prusa-connect-card");
  card.setConfig({ type: "custom:prusa-connect-card", entity: "sensor.office_core_one_state", ...config });
  card.hass = hass ?? makeHass();
  cell.append(card);
  figure.append(cell);
  document.getElementById("cards").append(figure);
  return card;
};

/** Add Home Assistant's tile card (the stand-in, in its real layout) to the page, in a cell of the same size. */
window.addCoreTile = (title, config, { height = 120, width = 420, hass } = {}) => {
  const figure = document.createElement("figure");
  figure.innerHTML = `<figcaption>${title}</figcaption>`;
  const cell = document.createElement("div");
  cell.style.cssText = `width:${width}px;height:${typeof height === "number" ? `${height}px` : height}`;
  const tile = document.createElement("hui-tile-card");
  tile.setConfig({ type: "tile", entity: "sensor.office_core_one_state", ...config });
  tile.hass = hass ?? makeHass();
  cell.append(tile);
  figure.append(cell);
  document.getElementById("cards").append(figure);
  return tile;
};

/** Add one feature on its own (as in a plain tile card) to the page. */
window.addFeature = (config, { hass, entityId = "sensor.office_core_one_state" } = {}) => {
  const element = document.createElement(config.type.replace("custom:", ""));
  element.setConfig(config);
  element.hass = hass ?? makeHass();
  element.context = { entity_id: entityId };
  const cell = document.createElement("div");
  cell.style.cssText = "width:420px;margin:8px 0";
  cell.append(element);
  document.getElementById("cards").append(cell);
  return element;
};
