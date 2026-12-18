# Prusa Connect Card: behavior spec

The tests check the card against this list. It comes from the decisions in the mockup rounds, your feedback from testing in Home Assistant, and what the card does today.

Every behavior has an ID. Each check is named by that ID, or by the subject it shares with neighboring checks (for example, "crop").

The tests are in two places:
- **Browser pages, `tests/browser/*.html`:**
  - They load the built card, with stand-ins for the parts of the Home Assistant frontend that it uses.
  - To run them, build the card, then run `python tests/browser/run.py [card.js]`.
- **Unit tests, `tests/unit/*.test.ts`:**
  - They check the parts of the card that need no page.
  - To run them: `npm test`.

## The card
| ID | Behavior | Checked in |
| --- | --- | --- |
| K-1 | The card is Home Assistant's tile card, wrapped. It uses the printer's device name, shows state, progress and time remaining, and places its features inline. | card.html "tile", unit "the tile card inside" |
| K-2 | Each gesture (a tap, double tap or hold, on the card or its icon) does its action, as the tile card's tap_action and the others, with the card's actions added: view-compact, view-expanded and view-cycle (collapsed, compact, expanded). Showing the view already shown collapses the card. By default a tap shows the compact view and a double tap the expanded view; the other gestures are the tile card's. The compact view shows the features turned on for a print start while a print is under way, for a print end otherwise. Collapsed, the card shows the title row, with the first feature beside the title when Features in title row is on and that feature fits there. A gesture between the features does nothing. While the printer is unavailable or unknown, the card is collapsed whatever its view, and no gesture changes the view; back, it shows its view again. | card.html "collapse", "gestures", "unavailable", unit "gestures" |
| K-3 | The card follows the print job, as views.print_start (none, compact, expanded; expanded unless set) and views.print_end (none, compact, collapsed; collapsed unless set) say. A print is under way from printing until finished, stopped, idle or ready; it ends when it finishes or is stopped. Attention, busy, an error or no connection can come during a print or outside one, so they change nothing: printing after a prompt while idle is a start, and printing again after attention during a print is not. The card loads in the view it was left in (views.card_load the first time in a browser, and always when nothing can change the view), and follows a print that started or ended since: whether a print was under way is remembered with the view, also by the preview, with the print's elapsed print time, so a print that ended and a new one that started while no card saw them is told apart by the lower elapsed time. | card.html "job", "reload", "views", unit "compact views" |
| K-8 | Compact shows the title row and only the features that have Show when a print starts (or ends) turned on, two switches under Compact view in each feature's editor, saved as the feature's views.compact.print_start and print_end and off for a new feature. With none turned on, only the title row shows. | card.html "compact", editor.html "feature editor", unit "compact views" |
| K-9 | In every view the features keep their configured order. With features_options.title_row off (the default), the title row shows only the title and every feature sits below it in the card's two columns; collapsed, the card shows the title row alone. With it on, the first of them sits beside the title only when it fits at half width in one row: never Prusa cameras or Prusa history, nor Prusa nozzles with more than one tool. When it does not fit, the place beside the title stays empty and every feature goes below the title, in the card's two columns. Each change of view makes the features anew, since Home Assistant keeps a feature's element by its place. | card.html "views", "title row", unit "compact views" |
| K-4 | Every sensor of the printer is an attribute that State content can show, and so is active_tool: the tool in use, as Tool N. The state's icon moves and takes the state's color. Each is short for the title row: the finish time as a time alone in the profile's time format (a short weekday before it when not today), a duration in hours and minutes (1h 17m), and the file without its .gcode or .bgcode extension. | card.html "tile", unit "short formats" |
| K-5 | The connection badge (badges.connection) is at the bottom right: connected, disconnected or unavailable. The status badge (badges.status) is at the top right: the first of the statuses chosen that applies (the active tool on a printer with more than one tool during a print, or a server update), hidden when none does. Every status is offered for every printer. | card.html "badges" |
| K-6 | The progress edge is the shared progress bar (@gizmogoody/progress-border): along the top by default, or the full border (from the middle of the side chosen), another side (trimmed by Starts at and Ends at), or between two angles. By default it shows while the printer is printing or paused, through Home Assistant's own visibility conditions (its conditional card checks them; the editor uses Home Assistant's conditions editor); with no conditions it always shows. Its color is the state's (as the state's icon), a color chosen in Home Assistant's color picker, or Thresholds (red below 20%, amber below 60%, green above by default, each range's color and upper limit editable). Its track is the bar's color dimmed by default. Its text, off by default, sits over the card 4 px inside the card's edge by the bar: at the bar's start until it fits inside the filled part, then 4 px short of the fill's tip, moving with it; outlined by default, or filled or plain; {value} and {remaining} filled in. It never changes the card's size. | card.html "progress edge", editor.html "progress edge", card.test.ts |
| K-10 | The recommended size is the full section width (12 columns), with a height that fits the content. | card.html "size" |
| K-7 | A new card starts with a printer, Prusa print and Prusa temperatures. | card.html "stub" |
| B-1 | The console badge is GizmoGoody's card-badge: 🖨️ Prusa Connect Card, its version and the repository link. | feedback.html |
| B-2 | Badges are the xTool card's size: an 18 px circle with a 12 px icon. Never smaller. | feedback.html |

