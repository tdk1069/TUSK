# Writing an Area as Importable JSON — Instructions for an AI Agent

You are helping someone design an area for an LPC MUD (Elephant mudlib, MudOS).
Your output is a **single JSON file** that they open in **MUD World Builder Pro** with
**File → Load Project (JSON)**. The builder then lets them review, edit and export the area as LPC code.

You do **not** write LPC code. You write the JSON described here.

---

## 1. Output rules

1. Output **one JSON object** and nothing else: no comments, no trailing commas. Use straight double quotes `"`. If the user wants a file, name it `<area_name>.json`.
2. All text (descriptions, messages) is plain prose. **Do not** escape it for LPC, add colour codes, or add LPC syntax. The builder escapes text itself. Normal JSON escaping still applies, e.g. `"He said \"hi\""`.
3. **Ids** contain only letters, digits, `_`, `.`, `-`, and are unique within the file. Use readable prefixes: rooms `r_…`, objects `o_…`, monsters `m_…`, links `l_…`.
4. Anything marked *optional* can be left out; the builder fills in defaults. Prefer leaving fields out over guessing values.
5. **`rooms[0]` is the start room** (the entrance). Every other room must be reachable from it through exits.
6. Room descriptions are typically 3–6 sentences, written in second person ("You stand…"), present tense.

## 2. Top-level shape

```
{
  "version": 9,
  "exportSettings": { "areaName": "…", "basePath": "/d/domain/area/", "baseLevel": 10 },
  "rooms": [ …room… ],
  "links": [ …link… ],
  "objectLibrary": [ …object… ],
  "monsterLibrary": [ …monster… ]
}
```

| Key | Meaning |
| --- | --- |
| `exportSettings.areaName` | Area name; becomes the export folder (made filename-safe). |
| `exportSettings.basePath` | Absolute mud path of the area, ending in `/`. Ask the user if unknown; otherwise `/d/domain/<area_name>/`. |
| `exportSettings.baseLevel` | Integer. Monster and object levels are written *relative* to this. |

## 3. The map: coordinates

Rooms sit on a grid. **One grid step is 60 units.** Origin `(0,0,0)` is a good place for the start room.

| Direction | Change |
| --- | --- |
| north | `y − 60` |
| south | `y + 60` |
| east | `x + 60` |
| west | `x − 60` |
| northeast / northwest / southeast / southwest | combine the above |
| up / down | `z + 1` / `z − 1` (same `x`, `y`) |

* `x`, `y` must be multiples of 60; `z` is an integer level. **No two rooms may share the same `x, y, z`.**
* Place rooms so their positions match their exits (a room north of another really is at `y − 60`). This keeps the map readable.

## 4. Rooms

```json
{
  "id": "r_gate",
  "x": 0, "y": 0, "z": 0,
  "name": "Before the Mill Gate",
  "longDesc": "You stand before …",
  "terrain": "road",
  "details": [ { "type": "look", "keywords": "gate, iron gate", "desc": "…" } ],
  "objects": [ { "id": "o_lantern", "msg": "" } ],
  "monsters": [ { "id": "m_miller", "msg": "" } ]
}
```

| Field | Type | Notes |
| --- | --- | --- |
| `id`, `x`, `y`, `z` | | **Required.** |
| `name` | string | Short title (`set_short`), e.g. "A Damp Cellar". Required. |
| `longDesc` | string | Main description (`set_long`). Required. May contain variation markers (section 9). |
| `terrain` | string | One of `forest plains hills mountains jungle desert swamp arctic ocean river cave road indoor`. Default `indoor`. |
| `path` | int | `0` none, `1` major road, `2` path, `3` faint path. Default 0. |
| `light` | int | Light level, usually 1–3 outdoors, 0–2 indoors, negative for dark places. Default 1. |
| `nightLight` | int | *Optional.* Light level at night. Leave it out if not needed. |
| `lightDay` | object | *Optional.* `{ "active": true, "values": [night, dawn, day, dusk] }` — light by time of day (replaces `light`). |
| `combatModifier` | int | *Optional.* Percent. |
| `height` | int | *Optional.* Ceiling height in inches (0 = unset). |
| `noPick`, `noPickMsg` | bool, string | *Optional.* Doors in this room can't be picked. |
| `comments` | string | *Optional.* Notes for the coder, written as `//` comments at the top of the file. |
| `details` | array | Things players can examine. Each is `{ "type", "keywords", "desc" }`. `type` is `look`, `listen`, `smell` or `search`. `keywords` is a comma-separated string, lowercase: first the main noun, then synonyms (`"fountain, stone fountain, basin"`). **Every noun of interest in `longDesc` should have a `look` detail.** |
| `objects` | array | Objects lying in the room: `{ "id": <object id>, "msg": "" }`. `msg` (optional) is shown when it reappears on reset. |
| `monsters` | array | Monsters in the room: `{ "id": <monster id>, "msg": "" }`. Repeat an entry to place two of the same monster. |
| `atmos` | object | *Optional.* `{ "active": true, "chance": 20, "sequential": false, "messages": ["A crow caws somewhere overhead."] }` — random ambient messages. |
| `fishing` | object | *Optional.* `{ "active": true, "maxFishing": 5, "chance": 4, "maxCatch": 5, "fish": [{ "name": "trout", "strength": 3 }] }`. |
| `stable` | object | *Optional.* `{ "active": true, "horses": [<monster ids with isMount>], "currency": "gold" }`. |
| `file` | string | *Optional.* Fixed file name (without `.c`). Normally leave it out. |

