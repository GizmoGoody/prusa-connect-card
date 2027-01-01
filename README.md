# Prusa Connect card

A Home Assistant dashboard card for Prusa 3D printers. It is Home Assistant's own **tile card**, wrapped: the card builds a tile card for the printer's State sensor and adds to it. Everything a tile card does works the same way, with the same editor. The card layers on top:

- **The printer's colors:** the frame of its family (CORE, MINI, MK, Pro HT90 or XL) behind the card, and on the CORE Family a door whose RGB status bar lights up as the printer's does.
- **Badges** on the state icon: the active tool on a multi-tool printer, a Prusa Connect update, and whether Prusa Connect reaches the printer.
- **A progress edge** along the card while a print runs.
- **Views:** collapsed to the title row, compact or expanded, chosen with a tap, double tap or hold, and following the print: by default the card expands when a print starts and collapses when it finishes or is stopped. Either can instead show a compact view: the title row and only the features you choose for that moment, such as the camera when a print ends.
- **Prusa features**, added like any tile feature: Prusa print, Prusa temperatures, Prusa history, Prusa nozzles, Prusa movement, Prusa lights, Prusa utilities and Prusa cameras. In each feature, you choose which controls to show and in what order.

![Four cards on a dark dashboard: a CORE One printing on the theme, the same printer in the CORE style with its door, an idle MK4S and a paused XL with its active tool](docs/dashboard.png)