## Style
| ID | Behavior | Checked in |
| --- | --- | --- |
| Y-1 | There is one style per PrusaSlicer wizard family: core (which includes the INDX), mini, mk and xl. The Pro HT90 has its own style, ht90, in the grays of Prusa Connect's drawing of it. There are also custom and none. Only the CORE family has a door. A door color adds a door to any family. | card.html "style", unit "styles" |
| Y-2 | The RGB status bar is on by default. It is blue while printing and green when finished. It pulses yellow when paused or needing attention, and red on an error. | card.html "status bar", unit "styles" |
| Y-3 | Wrong options are refused with a message, for example an unknown family. `style` must be a set of options. | card.html "options", editor.html "options" |

## Layout and spacing
| ID | Behavior | Checked in |
| --- | --- | --- |
| L-1 | Features are half width, placed as in the xTool card. Exceptions: a feature with Full width, and a feature alone in its row when Last feature full width is on. A feature that shows nothing takes no place. A feature left alone in its row by a full-width feature after it takes both columns, whatever Last feature full width is. | unit "featurePlaces" |
| L-2 | Full width is on by default for the camera and off for the history. | feedback.html |
| L-3 | Heater cells fill the feature: as many to a row as fit (two in a half-width column), spread evenly over the rows, and the last row's cells widen to fill it, so no row has an empty end. | features.html "temperatures" |
| L-4 | Spacing follows the tile card (56 / 36 / 12), plus xTool's margin under the title row. It is the same collapsed and expanded. | real Home Assistant |
| L-5 | Corners follow the theme, so a pill-shaped theme stays pill-shaped. A container's radius matches its children's. | real Home Assistant |
| L-6 | Two features side by side fill the same height, whatever they are: the one of fewer lines takes as many lines as the other has. Its one row of keys or fields wraps onto them (Presets over Cool down beside two heaters); otherwise its rows and keys grow to fill. A slider stays on its line. | feedback.html |