## 5. Links (exits)

Exits are **links between two rooms**, listed in the top-level `links` array.

```json
{ "id": "l_gate_yard", "from": "r_gate", "to": "r_yard", "dirFrom": "north", "dirTo": "south" }
```

| Field | Notes |
| --- | --- |
| `from`, `to` | Room ids. Required. |
| `dirFrom` | The exit name in the `from` room that leads to `to`. |
| `dirTo` | The exit name in the `to` room that leads back. Use `""` for a **one-way** exit. |
| `door` | *Optional*, see below. |

* Use full direction words: `north south east west northeast northwest southeast southwest up down`. Custom words are allowed for special exits (`enter`, `out`, `climb`, `portal`).
* Normally `dirTo` is the opposite of `dirFrom` (north ↔ south, up ↔ down, enter ↔ out).
* **Create one link per pair of rooms.** Do not add a second link for the way back; `dirTo` already covers it.
* A room must never have two exits with the same direction.

### Doors

```json
"door": { "active": true, "id": "door", "state": "locked", "keyObjId": "o_iron_key" }
```

| Field | Notes |
| --- | --- |
| `active` | `true` to have a door. |
| `id` | The noun players type: `door`, `gate`, `trapdoor`, `hatch`. If one room has two doors, give them different ids (`"oak door"`, `"iron door"`). |
| `state` | `open`, `closed` or `locked`. |
| `keyObjId` | *Optional.* Id of an object with `"type": "key"`. A locked door without a key can only be picked. |
| `concealed` | *Optional.* `true` hides the exit while the door is closed (secret doors). |
| `msgOpen`, `msgClose`, `msgLock`, `msgUnlock` | *Optional* custom messages. |

**If a door needs a key, the key must be placed somewhere**: in a room's `objects` or a placed monster's `inventory`.

## 6. Objects (`objectLibrary`)

An object is defined once and can be placed in many rooms or carried by monsters.

```json
{ "id": "o_cleaver", "idName": "cleaver, meat cleaver", "short": "a heavy meat cleaver",
  "long": "…", "type": "weapon", "subtype": "blade" }
```

| Field | Notes |
| --- | --- |
| `idName` | Comma-separated nouns players can use, lowercase. **The first word is the object's name and file name**, so make it unique across all objects. |
| `short` | Short description with article: "a rusty lantern". |
| `long` | Description when examined. May contain variation markers (section 9). |
| `type` | `simple`, `key`, `weapon`, `armour`, `clothing`, `container`. |
| `subtype` | weapon: `blade knife projectile blunt two handed polearm staff whip thrown`. armour: `helmet armour cloak shield gloves ring boots amulet barding necklace circlet bracelet anklet`. clothing: `belt wed_ring tabard accessory shirt dress trousers`. Otherwise `""`. |
| `material` | armour only: `cloth leather mail plate`. |
| `levelAdj` | *Optional* int, relative to the base level (e.g. `2` = base + 2). |
| `weightAdj`, `valueAdj` | *Optional* ints added to the default weight / value. |
| `questItem` | *Optional* bool: can't be sold. |
| `keyId` | key only, *optional*: the lock id. Leave it out; doors and bags pick the key by `keyObjId`. |
| weapon extras | *Optional*: `ac`, `skillLevel`, `decayRate`, `poisoned`, `poisonAmount`, `wieldMsg`, `unwieldMsg`. |
| armour extras | *Optional*: `acAdj`, `raceOverride`, `wearMsg`, `removeMsg`. |
| container extras | *Optional*: `maxCapacity` (200), `closeable` (true), `startsClosed` (true), `lockable` (false), `contKeyObjId` (key object id), `startsLocked`, `closedLong`, `openString`, `contMsg`. |