The card needs the [Prusa Connect (on-premise) integration](https://github.com/prusa3d/prusa-connect-homeassistant).

> [!WARNING]
> **Alpha developmental software. Use with caution.** This card exposes controls for Prusa printers, including heater targets and print controls. Check every control and entity on your printer before relying on it, and keep the manufacturer's safety procedures in place.

> [!IMPORTANT]
> **Pre-release: expect changes.** While the card is a pre-release, its design, its configuration options and its editor can all change from one release to the next. An update may need you to set a card up again.

## Controls the integration does not offer yet

The card is ready for controls that the Prusa Connect integration does not offer yet:

- the chamber temperature and its target, and the chamber fan (Off, Auto or a manual speed, as Prusa Connect sets it)
- the chamber light
- flow
- Home and Disable steppers
- Beep and Reset printer

The editor lists them as "(not offered yet)". A feature shows them as soon as the integration offers their entities, with no change to the card. If you would like these controls, please add your support to [the integration's issue #14](https://github.com/prusa3d/prusa-connect-homeassistant/issues/14).

## Installation

### Marketplace (Home Assistant 2026.11 and later)

The card needs Home Assistant 2026.1 or later. The card is published only as alpha pre-releases for now, so the Marketplace offers it once you turn on its **Pre-release** switch.

1. Go to **Settings → Marketplace**, open the menu (⋮) at the top right, and choose **Add from link**.
2. Under **GitHub link**, enter `GizmoGoody/prusa-connect-card`. If you are asked for a type, choose **Dashboard**. Select **Add**.
3. Go to **Settings → Devices & services → Marketplace**, and open the **Prusa Connect card** device. Enable its **Pre-release** entity, then turn the switch on.
4. Install the card from its page under **Settings → Marketplace**, and reload the browser.

Each new alpha then shows up as an update.

On Home Assistant 2026.10 or earlier, use HACS the same way: under **Custom repositories**, add the link with the type **Dashboard**, then turn on its pre-releases.

### Manual

1. Download `prusa-connect-card.js` from the [latest release](https://github.com/GizmoGoody/prusa-connect-card/releases) and copy it to `config/www/`.
2. In **Settings → Dashboards → ⋮ → Resources**, add `/local/prusa-connect-card.js` as a **JavaScript module**.
3. Reload the browser.

## Adding the card

Edit a dashboard, choose **Add card**, and pick **Prusa Connect**. Choose your printer: the card uses its State sensor. The card's own options are in the **Prusa Connect** section of the editor, below the tile card's options. Add features under **Features**, as on any tile card.

## Configuration

Every option of the tile card works as on a tile card, except that the card draws the icon itself (it has no `icon` or `show_entity_picture`). The card changes three of the tile card's defaults:

| Option              | Default on this card                                                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`              | the printer's name (its device's)                                                                                                                                                 |
| `state_content`     | `state`, `progress` and `time_remaining` (any of the printer's sensors can be added, such as `tool_1_material` or `job_name`, and `active_tool`: the tool in use, such as Tool 2) |
| `features_position` | `inline`                                                                                                                                                                          |

The card's own options:

| Option                                                                         | Default                                                                      | What it does                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `style.family`                                                                 | the printer's                                                                | `core` (CORE One, including the INDX), `mini`, `mk`, `ht90`, `xl`, `custom`, or `none` to follow your theme                                                                                                                                                                                                                                                                                                  |
| `style.frame`                                                                  | the family's                                                                 | The frame color, such as `"#434242"`                                                                                                                                                                                                                                                                                                                                                                         |
| `style.door`                                                                   | the family's                                                                 | The door color, such as `"#141619"`. Adds a door to any family                                                                                                                                                                                                                                                                                                                                               |
| `style.status_bar`                                                             | `true`                                                                       | The door lights up as the printer's RGB status bar does                                                                                                                                                                                                                                                                                                                                                      |
| `style.reflections`                                                            | `4242`                                                                       | The seed of the door's reflections (**Randomize reflections** in the editor)                                                                                                                                                                                                                                                                                                                                 |
| `badges.status`                                                                | `[active_tool, server_update]`                                               | The statuses the top right badge shows: the first that applies, hidden when none does. `active_tool`: the tool in use, on printers with more than one tool, during a print. `server_update`: a Prusa Connect update is available                                                                                                                                                                             |
| `badges.connection`                                                            | `true`                                                                       | `true` (Show): the bottom right badge, blue while Prusa Connect reaches the printer, gray and crossed out while not connected. `disconnected` (Show only when not connected): only while Prusa Connect does not reach the printer, or the printer is unavailable. `false` (Hide): never shown                                                                                                                |
| `features_options.title_row`                                                   | `false`                                                                      | With `features_position: inline`: the first feature sits beside the title when it fits there, also when collapsed. Off, every feature sits below the title in two columns                                                                                                                                                                                                                                    |
| `features_options.last_full_width`                                             | `true`                                                                       | With `features_position: inline`: a last feature alone in its row stretches across both columns (a feature left alone before a full-width feature always does)                                                                                                                                                                                                                                               |
| `features_options.style`                                                       | `console`                                                                    | `match`, `flat` or `console`                                                                                                                                                                                                                                                                                                                                                                                 |
| `features_options.enabled_color`                                               | `info`                                                                       | The color of buttons that are on, and of sliders. Icons and text on a button that is on are white, and its color is made darker only as far as they need; on a yellow, orange or pale color they are dark                                                                                                                                                                                                    |
| `progress_edge.enabled`                                                        | `true`                                                                       | The progress edge, the same progress bar as the border card's                                                                                                                                                                                                                                                                                                                                                |
| `progress_edge.path`                                                           | `top`                                                                        | `full` (the whole border), `top`, `right`, `bottom`, `left`, or `custom` (between `start` and `end`)                                                                                                                                                                                                                                                                                                         |
| `progress_edge.start_at`                                                       | `top`                                                                        | With `path: full`: the side whose middle the bar starts from                                                                                                                                                                                                                                                                                                                                                 |
| `progress_edge.start`, `progress_edge.end`                                     | `0`, `360`                                                                   | With `path: custom`: the angles, in degrees clockwise from the top's middle                                                                                                                                                                                                                                                                                                                                  |
| `progress_edge.starts_at`, `progress_edge.ends_at`                             | `0`, `100`                                                                   | Along one side: where the bar starts and ends, in % of the side, the way it grows                                                                                                                                                                                                                                                                                                                            |
| `progress_edge.thickness`                                                      | `4`                                                                          | 0 to 50 px                                                                                                                                                                                                                                                                                                                                                                                                   |
| `progress_edge.direction`                                                      | `clockwise`                                                                  | `clockwise` or `counterclockwise`                                                                                                                                                                                                                                                                                                                                                                            |
| `progress_edge.ends`                                                           | `straight`                                                                   | `straight`, `round`, or `spoke` (pointing at the card's center; with `full` and `custom`)                                                                                                                                                                                                                                                                                                                    |
| `progress_edge.color`                                                          | `state`                                                                      | `state` (the state icon's color), `thresholds`, or any color                                                                                                                                                                                                                                                                                                                                                 |
| `progress_edge.thresholds`                                                     | `[{below: 20, color: error}, {below: 60, color: warning}, {color: success}]` | With `color: thresholds`: the color of the range the progress is in, lowest first                                                                                                                                                                                                                                                                                                                            |
| `progress_edge.track`                                                          | `match`                                                                      | The unfilled part: `none`, `match` (the bar's color, dimmed), or `custom` (`track_color`, dimmed)                                                                                                                                                                                                                                                                                                            |
| `progress_edge.track_color`                                                    |                                                                              | The track color when `track` is `custom`                                                                                                                                                                                                                                                                                                                                                                     |
| `progress_edge.effect`                                                         | none                                                                         | One effect, or a list with at most one of each kind (see [Effects](#effects))                                                                                                                                                                                                                                                                                                                                |
| `progress_edge.rhythm_speed`, `progress_edge.travel_speed`                     | `100`                                                                        | How fast the rhythm and the travel run, in % of their normal speed (above 0)                                                                                                                                                                                                                                                                                                                                 |
| `progress_edge.text.enabled`                                                   | `false`                                                                      | The text over the card, just inside its edge by the bar: at the bar's start until it fits inside the filled part, then just short of the fill's tip                                                                                                                                                                                                                                                          |
| `progress_edge.text.style`                                                     | `outlined`                                                                   | `outlined`, `filled` or `plain`                                                                                                                                                                                                                                                                                                                                                                              |
| `progress_edge.text.content`                                                   | `[value]`                                                                    | The items the text shows, in this order: `value` (the progress in %) and `remaining` (the time remaining). Along the top or bottom edge they sit in one row; along the left or right side they stack, lined up against that side                                                                                                                                                                             |
| `progress_edge.text.color`                                                     | `bar`                                                                        | `bar` (the bar's color) or any color                                                                                                                                                                                                                                                                                                                                                                         |
| `progress_edge.visibility`                                                     | while printing or paused                                                     | Home Assistant's visibility conditions, as in a card's Visibility tab: the bar shows only while they are met. `[]`: always. While the dashboard is edited, and in the editor's preview, the bar always shows, as Home Assistant shows a hidden card; a printer with no print shows a sample print at 75%                                                                                                     |
| `views`                                                                        | `card_load: collapsed`, `print_start: expanded`, `print_end: collapsed`      | `card_load`: the view the first time the card loads in a browser (`collapsed`, `compact` or `expanded`); after that it loads in the view it was left in, and follows a print that started or ended since. `print_start`: `none`, `compact` or `expanded`. `print_end` (a print finishes or is stopped): `none`, `compact` or `collapsed`. While the printer is unavailable or unknown, the card is collapsed |
| `tap_action`                                                                   | `action: view-compact`                                                       | As on the tile card, plus the card's actions: `view-compact` (the compact view; from it, collapsed), `view-expanded` (every feature; from it, collapsed) and `view-cycle` (collapsed, compact, expanded)                                                                                                                                                                                                     |
| `double_tap_action`                                                            | `action: view-expanded`                                                      | The same                                                                                                                                                                                                                                                                                                                                                                                                     |
| `hold_action`, `icon_tap_action`, `icon_double_tap_action`, `icon_hold_action` | as on the tile card                                                          | The same                                                                                                                                                                                                                                                                                                                                                                                                     |

### Effects

The progress edge's effects combine, at most one of each kind. In the editor, they are under **Effects**.

| Kind   | Effects                                                                                                                                                                                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Glow   | `halo`: soft light spreads from the edge, inside and out                                                                                                                                                                                                       |
| Color  | `rainbow`: the color cycles through the rainbow                                                                                                                                                                                                                |
| Rhythm | `breathe` (slowly fades out and back in) or `flicker` (stutters like a neon sign); the glow follows, the track does not. `rhythm_speed` sets how fast                                                                                                          |
| Travel | `shimmer` (soft sheens drift both ways), `comet` (a white head with a fading tail), `marquee` (lights blink in turn, like a theater sign) or `pinwheel` (spokes from the card's center sweep around); along the filled part only. `travel_speed` sets how fast |

```yaml
progress_edge:
  effect:
    - halo
    - flicker
  rhythm_speed: 150
```

### Values from entities

Each of the progress edge's numbers and colors can be an entity ID instead of a value: `thickness`, `starts_at`, `ends_at`, `start`, `end`, `rhythm_speed`, `travel_speed`, `color`, `track_color`, `text.color` and the colors in `thresholds`. The entity's state is then the value, and the card follows it. A number needs a state that is a number, such as an `input_number`'s; a color needs a state that is a color, such as an `input_text` set to `red` or `#ff9800`.

In the editor, each of these fields has a **Value** or **Entity** toggle. **Entity** lists only the entities whose state fits.

### Features

| Feature            | Controls (defaults in bold)                                                                                                                                                                                                     | Options                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prusa print        | **`pause_resume`**, `pause`, `resume`, **`stop`**, **`progress`**, **`time_remaining`**, `time_printing`, `finish_time`, `job_name`                                                                                             | `show`, `ask_before_stopping`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Prusa temperatures | **`tool_N_nozzle_temperature_and_target`**, `tool_N_nozzle_temperature`, `tool_N_nozzle_target_temperature`, the same for `bed` and `chamber`, **`chamber_fan`**, **`presets`**, **`cool_down`**                                | `show`, `animate_fan`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Prusa history      | `entities`: any of the printer's entities (its state and each heater's reading and target by default). Those with a unit are lines; the others are bars, which Home Assistant always draws above the graph, over the same hours | `rows` (the height in dashboard rows, as a card's Layout tab counts them; 5 by default), the history graph card's `hours_to_show`, `expand_legend`, `min_y_axis`, `max_y_axis`, `fit_y_data`; `colors` (a color for each heater, such as `bed_temperature: green`; its target is the same color, dimmed, and the heater's field in Prusa temperatures uses them too); `full_width`                                                                                                                                                                                       |
| Prusa nozzles      | per tool: **`material`**, **`nozzle_diameter`**, `nozzle_high_flow`, `nozzle_hardened`, **`active`**, **`print_fan_speed`**, `heatbreak_fan_speed`                                                                              | `show`, `animate_fan`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Prusa movement     | **`speed`**, **`flow`**, **`axis_z`**, **`axis_x`**, **`axis_y`**, `home`, `disable_steppers`                                                                                                                                   | `show`, `only_z_while_printing`, `units`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Prusa lights       | `chamber_light`, `chamber_light_brightness`                                                                                                                                                                                     | `off_at_minimum`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Prusa utilities    | `beep`, `reset_printer`                                                                                                                                                                                                         | `show`, `ask_before_resetting`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Prusa cameras      | **`camera_buttons`**, `camera_toggle`, **`crop`** (a selector of the crop presets, and Custom: tap two opposite corners of the crop area)                                                                                       | `cameras` (any camera entities; the printer's own by default), `crops` (each camera's Top and Bottom calibration, which give Bed, Print and Nozzle, and its crop presets, set up in the feature's editor), `print_margin` (how far above the print Print and Nozzle show, in mm; 10 by default), `camera_view`, `keep_aspect_ratio` (on by default; off, the picture takes each crop's shape, from square to 21:9), `tap_action` (what a tap on the picture does, as on Home Assistant's picture cards; more info by default), `show`, `show_last_updated`, `full_width` |

`show` is `icons` (the default), `names`, or `both`. Every feature, Home Assistant's own included, also takes `views: { compact: { print_start: true, print_end: true } }` (each off by default): shown in the compact view while a print is under way (`print_start`) or while none is (`print_end`). In the editor, these switches are in the card's **Views** section, in two lists with every feature by its name.

### A heater and its target

`tool_N_nozzle_temperature_and_target` (and the same for `bed` and `chamber`) is one field for a heater:

- **The numbers:** the reading over the target, or over Off, without units. The target goes on top only while it is more than 3° above the reading. At its target (within 2°), the reading shows alone and larger.
- **The arrow:** while the heater heats or cools, a red or blue arrow sits over its icon.
- **Tap** to type a target. **Press and slide** to change it: the target then shows alone, and a heater that is off starts from its reading. **Hold** to turn the heater off, and hold again for the target it had.
- **Colors:** the heater's colors in Prusa history (Prusa Connect's palette unless you set `colors` there).

### Layout

The features sit in two columns below the title, as on the tile card. With `features_position: inline` (the default), the card takes the full width of its section and cannot be made narrower; with `bottom`, or `vertical: true`, its width is the tile card's. Two features side by side always fill the same height: the shorter one wraps its buttons onto as many lines as the other has, or its buttons grow taller to fill.

### Example

```yaml
type: custom:prusa-connect-card
entity: sensor.core_one_state
style:
  family: core
  status_bar: true
features_options:
  style: console
progress_edge:
  path: full
  text:
    enabled: true
features:
  - type: custom:prusa-print
  - type: custom:prusa-temperatures
    controls:
      - tool_1_nozzle_temperature_and_target
      - bed_temperature_and_target
      - chamber_temperature_and_target
      - chamber_fan
      - presets
      - cool_down
  - type: custom:prusa-history
    hours_to_show: 3
  - type: custom:prusa-cameras
    camera_view: auto
    full_width: true
```

## Development

The card is written in TypeScript with [Lit](https://lit.dev) and built into one file with Rollup:

- `src/prusa-connect-card.ts` registers the card, its features and its editors, and prints the console badge, from the shared [card package](https://github.com/GizmoGoody/gizmogoody-card-package).
- `src/printer/`: the printer's entities, controls, families and history colors.
- `src/features/`: the tile features.
- `src/card/`: the card that wraps the tile card.
- `src/editor/`: the card and feature editors.

```sh
npm install
npm run build        # dist/prusa-connect-card.js
npm run typecheck
npm test             # unit tests (tests/unit)
npm run test:browser # browser tests (tests/browser), on the built card
```

The browser tests load the card in a headless browser, with stand-ins for the parts of Home Assistant's frontend it uses (a CORE One, an MK4S, a five-tool XL and a CORE One with the controls the integration does not offer yet). They need Python and Chrome, Chromium or Edge. [tests/SPEC.md](tests/SPEC.md) lists the behaviors they check.

The real Home Assistant tests (tests/ui) run on GitHub Actions only: the newest Home Assistant, with a stand-in for the Prusa Connect integration and its printers. The basic test runs on every push and once a week; start the detailed one from the Actions tab (Real Home Assistant, Run workflow).

GitHub Actions runs every check on each push. Pushing a tag such as `v0.1.0-alpha.21` publishes that alpha pre-release, with every commit since the alpha before as its notes.

## License

MIT. See [LICENSE](LICENSE).