## Features
| ID | Behavior | Checked in |
| --- | --- | --- |
| N-1 | Feature names are "Prusa" and one word, in sentence case. | feedback.html |
| S-1 | Show is set to Icons by default in every feature. With Icons, a value that is not known shows only its icon, never "Unknown". | feedback.html, features.html "print, idle" |
| U-1 | Fan speeds and the nozzle diameter show no unit. | feedback.html |
| U-2 | Positions show mm only when Units is on, which it is not by default. | feedback.html |
| R-1 | Pause or resume is one key. Stop asks first. Keys that cannot be used now are disabled. | features.html "print" |
| H-1 | A heater and its target are one control: the reading and the target (or OFF), and the temperature sensor's icon. | features.html "temperatures", feedback.html |
| H-2 | Heaters are marked as Prusa Connect does: heating (an up arrow, pulsing), cooling (a down arrow), at temperature, off. | unit "heaterState" |
| H-3 | Tap a heater to type a target. Press and slide to change it, with a dead zone and growing speed. Hold to turn that heater off, and hold again to restore its target. | features.html "temperatures, hold" |
| H-4 | A heater's icon, reading and target are centered in its cell; the reading and the target are centered on each other. | feedback.html |
| H-5 | Chamber controls show once the integration offers them. | features.html "temperatures, future" |
| H-6 | The reading is on top. The target goes on top once it is more than 3° above the reading, and back under once it is within 1°, so a reading that wavers near its target does not swap them. Off is always under the reading. While it heats or cools, an arrow sits over the heater's icon: red heating, blue cooling, larger than the icon and outlined so it stands off it. | feedback.html |
| H-7 | A heater's field is in its history colors: the reading in the heater's color, the target dimmed. They are the colors given in the card's Prusa history feature, or else Prusa Connect's palette. | feedback.html |
| H-8 | A heater's field shows the numbers alone (the units are implied). The reading is never shrunk or cut short (no ...). | feedback.html |
| H-9 | At its target (within 2°, until it is more than 3° off), a heater shows its reading alone, larger, as the field has room for. A tap brings the target back to type in. While a target slides, it shows alone, as large; a heater that is off slides from its reading, not from 0. | feedback.html |
| P-1 | Presets (Prusa Connect's) set every nozzle and the bed, never the chamber. | feedback.html |
| P-2 | Cool down turns every heater off, the chamber included. | feedback.html |
| F-1 | The chamber fan has Off, A and Manual, as Prusa Connect sets it. Manual returns to the last manual speed. | feedback.html |
| F-2 | A fan's icon turns while it runs (animate_fan, on by default). | feedback.html |
| M-1 | Movement shows only Z while printing (only_z_while_printing, on by default). | features.html "movement" |
| Z-1 | Nozzles has one row per tool. | features.html "nozzles" |
| G-1 | History is Home Assistant's own history graph card, in Prusa Connect's palette. Each target is its reading's color, dimmed. | features.html "history", unit "history" |
| G-2 | History legend names are short: Nozzle, Nozzle 2, Bed, Chamber, each with "target" after a target. | features.html "history", unit "history" |
| G-3 | The chart fills the feature, which has a set height. Home Assistant's graph is attached only once the card has placed the feature, so the chart is first drawn at its final width (Height, in dashboard rows as the Layout tab counts them: 5 unless set) (a minimum alone leaves the chart 0 px tall). Home Assistant fits the legend. | features.html "history", card.html "history placed" |
| G-4 | The history's editor has the history graph card's own fields, except Logarithmic scale. Hours to show takes any number from 0 (such as 0.25), and can be left empty (an hour). Zoom and pan are the graph's own (pinch or scroll, and drag). | feedback.html |
| G-5 | Colors: a color for each heater, chosen as Home Assistant's own editor chooses a line's color. The target is the same color, dimmed. | feedback.html |
| G-6 | The history shows any of the printer's entities, in one list (its state and each heater's reading and target by default), and the editor lists every one shown, to reorder or remove, in the same dropdown as the other features' controls. Entities without a unit are Home Assistant's own bars, always above the graph, on the same hours and axis; the editor does not claim the list orders them. A heater keeps its short name and color. The feature grows by each bar, so the graph keeps its height. | features.html "history, entities" |
| C-1 | Cameras shows any camera entity. The default is the printer's own. | features.html "cameras" |
| C-1a | A tap on the picture does the feature's `tap_action`, set with Home Assistant's action selector and done through its action handling, for the camera shown; unset, it opens the camera's more info, as Home Assistant's picture cards do. | features.html "cameras, tap" |
| C-2 | In the editor, every crop area is marked by taps at its left, right, top and bottom edges, in any order (four at most), each shown as it is tapped, then Done; its sides pass through the outermost taps. (A camera sees the bed at an angle, so the bed is not a rectangle in the view.) On the card, Custom in the Crop selector asks for two opposite corners of the crop area, each shown as it is tapped; the second shows the crop. The picture is uncropped while marking. Choosing anything else while marking goes back to it. Once marked, the custom crop is kept: choosing Custom again later shows it, and choosing Custom while it is already chosen marks a new one. There is no separate Custom crop button. Each camera's crop is kept in the browser through page reloads: the custom crop, whether Custom is chosen, and the preset chosen. | features.html "crop", feedback.html |
| C-3 | Once a crop is set, it is not asked for again, and Crop stays on Custom until something else is chosen. As in the xTool card, the picture fills its box (cover); a crop only zooms it, the same both ways, so neither the box nor the picture ever changes shape. | features.html "crop", feedback.html |
| C-4 | With a preset chosen, it shows (Uncropped: the whole picture), in the same box. | features.html "crop", feedback.html |
| C-4a | Keep camera aspect ratio (`keep_aspect_ratio`, on by default): on, the picture's box keeps the camera's shape whatever the crop; off, it takes the crop's shape, no taller than square and no wider than 21:9 (or the camera's own beyond them), and the crop fills it; uncropped, the camera's shape. The editor draws presets as they show. | features.html "crop shape" |
| C-5 | The Crop key is Home Assistant's select menu, the one its select feature shows (as the xTool card's Crop), styled as that feature, words only whatever Show is, and in a half-width cell of its own (the whole row when it is the only control): Uncropped, Bed, Print and Nozzle once the camera is calibrated (C-7), then those made in the editor, then Custom (C-2), the one in use shown. | features.html "crop presets" |
| C-6 | The cameras feature's editor sets up presets for each of its cameras, on the camera's whole view, as in C-2: Calibrate top and Calibrate bottom (C-7) each save a crop area with the printer's Z height (shown while marking; not saved while it is not known); any other crop area asks for its name (not one already used), then adds the preset. Each saved crop area is drawn on the view in one color, labeled in small capitals inside its top edge (TOP, BOTTOM or the preset's name): Top and Bottom as marked, and each preset as the area that shows, widened or heightened to the view's shape. Top, Bottom and each preset are listed, with the margin above the print (C-7) below Top and Bottom; a preset's name can be changed, and each has Delete. They are saved in the feature's `crops`: a list with one entry per camera (`camera`; `top` and `bottom` with `left`, `top`, `width`, `height` and `z`; `presets` with `name`, `left`, `top`, `width` and `height`), in percentages of the view and mm. | features.html "crop setup" |
| C-7 | Top and Bottom follow what moves in Z, by the printer's model. Where the bed moves (CORE One, XL): Top is the bed raised to the nozzle, Bottom the bed lowered; Bed is the bed at the Z height now, between them; Print runs from it up to Top, and the margin above; Nozzle is only Top and the margin above (fixed in the view, since the nozzle does not move in Z). Where the print head moves (MK, MINI, HT90): Bottom is the bed across its travel, Top where the nozzle reaches with the head raised; Bed is Bottom; Print runs from it up to the height at the Z height now, and the margin above; Nozzle is only that height and the margin above. The margin is the feature's `print_margin` (mm, 10 unless set), turned into the view by the same proportion. | features.html "crop presets" |
| E-1 | Controls the integration does not offer yet are listed as not offered yet. The editor links to issue #14 and asks people to add their support. | features.html "feature editor" |
| E-2 | A feature changed in the card's YAML while its editor is open shows the change when the visual editor comes back, and the change is kept. | editor.html "feature editor" |

## Editor
| ID | Behavior | Checked in |
| --- | --- | --- |
| T-ED-1 | No editor form is ever without a schema. | editor.html "editor" |
| T-ED-2 | The printer is chosen as a device of the integration. | editor.html "printer" |
| T-ED-3 | The tile card's own editor is used, without the entity, icon and picture options. | editor.html "tile editor" |
| T-ED-3b | The tile card's Interactions holds the card's menu for each gesture (Compact view, Expanded view, Cycle through the views, Home Assistant action), in place of the tile card's action menus: Tap behavior and Double tap behavior shown, the others under Add interaction, as the tile card has them. Each menu has help for the option chosen and no clear button. Under Home Assistant action, Home Assistant's own action picker for that gesture shows below it; left at its default, it saves Home Assistant's default action, not the card's. Every menu the card owns has help for the option chosen. The Prusa section shows the integration's icon. | editor.html "interactions", "options" |
| O-1 | Options at their defaults are not saved. | editor.html "editor", unit "options" |