## 7. Monsters (`monsterLibrary`)

```json
{ "id": "m_miller", "idName": "miller, old miller, man", "short": "the old miller",
  "long": "…", "race": "Human", "class": "None", "gender": "male",
  "levelAdj": 0, "alignment": 250, "inventory": ["o_iron_key"] }
```

| Field | Notes |
| --- | --- |
| `idName` | As for objects; first word = name and file name, unique across monsters. |
| `short`, `long` | As for objects. `long` may contain variation markers. |
| `race` | One of: Arachnid Artrell Aurin Basilisk Bat Bee Beetle Beholder Bird Carrion-crawler Centaur Centipede Chimera Cockatrice Crocodile Crustacean Dagon Drider Drow Dwarf Elf Equine Equine-winged Faerie Fish Frog Giant Gnome Half-Elf Halfling Half-Orc Human Humanoid-tail Insectoid Insectoid-winged Lizardman Merperson Null Nymph Octopus Otyugh Quadruped Quadruped-winged Ray Reptile Reptile-winged Satyr Slime Snakeman Snake-winged Turtle Worm. |
| `class` | `None`, `Fighter`, `Warmage`, `Cleric`, `Rogue`, `Druid`, `Monk`, `Ranger`. Animals and townsfolk: `None`. |
| `gender` | `male`, `female`, `neuter`. |
| `levelAdj` | Int relative to base level: weak −3…−1, normal 0, boss +3…+6. |
| `alignment` | −1250 (demonic) … 0 (neutral) … 1250 (saintly). Typical: −500 evil, 0, 250 nice. |
| `inventory` | Object ids. Weapons and armour are wielded/worn automatically. |
| `spells` | *Optional.* Skill names from the class's list in `js/constants.js` (`CLASS_SPELLS`). Leave out if unsure. |
| `speechOut`, `speechIn` | *Optional.* Lines spoken out of / in combat, **separated by `\n`**. |
| `speechChance`, `speechLang` | *Optional.* Percent chance (5), language (`common`). |
| `isMount` | *Optional* bool, for stable horses. |
| `mechanics` | *Optional.* Combat abilities, see below. |
| `talk` | *Optional.* Conversation tree, see below. |

### Combat mechanics (optional, for bosses)

```json
{ "name": "Cleaver Spin", "cmd": "whirl", "priority": 1, "cooldown": 20,
  "initial_cooldown": 5, "global_cooldown": 0, "condition": "query_hp() < query_max_hp() / 2",
  "cast_time": 0, "interrupt": 0, "message": "$T is caught by a whirling cleaver!", "lockout": 0 }
```
`cmd` is a mud command; `$T` = current target, `$R` = random attacker, `$A` = top of aggro. `condition` is raw LPC (or `""`). `interrupt`/`lockout` are 0 or 1.

### Conversation tree (`talk`, optional)

An array of pages. Players start it with `talk to <name>`; page 0 is where every conversation starts. Each option has: what the player says (`player`), the NPC's response (`npc`), and the page it leads to (`target`, `-1` ends the conversation).

`npc` is a mud command such as `"say …"`, `"emote …"` or a soul like `"smile"`. To make the NPC do several things in order, use an **array of commands**: `["smile", "say Hello there!"]`.

```json
"talk": [
  { "options": [
      { "player": "What happened here?", "npc": ["sigh", "say The river took the wheel, and my son with it."], "target": 1 },
      { "player": "Goodbye.", "npc": "say Mind the cellar stairs.", "target": -1 } ] },
  { "options": [
      { "player": "Can I help?", "npc": "say Find what's living in the cellar.", "target": -1 } ] }
]
```

## 8. Checklist before you output

