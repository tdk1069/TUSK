## 🧭 How to Use the Builder

### 1️⃣ Creating and Navigating Rooms

* A new project starts with a **single room** ("The Start") at level 0. The start room is marked with a yellow dot and is where reachability checks begin.
* **Dig** with the compass, the **arrow keys**, or the **numpad** (7/9/1/3 for diagonals). **PgUp / PgDn** dig up and down.
* Moving in a direction **follows an existing exit** if the room has one; otherwise it digs:
  * links to a room already sitting in that grid cell, or
  * creates a new room there (it inherits terrain and light from the room you came from).
* **Shift + direction** digs a **copy** of the current room — handy for corridors and forests.
* Tick **Name rooms as I dig** on the compass to jump straight to the name field after each new room (press Enter or Esc to return to the map).
* **Double-click** empty map space to create an unlinked room; **Shift-drag** from one room onto another to link them.
* **Drag** rooms to tidy the map. Exit names never change when you move rooms.

### 2️⃣ Levels

* The compass shows **◀ Level N ▶**. Use it (or `[` and `]`) to view any level, including empty ones.
* Rooms on the level below appear as faint dotted outlines, to help line up stairs and shafts.
* ▲ / ▼ inside a room mean it has an exit to a higher / lower level.

### 3️⃣ Editing the Active Room

The **Room** tab always shows the selected room.

* **Room Name** → `set_short`, **Room Description** → `set_long`
* Terrain, path, light, night light, combat modifier, ceiling height, unpickable doors
* **File Name** (optional): pins the room's `.c` name. Left blank it is generated from the room name.
* **Senses & Details** → `set_items`, `set_listen`, `set_smell`, `set_search` (keywords are comma separated)
* **Special features**: atmospheric messages, fishing, stable
* **Comments** are written at the top of the room file
* **Copy Room / Paste Room** (Ctrl+C / Ctrl+V) copy everything except position and file name

### 3½ Description Variations (DAYCHANGE & friends)

Descriptions can change with the time of day, the season, or who is looking — the mudlib's `comdesc.h` macros.

* Put the cursor where the changing text should go and click one of the **Vary:** buttons above the description:
  * **☀ Time** — Night / Dawn / Day / Dusk (`DAYCHANGE`)
  * **❄ Season** — Winter / Spring / Summer / Autumn (`SEASONCHANGE`)
  * **⚖ Align** — Good / Neutral / Evil (`ALIGNCHANGE`; neutral is -200 to 200)
  * **⚔ Class** / **♟ Race** — text for particular classes or races, plus a default for everyone else (`CLASSCHANGE`, `RACECHANGE`)
* Fill in the versions and click **Insert**. A marker such as `[[Time 1]]` appears in your text; everything else stays plain text.
* Leave a version empty to show nothing at that time — no stray double spaces are left behind.
* Click a chip under the description (or double-click a marker) to edit it; **✕** removes it.
* **Preview as a player sees it** shows the finished text for any combination you pick.
* The same buttons are in the **Senses & Details** editor (so `look flowers` can change with the seasons) and on monster and object long descriptions.
* **☀ Light changes with time of day** (under Light Level) exports `set_light(DAYCHANGE(night, dawn, day, dusk))`.

On export the description becomes `set_long(COMBINE(({ ... })))` and `#include <comdesc.h>` is added to that room only. Markers can be moved or copied around the text freely; **Check Area** flags any marker whose variation was deleted.

### 4️⃣ Exits & Doors

Each exit row shows its direction, destination (click to go there), and buttons for **Door**, **✎ edit** and **✕ remove**.

* **+ Add Exit** links to any room on any level with any direction word (`enter`, `climb`, `portal`…).
* Leave the **return direction** empty for a **one-way** exit. Rooms that can be entered one-way but have no exit back list it as an "in" row.
* A ⚠ next to a direction means the room has two exits with that name.
* See **DOORS.md** for doors and keys.

### 5️⃣ Objects

Objects live in a **global library** (Obj tab) and are placed into rooms or monster inventories.

* Types: simple, key, weapon, armour, clothing, container / bag
* The **ID** field is comma separated; the first word is the object's name and file name
* The list shows how often each object is used; **⧉** duplicates, **✕** deletes (and removes it everywhere after asking)
* Use the filter box when the library gets long

### 6️⃣ Monsters

Monsters also live in a **global library** (Mon tab) and are placed into rooms.

* ID, short / long description, level adjustment, **gender**, race, class, alignment, mount flag
* **Inventory**: worn and wielded automatically on load
* **Class skills**: pick from the class's skill list (changing class asks before clearing them)
* **Combat mechanics**: add, **✎ edit** or remove; blank cooldown means 2s, blank priority means 1, and 0 is kept as 0
* **Chatter**: in- and out-of-combat lines
* **Conversation (set_talk)**: pages of player options, NPC responses and "goes to" targets. Players start it with `talk to <name>`. Put several commands on separate lines (e.g. `smile` then `say Hello!`) and the NPC does them in order. Deleting a page keeps other targets pointing at the right pages. A monster with a conversation is exported as a talker (`inherit TALKER;`, `set_pre_talk_fun((: set_up_talk :));`).

### 7️⃣ Dialogs

Changes in a dialog show up immediately, but **Cancel**, **Esc**, **×** or clicking outside the dialog undo everything done in it (asking first if anything changed). **Save Changes** keeps them.

### 8️⃣ Saving, Undo and Export

* Every change is **autosaved in your browser**, and your last session is restored when you reopen the page.
* **Ctrl+Z / Ctrl+Y** undo and redo (also on the compass).
* **Save Project (JSON)** / Ctrl+S downloads a portable project file. The File tab shows ● when there are changes not yet saved to a file, and the browser warns before you close the tab.
* **LPC** tab: live preview of the generated code for any room, object or monster.
* **Check Area** lists probable mistakes. **Export .zip** runs the same check first and lets you export anyway.

---

## 🗺️ Map Symbols

| Symbol | Meaning |
| --- | --- |
| Orange square | Selected room |
| Blue-grey square | Other room on this level |
| Dotted outline | Room on the level below |
| 🟡 dot (top-left) | Start room |
| 🟣 dot (top-right) | Monsters present |
| 🟢 dot (bottom-right) | Objects present |
| 🔵 dot (bottom-left) | Details / senses present |
| ▲ / ▼ | Exit up / down |
| Small square on a line | Door (red locked, orange closed, grey open) |
| Orange arrow on a line | One-way exit |
| Dashed purple line | Custom-named exit |

## ⌨️ Shortcuts

Press **?** in the builder for the full list.

## 🧠 Tips

* Name rooms early (or tick *Name rooms as I dig*)
* Keep IDs short and lowercase
* Let the base level do the scaling — don't over-tune monsters
* Run **Check Area** before exporting
