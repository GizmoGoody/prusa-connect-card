/**
 * The Prusa Connect card's devices, for its test pages: printers as the
 * prusa_connect integration registers them, on one Prusa Connect server: a
 * CORE One printing, an MK4S idle, an XL with five tools paused, and a CORE
 * One with the entities a future version may offer. makeHass builds them
 * with the shared makeHassFrom.
 */
// The entities' own names, by translation key, as the integration's
// translations give them ({tool} is the tool's number)
const NAMES = {
  state: "State",
  progress: "Progress",
  time_remaining: "Time remaining",
  time_printing: "Print time",
  finish_time: "Finish time",
  job_name: "File",
  bed_temperature: "Bed temperature",
  bed_target_temperature: "Bed target temperature",
  axis_x: "X position",
  axis_y: "Y position",
  axis_z: "Z position",
  speed: "Print speed",
  pause: "Pause print",
  resume: "Resume print",
  stop: "Stop print",
  server: "Server",
  camera: "Camera {camera}",
  nozzle_temperature: "Tool {tool} nozzle temperature",
  nozzle_target_temperature: "Tool {tool} nozzle target temperature",
  material: "Tool {tool} material",
  nozzle_diameter: "Tool {tool} nozzle diameter",
  print_fan_speed: "Tool {tool} print fan speed",
  heatbreak_fan_speed: "Tool {tool} heatbreak fan speed",
  active: "Tool {tool} active",
  nozzle_high_flow: "Tool {tool} high-flow nozzle",
  nozzle_hardened: "Tool {tool} hardened nozzle",
  // Not offered by the integration yet: the names a future version may give them
  chamber_temperature: "Chamber temperature",
  chamber_target_temperature: "Chamber target temperature",
  chamber_fan: "Chamber fan",
  chamber_light: "Chamber light",
  flow: "Flow",
  home: "Home",
  disable_steppers: "Disable steppers",
  beep: "Beep",
  reset_printer: "Reset printer",
};

const TEMP = { unit_of_measurement: "°C", device_class: "temperature" };
const TARGET = (max) => ({ ...TEMP, min: 0, max, step: 1, mode: "box" });
const RPM = { unit_of_measurement: "rpm" };
const MM = { unit_of_measurement: "mm" };
const DIAGNOSTIC = [
  "nozzle_diameter",
  "print_fan_speed",
  "heatbreak_fan_speed",
  "nozzle_high_flow",
  "nozzle_hardened",
  "axis_x",
  "axis_y",
  "axis_z",
];

/** A printer's own entities: [entity_id, translation_key, state, attributes]. */
function printer(id, { state, progress, bed, bedTarget, tools, extra = [] }) {
  const list = [
    [
      `sensor.${id}_state`,
      "state",
      state,
      {
        device_class: "enum",
        options: ["idle", "busy", "ready", "printing", "paused", "finished", "stopped", "attention", "error"],
      },
    ],
    [`sensor.${id}_progress`, "progress", progress, { unit_of_measurement: "%" }],
    [
      `sensor.${id}_time_remaining`,
      "time_remaining",
      progress === "unknown" ? "unknown" : "62",
      { unit_of_measurement: "min", device_class: "duration" },
    ],
    [
      `sensor.${id}_print_time`,
      "time_printing",
      progress === "unknown" ? "unknown" : "40",
      { unit_of_measurement: "min", device_class: "duration" },
    ],
    [
      `sensor.${id}_finish_time`,
      "finish_time",
      progress === "unknown" ? "unknown" : "2026-11-19T18:20:00+00:00",
      { device_class: "timestamp" },
    ],
    [
      `sensor.${id}_job_name`,
      "job_name",
      progress === "unknown" ? "unknown" : "Fan_duct_0.4n_0.2mm_ASA_COREONE_2h05m.bgcode",
    ],
    [`sensor.${id}_bed_temperature`, "bed_temperature", bed, TEMP],
    [`number.${id}_bed_target_temperature`, "bed_target_temperature", bedTarget, TARGET(120)],
    [`sensor.${id}_x_position`, "axis_x", "125.0", MM],
    [`sensor.${id}_y_position`, "axis_y", "105.0", MM],
    [`sensor.${id}_z_position`, "axis_z", "20.2", MM],
    [
      `number.${id}_print_speed`,
      "speed",
      "100",
      { unit_of_measurement: "%", min: 20, max: 999, step: 1, mode: "box" },
    ],
    [`button.${id}_pause_print`, "pause", "unknown"],
    [`button.${id}_resume_print`, "resume", "unknown"],
    [`button.${id}_stop_print`, "stop", "unknown"],
    [`binary_sensor.${id}_connectivity`, null, "on", { device_class: "connectivity" }],
  ];
  tools.forEach(([temp, target, material, active], i) => {
    const n = i + 1,
      t = `${id}_tool_${n}`;
    list.push(
      [`sensor.${t}_nozzle_temperature`, "nozzle_temperature", temp, TEMP],
      [`number.${t}_nozzle_target_temperature`, "nozzle_target_temperature", target, TARGET(300)],
      [`sensor.${t}_material`, "material", material],
      [`sensor.${t}_nozzle_diameter`, "nozzle_diameter", "0.4", MM],
      [`sensor.${t}_print_fan_speed`, "print_fan_speed", n === 1 ? "4200" : "0", RPM],
      [`sensor.${t}_heatbreak_fan_speed`, "heatbreak_fan_speed", "6100", RPM],
      [`binary_sensor.${t}_active`, "active", active ? "on" : "off"],
      [`binary_sensor.${t}_high_flow_nozzle`, "nozzle_high_flow", n === 1 ? "on" : "off"],
      [`binary_sensor.${t}_hardened_nozzle`, "nozzle_hardened", "off"],
    );
  });
  return [...list, ...extra];
}

