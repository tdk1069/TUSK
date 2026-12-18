# MUD World Builder Pro v9

A browser-based world and area builder for LPC-style MUDs (MudOS / FluffOS).
Design rooms visually, populate them with objects and monsters, and export a complete, ready-to-compile LPC area.

Everything runs client-side: **no server, no build step, no internet connection and no third-party libraries.**

---

## ✨ Features

### 🗺️ Visual Map Editor
- Grid-based map with pan, zoom (towards the mouse) and drag-to-rearrange rooms
- Dig with the compass, **arrow keys or the numpad** (PgUp/PgDn for up/down)
- **Shift+dig** creates a copy of the current room (descriptions, details, contents, features)
- **Level picker** (◀ Level ▶ or `[` / `]`) to view any Z-level; the level below is shown as faint outlines
- **Double-click** empty space to create a room; **Shift-drag** from one room to another to link them
- Room names drawn on the map, hover tooltips listing exits
- Indicators: start room, monsters, objects, details, up/down exits, doors (red = locked), one-way exits, custom exits

### 🚪 Exits
- Exit names are **stored**, not guessed from map position — rearranging the map never changes them
- Add exits to any room on any level, with **custom directions** (`enter`, `climb`, `portal`…)
- **One-way exits** (leave the return direction empty)
- Edit or remove any exit from the Room tab
- Doors with open/closed/locked state, keys, concealment and custom messages

### 🏠 Rooms
- Name, description, terrain, path, light / night light, combat modifier, ceiling height
- Details & senses (`set_items`, `set_listen`, `set_smell`, `set_search`)
- Atmospheric messages, fishing spots, stables
- File comments, and an optional fixed file name
- Copy / paste room properties (Ctrl+C / Ctrl+V)
- **Description variations** — `DAYCHANGE`, `SEASONCHANGE`, `ALIGNCHANGE`, `CLASSCHANGE`, `RACECHANGE` (`comdesc.h`) in room descriptions, details, monster and object descriptions, with a live "as a player sees it" preview; light that changes with time of day

### 🧱 Objects & 👹 Monsters
- Global, searchable libraries with usage counts and one-click duplicate
- Objects: simple, key, weapon, armour, clothing, container/bag
- Monsters: race, class, gender, level, alignment, inventory, class skills, combat mechanics (editable), chatter, mounts
- **Conversation trees** (`set_talk`) edited inside the monster editor; talkers export with `inherit TALKER;` and `set_pre_talk_fun((: set_up_talk :));`
- Deleting a library entry asks first and cleans up every reference to it

### 💾 Safety
- **Autosave** to the browser after every change; your last session is restored on reload
- **Undo / redo** (Ctrl+Z / Ctrl+Y) for everything, including deletions
- Cancel in any dialog really cancels (Esc works too)
- Warning before closing the tab with unsaved changes
- Bad or empty project files are rejected without touching your current work

### 🧾 LPC Export
- **LPC tab** shows the generated code for any room, object or monster as you edit
- **Check Area** lists likely mistakes before export: placeholder names, duplicate exits or door IDs, unreachable rooms, keys that are never placed, unused monsters…
- All text is escaped, so quotes and backslashes in descriptions compile correctly
- File names are unique and **stable**: deleting or renaming one room never renames other rooms' files
- Doors, bags and keys always agree on the key ID

---

## 🚀 Getting Started

Open `index.html` in a modern browser. That's it — it works straight from disk, offline.

Press **?** at any time for the keyboard shortcuts.

## 🤖 Drafting an Area with an AI Agent

`AGENT_JSON_FORMAT.md` tells an AI agent exactly how to write a project file this tool can import.
Give it to the agent along with a description of the area you want, then load the JSON it produces with **File → Load Project (JSON)**, run **Check Area**, and polish it in the editor.
`examples/old_mill.json` is the small example area from that guide, ready to load.

## 🧭 Basic Usage

1. **Dig rooms** with the arrow keys or the compass
2. **Click a room** to select it; **double-click** (or press Enter) to rename it
3. Edit the room in the **Room** tab
4. Build objects in **Obj** and monsters in **Mon**, then place them in rooms
5. Look at the generated code in **LPC**
6. In **File**: set the export settings, run **Check Area**, then **Export .zip**
7. **Save Project (JSON)** (Ctrl+S) to keep a portable copy

## ⚙️ LPC Export Settings

| Setting    | Description                                         |
| ---------- | --------------------------------------------------- |
| Area Name  | Folder name inside the ZIP (made filename-safe)     |
| Base Path  | Absolute LPC path (e.g. `/d/domain/area/`)          |
| Base Level | `BASE_LEVEL`; monsters and objects are relative to it |

## 📁 Export Structure

```
area_name/
├── include/include.h
├── rooms/*.c
├── obj/*.c
├── mon/*.c
└── docs/
    ├── map.txt      (ASCII map of every level)
    └── stats.txt
```

## 🛠️ Source Layout

```
index.html        markup
css/style.css     styles
js/constants.js   mudlib vocabulary: races, classes & skills, item types, directions
js/util.js        escaping, helpers, zip writer
js/macros.js      description variations (COMBINE / DAYCHANGE etc.)
js/state.js       data model, migrations of older save files, undo/redo, autosave
js/lpc.js         LPC code generation, validation, export
js/map.js         canvas map, mouse & keyboard
js/ui.js          sidebar, dialogs, editors, preview
js/main.js        startup
talker.html       standalone talk-tree builder (the same editor is now built into monsters)
```

Plain `<script>` files — no modules or bundler — so it still runs from `file://`.
Project files from every earlier version load and are upgraded automatically.

## 📜 License

Provided as-is. Use it, hack it, expand it, and bend it to your mud's will.

---

*Dig fast. Populate recklessly. Let the compiler sort out the rest.*