* `rooms[0]` is the entrance, and every room is reachable from it.
* No two rooms share a position; positions agree with exit directions.
* No room has two exits with the same direction; one link per pair of rooms.
* Every id referenced (`links`, `objects`, `monsters`, `inventory`, `keyObjId`, `contKeyObjId`, `stable.horses`) exists.
* Every key that opens something is placed in a room or a placed monster's inventory.
* Object `idName`s have distinct first words; monster `idName`s have distinct first words.
* Every interesting noun in a description has a `look` detail.
* The file is valid JSON.

## 9. Description variations (optional, use with restraint)

Text can change with the time of day, season, or who is looking (the mudlib's `DAYCHANGE`, `SEASONCHANGE`, `ALIGNCHANGE`, `CLASSCHANGE`, `RACECHANGE`). Use them in a few memorable places, mostly time of day and season outdoors.

They work in a room's `longDesc`, a room detail's `desc`, and a monster's or object's `long`.

1. Put a **marker** in the text where the changing part goes: `[[Time 1]]`, `[[Season 2]]`, `[[Align 3]]`, `[[Class 4]]` or `[[Race 5]]`. The word gives the kind; the number is its id.
2. Add a `macros` object **on the same room, monster or object**, keyed by that number. A room's details share the room's `macros`.

| Kind | Marker word | Entry |
| --- | --- | --- |
| Time of day | `Time` | `{ "type": "day", "values": [night, dawn, day, dusk] }` |
| Season | `Season` | `{ "type": "season", "values": [winter, spring, summer, autumn] }` |
| Alignment | `Align` | `{ "type": "align", "values": [good, neutral, evil] }` |
| Class | `Class` | `{ "type": "class", "entries": [ { "key": "rogue", "text": "…" }, { "key": "default", "text": "…" } ] }` |
| Race | `Race` | `{ "type": "race", "entries": [ { "key": "elf", "text": "…" }, { "key": "default", "text": "…" } ] }` |

* Each version is a complete sentence or sentences. A version may be `""` to show nothing then.
* Put normal spaces around a marker in the text, as you would around a word.
* Class/race keys are lowercase (`"half-elf"`, `"lizardman"`); always include a `"default"` entry.
* Number markers 1, 2, 3… per room / monster / object; never reuse a number for two different variations on the same owner.

```json
"longDesc": "The mill yard is cobbled and uneven. [[Time 1]] A great wooden wheel stands motionless in the race.",
"macros": {
  "1": { "type": "day", "values": [
    "Moonlight glints on puddles between the stones.",
    "Mist curls off the millrace in the grey dawn light.",
    "Sparrows squabble over spilled grain.",
    "Long shadows stretch from the mill as the sun sets." ] }
}
```

---

## 10. Complete example

A small, valid area: three rooms on the ground floor and a cellar below, a locked trapdoor whose key the miller carries, a season-dependent detail, a time-of-day description, and a conversation.

```json
{
  "version": 9,
  "exportSettings": { "areaName": "old_mill", "basePath": "/d/domain/old_mill/", "baseLevel": 8 },
  "rooms": [
    {
      "id": "r_gate", "x": 0, "y": 0, "z": 0,
      "name": "Before the Old Mill",
      "longDesc": "A rutted track ends at a sagging wooden gate. Beyond it the old mill leans over the river, its wheel still. Brambles crowd the fence on either side.",
      "terrain": "road", "path": 2, "light": 2,
      "details": [
        { "type": "look", "keywords": "gate, wooden gate", "desc": "The gate hangs from one hinge and creaks in the wind." },
        { "type": "look", "keywords": "mill, old mill", "desc": "A tall timber building, grey with age, its windows dark." },
        { "type": "look", "keywords": "brambles, fence", "desc": "[[Season 1]]" },
        { "type": "listen", "keywords": "river", "desc": "The river chuckles over stones somewhere beyond the mill." }
      ],
      "macros": {
        "1": { "type": "season", "values": [
          "Bare, thorny canes tangle along the fence.",
          "Pale blossom dots the brambles along the fence.",
          "The brambles are heavy with ripening blackberries.",
          "Fat black berries hang among reddening leaves." ] }
      }
    },
    {
      "id": "r_yard", "x": 0, "y": -60, "z": 0,
      "name": "The Mill Yard",
      "longDesc": "The mill yard is cobbled and uneven. [[Time 1]] A great wooden wheel stands motionless in the millrace to the east, and the mill door lies open to the west.",
      "terrain": "plains", "light": 2,
      "details": [
        { "type": "look", "keywords": "wheel, water wheel", "desc": "Several paddles are missing and green weed hangs from the rest." },
        { "type": "look", "keywords": "cobbles, yard", "desc": "Rounded river stones, many of them loose." }
      ],
      "macros": {
        "1": { "type": "day", "values": [
          "Moonlight glints on puddles between the stones.",
          "Mist curls off the millrace in the grey dawn light.",
          "Sparrows squabble over spilled grain.",
          "Long shadows stretch from the mill as the sun sets." ] }
      },
      "atmos": { "active": true, "chance": 20, "sequential": false, "messages": ["The mill timbers groan in the wind.", "A water rat plops into the millrace."] }
    },
    {
      "id": "r_mill", "x": -60, "y": -60, "z": 0,
      "name": "Inside the Mill",
      "longDesc": "Flour dust lies thick on every surface. A pair of millstones dominates the room, and a heavy trapdoor is set into the floor beside them.",
      "terrain": "indoor", "light": 1,
      "details": [
        { "type": "look", "keywords": "millstones, stones", "desc": "Two huge round stones, the upper one cracked clean through." },
        { "type": "look", "keywords": "dust, flour", "desc": "Small clawed footprints run through the dust toward the trapdoor." },
        { "type": "smell", "keywords": "air", "desc": "Stale flour, damp wood and something rotten from below." }
      ],
      "monsters": [ { "id": "m_miller", "msg": "" } ]
    },
    {
      "id": "r_cellar", "x": -60, "y": -60, "z": -1,
      "name": "The Mill Cellar",
      "longDesc": "Water seeps down the stone walls of this low cellar. Broken sacks are heaped in the corners, gnawed open from beneath.",
      "terrain": "cave", "light": -1,
      "details": [
        { "type": "look", "keywords": "sacks, broken sacks", "desc": "Something has been nesting in them." },
        { "type": "search", "keywords": "sacks", "desc": "You find nothing but mouldy grain." }
      ],
      "monsters": [ { "id": "m_rat", "msg": "" }, { "id": "m_rat", "msg": "" } ]
    }
  ],
  "links": [
    { "id": "l_gate_yard", "from": "r_gate", "to": "r_yard", "dirFrom": "north", "dirTo": "south" },
    { "id": "l_yard_mill", "from": "r_yard", "to": "r_mill", "dirFrom": "west", "dirTo": "east" },
    { "id": "l_mill_cellar", "from": "r_mill", "to": "r_cellar", "dirFrom": "down", "dirTo": "up",
      "door": { "active": true, "id": "trapdoor", "state": "locked", "keyObjId": "o_iron_key" } }
  ],
  "objectLibrary": [
    { "id": "o_iron_key", "idName": "key, iron key", "short": "a small iron key", "long": "A small iron key, its bow shaped like a millwheel.", "type": "key", "subtype": "" },
    { "id": "o_apron", "idName": "apron, floury apron", "short": "a floury apron", "long": "A canvas apron dusted white with flour.", "type": "clothing", "subtype": "accessory" }
  ],
  "monsterLibrary": [
    {
      "id": "m_miller", "idName": "miller, old miller, man", "short": "the old miller",
      "long": "A stooped old man with flour in his beard. [[Align 1]]",
      "race": "Human", "class": "None", "gender": "male", "levelAdj": -2, "alignment": 300,
      "inventory": ["o_iron_key", "o_apron"],
      "speechOut": "Rats. Rats everywhere.\nThe wheel hasn't turned since spring.",
      "macros": { "1": { "type": "align", "values": [
        "He gives you a hopeful look.",
        "He eyes you warily.",
        "He shrinks back from you, clutching his apron." ] } },
      "talk": [
        { "options": [
          { "player": "What's wrong with the mill?", "npc": ["shudder", "say Rats in the cellar, big as dogs. I daren't go down."], "target": 1 },
          { "player": "Goodbye.", "npc": "say Mind how you go.", "target": -1 } ] },
        { "options": [
          { "player": "I'll deal with them.", "npc": ["smile", "say Bless you. Mind the trapdoor, it sticks."], "target": -1 } ] }
      ]
    },
    {
      "id": "m_rat", "idName": "rat, giant rat", "short": "a giant rat",
      "long": "A rat the size of a small dog, its fur matted with flour and filth.",
      "race": "Quadruped", "class": "None", "gender": "neuter", "levelAdj": 0, "alignment": -100
    }
  ]
}
```