// The controls the integration does not offer yet, as a future version may offer them
const FUTURE = (id) => [
  [`sensor.${id}_chamber_temperature`, "chamber_temperature", "38.5", TEMP],
  [`number.${id}_chamber_target_temperature`, "chamber_target_temperature", "40", TARGET(55)],
  [
    `fan.${id}_chamber_fan`,
    "chamber_fan",
    "on",
    { preset_modes: ["auto"], preset_mode: null, percentage: 60, percentage_step: 1 },
  ],
  [
    `light.${id}_chamber_light`,
    "chamber_light",
    "on",
    { supported_color_modes: ["brightness"], brightness: 200 },
  ],
  [`number.${id}_flow`, "flow", "100", { unit_of_measurement: "%", min: 50, max: 200, step: 1, mode: "box" }],
  [`button.${id}_home`, "home", "unknown"],
  [`button.${id}_disable_steppers`, "disable_steppers", "unknown"],
  [`button.${id}_beep`, "beep", "unknown"],
  [`button.${id}_reset_printer`, "reset_printer", "unknown"],
];

const HUB = [
  ["update.prusa_connect_server", "server", "off", { installed_version: "1.4.0", latest_version: "1.4.0" }],
];
// Three printers on one Prusa Connect server, as the integration registers
// them, and a CORE One as a future version of the integration may offer it
const DEVICES = {
  dev_hub: { model: "Prusa Connect", via: null, platform: "prusa_connect", entities: HUB },
  dev_core: {
    model: "CoreOne",
    via: "dev_hub",
    platform: "prusa_connect",
    entities: [
      ...printer("office_core_one", {
        state: "printing",
        progress: "42",
        bed: "104.6",
        bedTarget: "105",
        tools: [["259.8", "260", "ASA", true]],
      }),
      [
        "camera.office_core_one_camera_chamber",
        "camera",
        "idle",
        {
          access_token: "a",
          entity_picture: "/api/camera_proxy/camera.office_core_one_camera_chamber?token=a",
        },
      ],
    ],
  },
  dev_mk4: {
    model: "MK4S",
    via: "dev_hub",
    platform: "prusa_connect",
    entities: printer("workshop_mk4s", {
      state: "idle",
      progress: "unknown",
      bed: "23.4",
      bedTarget: "0",
      tools: [["24.1", "0", "PLA", false]],
    }),
  },
  dev_xl: {
    model: "XL",
    via: "dev_hub",
    platform: "prusa_connect",
    entities: [
      ...printer("garage_xl", {
        state: "paused",
        progress: "57",
        bed: "60.2",
        bedTarget: "60",
        tools: [
          ["215.1", "215", "PLA", false],
          ["170.0", "170", "PLA", true],
          ["150.2", "170", "PETG", false],
          ["24.0", "0", "PETG", false],
          ["24.3", "0", "PLA", false],
        ],
      }),
      ["camera.garage_xl_camera_front", "camera", "idle", { access_token: "b" }],
      ["camera.garage_xl_camera_top", "camera", "idle", { access_token: "c" }],
    ],
  },
  dev_future: {
    model: "CoreOne",
    via: "dev_hub",
    platform: "prusa_connect",
    entities: printer("future_core_one", {
      state: "printing",
      progress: "42",
      bed: "104.6",
      bedTarget: "105",
      tools: [["259.8", "260", "ASA", true]],
      extra: FUTURE("future_core_one"),
    }),
  },
};

/**
 * Home Assistant's hass object with these devices. What the shared
 * makeHassFrom does not give, the card adds here: the diagnostic entities
 * (entity_category), a camera of another integration, and the names of
 * entities with a tool or camera number in them.
 */
window.makeHass = (changes = {}) => {
  const hass = makeHassFrom(DEVICES, {}, { names: NAMES });
  for (const entry of Object.values(hass.entities)) {
    const key = entry.translation_key;
    if (DIAGNOSTIC.includes(key) || !key) entry.entity_category = "diagnostic";
  }
  for (const device of Object.values(hass.devices)) device.name = device.id;
  hass.formatEntityName = (stateObj, item) => {
    const entry = hass.entities[stateObj.entity_id];
    if (item?.type === "device") return hass.devices[entry?.device_id]?.name ?? "";
    if (item?.type !== "entity") throw new Error(`formatEntityName stand-in: ${JSON.stringify(item)}`);
    const tool = stateObj.entity_id.match(/_tool_(\d+)_/)?.[1];
    const camera = stateObj.entity_id.match(/_camera_(\w+)$/)?.[1];
    if (!entry?.translation_key)
      return stateObj.attributes.device_class === "connectivity" ? "Connectivity" : "";
    return (NAMES[entry.translation_key] ?? "")
      .replace("{tool}", tool)
      .replace("{camera}", camera ? camera[0].toUpperCase() + camera.slice(1) : "");
  };
  // A camera of another integration, on no Prusa device
  hass.entities["camera.makerspace"] = {
    entity_id: "camera.makerspace",
    device_id: "dev_other",
    platform: "generic",
  };
  hass.states["camera.makerspace"] = {
    entity_id: "camera.makerspace",
    state: "idle",
    attributes: { friendly_name: "Makerspace", access_token: "d" },
    last_changed: hass.states["sensor.office_core_one_state"].last_changed,
  };
  // As before: the changes go into this hass (the shared changed() makes a new one)
  for (const [entityId, change] of Object.entries(changes)) {
    const next = typeof change === "string" ? { state: change } : change;
    hass.states[entityId] = {
      ...hass.states[entityId],
      ...next,
      attributes: { ...hass.states[entityId].attributes, ...(next.attributes ?? {}) },
    };
  }
  return hass;
};
