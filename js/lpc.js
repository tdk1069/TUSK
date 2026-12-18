'use strict';
/* =========================================================================
   LPC GENERATION — file naming, code generators, validation, zip export
   ========================================================================= */

/**
 * Give every item a unique, stable file name (without ".c").
 * The oldest item (lowest seq) with a given base name gets the plain name;
 * later duplicates get "_<seq>". Because seq never changes, deleting or
 * renaming one room never renames the files of the others.
 */
function assignNames(items, baseFn) {
    const map = {};
    const used = new Set();
    const sorted = [...items].sort((a, b) => a.seq - b.seq);
    const bases = sorted.map(baseFn);
    sorted.forEach((it, i) => {
        if (!used.has(bases[i])) { map[it.id] = bases[i]; used.add(bases[i]); }
    });
    sorted.forEach((it, i) => {
        if (map[it.id]) return;
        let n = `${bases[i]}_${it.seq}`, k = 2;
        while (used.has(n)) n = `${bases[i]}_${it.seq}_${k++}`;
        map[it.id] = n;
        used.add(n);
    });
    return map;
}

function roomBaseName(r) { return (r.file && makeSafe(r.file)) || makeSafe(r.name); }

function fileMaps() {
    return {
        rooms: assignNames(rooms, roomBaseName),
        objs: assignNames(objectLibrary, o => makeSafe(primaryId(o.idName))),
        mons: assignNames(monsterLibrary, m => makeSafe(primaryId(m.idName))),
    };
}

/** The lock id a key object opens. Doors, bags and the key itself all use this, so they always match. */
function keyIdOf(keyObj) { return String(keyObj.keyId || '').trim() || makeSafe(primaryId(keyObj.idName)); }

function getLevelStr(adj) {
    adj = int(adj);
    if (adj === 0) return "BASE_LEVEL";
    return adj > 0 ? `BASE_LEVEL+${adj}` : `BASE_LEVEL${adj}`;
}

function idArray(idName, extra) {
    const ids = String(idName || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (extra) extra.forEach(x => { if (x && !ids.includes(x)) ids.push(x); });
    return `({${ids.map(q).join(',')}})`;
}

function lpcStringArray(list, indent = "        ") {
    return `({\n${list.map(s => indent + q(s)).join(',\n')}\n${indent.slice(4)}})`;
}

function genInclude() {
    const path = String(exportSettings.basePath || '/').replace(/\/$/, '') + '/';
    const blvl = int(exportSettings.baseLevel, 5);
    return `#include <std.h>\n#define MY_PATH ${q(path)}\n#define ROOMDIR MY_PATH+"rooms/"\n#define MONDIR MY_PATH+"mon/"\n#define OBJDIR MY_PATH+"obj/"\n#define BASE_LEVEL ${blvl}\n`;
}

/* --- Objects --- */
function genObject(o, maps) {
    const primeId = primaryId(o.idName) || 'item';
    const lines = [];
    let inheritType = "OBJECT";

    if (o.type === 'key') {
        inheritType = "KEY";
        lines.push(`    set_key_id(${q(keyIdOf(o))});`);
    } else if (o.type === 'weapon') {
        inheritType = "WEAPON";
        lines.push(`    set_type(${q(o.subtype)});`);
        if (o.ac) lines.push(`    set_ac(${int(o.ac)});`);
        if (o.skillLevel) lines.push(`    set_skill_level(${int(o.skillLevel)});`);
        if (o.decayRate) lines.push(`    set_decay_rate(${int(o.decayRate)});`);
        if (o.poisoned) lines.push(`    add_poisoning(${int(o.poisonAmount, 10)});`);
        if (o.wieldMsg) lines.push(`    set_wield(${q(o.wieldMsg)});`);
        if (o.unwieldMsg) lines.push(`    set_unwield(${q(o.unwieldMsg)});`);
    } else if (o.type === 'armour') {
        inheritType = "ARMOUR";
        lines.push(`    set_type(${q(o.subtype)});`);
        if (o.subtype !== 'cloak') lines.push(`    set_subtype(${q(o.material)});`);
        if (o.raceOverride) lines.push(`    set_race(${q(o.raceOverride.toLowerCase())});`);
        if (o.acAdj) lines.push(`    set_ac(query_ac() + ${int(o.acAdj)});`);
        if (o.wearMsg) lines.push(`    set_wear(${q(o.wearMsg)});`);
        if (o.removeMsg) lines.push(`    set_remove(${q(o.removeMsg)});`);
    } else if (o.type === 'clothing') {
        inheritType = "CLOTHING";
        lines.push(`    set_type(${q(o.subtype)});`);
    } else if (o.type === 'container') {
        inheritType = o.lockable ? "BAG" : "CONTAINER";
        lines.push(`    set_max_capacity(${int(o.maxCapacity, 200)});`);
        lines.push(`    set_closeable(${o.closeable ? 1 : 0});`);
        lines.push(`    toggle_closed(${o.startsClosed ? 0 : 1});`);
        if (o.lockable) {
            const keyObj = o.contKeyObjId ? objById(o.contKeyObjId) : null;
            if (keyObj) lines.push(`    set_key(${q(keyIdOf(keyObj))});`);
            lines.push(`    toggle_lock(${o.startsLocked ? 1 : 0});`);
        }
        if (o.closedLong) lines.push(`    set_closed_long(${q(o.closedLong)});`);
        if (o.openString) lines.push(`    set_open_string(${q(o.openString)});`);
        if (o.contMsg) lines.push(`    set_cont_msg(${q(o.contMsg)});`);
    }
    if (o.weightAdj) lines.push(`    set_weight(query_weight() + ${int(o.weightAdj)});`);
    if (o.valueAdj) lines.push(`    set_value(query_value() + ${int(o.valueAdj)});`);
    if (o.questItem) lines.push(`    set_destroy();`);

    return [
        `#include "../include/include.h"`,
        ...comdescInclude(o),
        `inherit ${inheritType};`,
        `void create() {`,
        `    ::create();`,
        `    set_name(${q(primeId)});`,
        `    set_id(${idArray(o.idName, [o.type])});`,
        formatLPC("set_short", o.short),
        longCall(o, o.long),
        `    set_level(${getLevelStr(o.levelAdj)});`,
        ...lines,
        `}`, ``
    ].join('\n');
}

/* --- Monsters --- */
/** NPC response: one command -> "string"; several (one per line) -> ({"cmd","cmd"}). */
function talkResponse(npc) {
    const cmds = String(npc ?? '').split('\n').map(s => s.trim()).filter(Boolean);
    return cmds.length > 1 ? `({${cmds.map(q).join(',')}})` : q(cmds[0] || '');
}

/**
 * Conversation tree. Matches the mudlib's talkers (e.g. /d/town/keep/mon/rhaleth.c):
 *   inherit TALKER; inherit MONSTER;  int set_up_talk();  create(): set_pre_talk_fun((: set_up_talk :));
 */
function genTalk(pages) {
    let code = `int set_up_talk()\n{\n    set_talk(({\n`;
    pages.forEach((page, i) => {
        code += `        // Page ${i}\n        ({\n`;
        page.options.forEach(opt => {
            code += `            ({ ${q(opt.player)},\n               ${talkResponse(opt.npc)}, ${int(opt.target, -1)} }),\n`;
        });
        code += `        }),\n`;
    });
    code += `    }));\n    return 1;\n}\n`;
    return code;
}

function genMonster(m, maps) {
    const primeId = primaryId(m.idName) || 'monster';
    const lines = [];
    lines.push(`    set_level(${getLevelStr(m.levelAdj)});`);
    lines.push(`    set_race(${q(String(m.race).toLowerCase())});`);
    if (m.class && m.class.toLowerCase() !== "none") lines.push(`    set_class(${q(m.class.toLowerCase())});`);
    lines.push(`    set_gender(${q(m.gender || 'neuter')});`);
    lines.push(`    set_alignment(${int(m.alignment)});`);
    if (m.spells && m.spells.length) lines.push(`    set_spells(({${m.spells.map(q).join(',')}}));`);

    const chance = int(m.speechChance, 5);
    const lang = m.speechLang || "common";
    const outChat = String(m.speechOut || '').split('\n').map(s => s.trim()).filter(Boolean);
    const inChat = String(m.speechIn || '').split('\n').map(s => s.trim()).filter(Boolean);
    if (outChat.length) lines.push(`    set_speech(${chance}, ${q(lang)}, ${lpcStringArray(outChat)}, 0);`);
    if (inChat.length) lines.push(`    set_speech(${chance}, ${q(lang)}, ${lpcStringArray(inChat)}, 1);`);

    (m.mechanics || []).forEach(mech => {
        let s = `    add_mechanic(${q(mech.name)}, ${q(mech.cmd)}, ${int(mech.priority, 1)}, ${num(mech.cooldown, 2)}`;
        if (mech.initial_cooldown || mech.global_cooldown || mech.condition || mech.cast_time || mech.interrupt || mech.message || mech.lockout) {
            // The condition is raw LPC code by design, so it is not escaped.
            s += `, ${num(mech.initial_cooldown)}, ${num(mech.global_cooldown)}, ${mech.condition ? `(: ${mech.condition} :)` : '0'}, ${num(mech.cast_time)}, ${mech.interrupt ? 1 : 0}, ${mech.message ? q(mech.message) : '0'}, ${mech.lockout ? 1 : 0}`;
        }
        lines.push(s + `);`);
    });

    const gear = m.inventory.filter(id => maps.objs[id]).map(id => `    add_object(OBJDIR+${q(maps.objs[id] + '.c')});`);
    if (gear.length) lines.push(...gear, `    command("wear all");`, `    command("wield all");`);

    const isTalker = !!(m.talk && m.talk.length);
    if (isTalker) lines.push(`    set_pre_talk_fun((: set_up_talk :));`);
    const talk = isTalker ? '\n' + genTalk(m.talk) : '';

    return [
        `#include "../include/include.h"`,
        ...comdescInclude(m),
        ...(isTalker ? [`inherit TALKER;`] : []),
        `inherit MONSTER;`,
        ...(isTalker ? [``, `int set_up_talk();`, ``] : []),
        `void create() {`,
        `    ::create();`,
        `    set_name(${q(primeId)});`,
        `    set_id(${idArray(m.idName, [String(m.race).toLowerCase()])});`,
        formatLPC("set_short", m.short),
        longCall(m, m.long),
        ...lines,
        `}`
    ].join('\n') + '\n' + talk;
}

/* --- Rooms --- */
function genRoom(r, maps) {
    const body = [];
    body.push(formatLPC("set_short", r.name));
    body.push(longCall(r, r.longDesc));
    if (r.terrain && r.terrain !== "indoor") body.push(`    set_terrain(${q(r.terrain)});`);
    if (int(r.path) > 0) body.push(`    set_path(${int(r.path)});`);
    if (r.lightDay.active) body.push(`    set_light(DAYCHANGE(${r.lightDay.values.map(v => int(v)).join(',')}));`);
    else if (int(r.light) !== 0) body.push(`    set_light(${int(r.light)});`);
    if (r.nightLight !== '' && Number.isFinite(parseFloat(r.nightLight))) body.push(`    set("night light",${int(r.nightLight)});`);
    if (int(r.combatModifier)) body.push(`    set("combat modifier",${int(r.combatModifier)});`);
    if (int(r.height)) body.push(`    set_height(${int(r.height)});`);
    if (r.noPick) body.push(r.noPickMsg ? `    set("no pick",${q(r.noPickMsg)});` : `    set("no pick",1);`);

    // Details & senses
    const keyList = kw => `({${String(kw).split(',').map(k => k.trim()).filter(Boolean).map(q).join(',')}})`;
    const looks = [], senses = [];
    r.details.forEach(det => {
        const desc = macroIdsIn(det.desc).length ? lpcTextExpr(r, det.desc, '        ') : q(oneLine(det.desc));
        if (det.type === 'look') looks.push(`        ${keyList(det.keywords)} : ${desc}`);
        else if (det.type === 'listen') senses.push(`    set_listen(${keyList(det.keywords)}, ${desc});`);
        else if (det.type === 'smell') senses.push(`    set_smell(${keyList(det.keywords)}, ${desc});`);
        else if (det.type === 'search') senses.push(`    set_search(${keyList(det.keywords)}, ${desc});`);
    });
    if (looks.length) body.push(`    set_items(([\n${looks.join(',\n')}\n    ]));`);
    body.push(...senses);

    // Exits & doors (directions are stored on the link, so map layout never changes them)
    const exits = exitsOf(r);
    if (exits.length) {
        body.push(`    set_exits(([\n${exits.map(e => `        ${q(e.dir)} : ROOMDIR+${q(maps.rooms[e.toId])}`).join(',\n')}\n    ]));`);
    }
    exits.forEach(e => {
        const d = e.link.door;
        if (!d || !d.active) return;
        const keyObj = d.keyObjId ? objById(d.keyObjId) : null;
        const k = keyObj ? q(keyIdOf(keyObj)) : "0";
        // set_door: doors start closed, and locked too if they have a key, unless istate says otherwise.
        let istate = "0";
        if (d.state === 'open') istate = keyObj ? "ISTATE_OPEN | ~ISTATE_LOCKED" : "ISTATE_OPEN";
        else if (d.state === 'locked') istate = "ISTATE_LOCKED";
        else if (keyObj) istate = "~ISTATE_LOCKED";
        let extra = "";
        if (d.concealed || istate !== '0') extra = `, 0, ${d.concealed ? '1' : '0'}${istate !== '0' ? ', ' + istate : ''}`;
        body.push(`    set_door(${q(d.id)}, ${q(e.dir)}, ${k}${extra});`);
        if (d.msgOpen) body.push(`    set_open(${q(d.id)}, ${q(d.msgOpen)});`);
        if (d.msgClose) body.push(`    set_close(${q(d.id)}, ${q(d.msgClose)});`);
        if (d.msgLock) body.push(`    set_lock(${q(d.id)}, ${q(d.msgLock)});`);
        if (d.msgUnlock) body.push(`    set_unlock(${q(d.id)}, ${q(d.msgUnlock)});`);
    });

    r.monsters.forEach(entry => { if (maps.mons[entry.id]) body.push(`    add_object(MONDIR+${q(maps.mons[entry.id] + '.c')}, ${q(entry.msg || '')}, RT_TRACK);`); });
    r.objects.forEach(entry => { if (maps.objs[entry.id]) body.push(`    add_object(OBJDIR+${q(maps.objs[entry.id] + '.c')}, ${q(entry.msg || '')}, RT_TRACK);`); });

    // Special features
    const inherits = ["ROOM"];
    const extraFuncs = [];
    if (r.atmos.active && r.atmos.messages.length) {
        inherits.push("ATMOS");
        body.push(`    set_atmos(${int(r.atmos.chance, 20)}, ${lpcStringArray(r.atmos.messages)}, ${r.atmos.sequential ? 1 : 0});`);
        extraFuncs.push(`void init() {\n    room::init();\n    atmos::init();\n}`);
    }
    if (r.fishing.active) {
        inherits.push("PIER");
        body.push(`    set_max_fishing(${int(r.fishing.maxFishing, 5)});`);
        body.push(`    set_chance(${int(r.fishing.chance, 4)});`);
        body.push(`    set_max_catch(${int(r.fishing.maxCatch, 5)});`);
        if (r.fishing.fish.length) body.push(`    set_fish(([${r.fishing.fish.map(fi => `${q(fi.name)}:${int(fi.strength, 1)}`).join(',')}]));`);
        extraFuncs.push(`void reset() {\n    room::reset();\n    pier::reset();\n}`);
    }
    if (r.stable.active) {
        inherits.push("STABLE");
        const horseFiles = r.stable.horses.filter(id => maps.mons[id]).map(id => `MONDIR+${q(maps.mons[id] + '.c')}`).join(', ');
        body.push(`    set_horses(({${horseFiles}}));`);
        if (r.stable.currency) body.push(`    set_currency(${q(r.stable.currency)});`);
        const list = s => `({${String(s).split(',').map(x => x.trim()).filter(Boolean).map(q).join(',')}})`;
        if (r.stable.allowed) body.push(`    set_allowed_currencies(${list(r.stable.allowed)});`);
        if (r.stable.disallowed) body.push(`    set_disallowed_currencies(${list(r.stable.disallowed)});`);
    }

    const comment = r.comments ? r.comments.split('\n').map(l => `// ${l}`).join('\n') + "\n" : "";
    const comdesc = usesMacros(r, r.lightDay.active) ? `#include <comdesc.h>\n` : '';
    return `${comment}#include "../include/include.h"\n${comdesc}${inherits.map(i => `inherit ${i};`).join('\n')}\n` +
        `void create() {\n    ::create();\n${body.join('\n')}\n}\n` +
        (extraFuncs.length ? '\n' + extraFuncs.join('\n\n') + '\n' : '');
}

/* --- ASCII map for docs/map.txt --- */
function generateASCIIMap(roomMap) {
    const zLevels = [...new Set(rooms.map(r => r.z))].sort((a, b) => b - a);
    const byId = new Map(rooms.map(r => [r.id, r]));
    const symbols = "ABCDEFGHIJKLMNOPQRSTUVWXYZ123456789abcdefghijklmnopqrstuvwxyz";
    let output = "";

    zLevels.forEach(z => {
        output += `\n=== LEVEL ${z} ===\n\n`;
        const floorRooms = rooms.filter(r => r.z === z);
        const minX = Math.min(...floorRooms.map(r => r.x)), maxX = Math.max(...floorRooms.map(r => r.x));
        const minY = Math.min(...floorRooms.map(r => r.y)), maxY = Math.max(...floorRooms.map(r => r.y));
        const gridW = Math.round((maxX - minX) / GRID) + 1, gridH = Math.round((maxY - minY) / GRID) + 1;
        const buffer = Array.from({ length: gridH * 3 + 1 }, () => Array(gridW * 6 + 1).fill(' '));
        const put = (y, x, ch) => { if (buffer[y] && x >= 0 && x < buffer[y].length) buffer[y][x] = ch; };
        const isStart = r => r === rooms[0];

        floorRooms.forEach((r, idx) => {
            const tx = Math.round((r.x - minX) / GRID) * 6, ty = Math.round((r.y - minY) / GRID) * 3;
            const symbol = isStart(r) ? '+' : (idx < symbols.length ? symbols[idx] : '*');
            put(ty, tx, '['); put(ty, tx + 1, symbol); put(ty, tx + 2, ']');
            links.forEach(l => {
                const other = l.from === r.id ? byId.get(l.to) : l.to === r.id ? byId.get(l.from) : null;
                if (!other || other.z !== z) return;
                const dx = (other.x - r.x) / GRID, dy = (other.y - r.y) / GRID;
                if (dx === 1 && dy === 0) { put(ty, tx + 3, '-'); put(ty, tx + 4, '-'); put(ty, tx + 5, '-'); }
                else if (dx === 0 && dy === 1) { put(ty + 1, tx + 1, '|'); put(ty + 2, tx + 1, '|'); }
                else if (dx === 1 && dy === 1) put(ty + 1, tx + 4, '\\');
                else if (dx === -1 && dy === 1) put(ty + 1, tx - 2, '/');
            });
        });

        output += buffer.map(row => row.join('').replace(/\s+$/, '')).join('\n') + "\n\nLegend:\n";
        floorRooms.forEach((r, i) => {
            const sym = isStart(r) ? '+' : (i < symbols.length ? symbols[i] : '*');
            output += `  [${sym}] ${r.name} (${roomMap[r.id]}.c)${isStart(r) ? ' — start room' : ''}\n`;
        });
        output += "--------------------------------------\n";
    });
    return output;
}

/* =========================================================================
   VALIDATION — problems worth knowing about before export
   ========================================================================= */
function validateProject() {
    const issues = [];
    const add = (msg, roomId) => issues.push({ msg, roomId });
    const maps = fileMaps();

    rooms.forEach(r => {
        const label = `"${r.name || '(unnamed)'}" (${maps.rooms[r.id]}.c, level ${r.z})`;
        if (!r.name.trim() || r.name.trim() === 'New Room') add(`Room ${label} still has a placeholder name.`, r.id);
        if (!r.longDesc.trim() || r.longDesc.trim() === 'A generic room.') add(`Room ${label} has no real description.`, r.id);

        const seenDirs = {};
        exitsOf(r).forEach(e => {
            if (seenDirs[e.dir]) add(`Room ${label} has two "${e.dir}" exits — only one will work.`, r.id);
            seenDirs[e.dir] = true;
        });
        const doorIds = {};
        exitsOf(r).filter(e => e.link.door.active).forEach(e => {
            const id = e.link.door.id.trim().toLowerCase();
            if (!id) add(`Room ${label} has a door (${e.dir}) with no door ID.`, r.id);
            else if (doorIds[id]) add(`Room ${label} has two doors called "${id}" — players can't tell them apart. Rename one in the door editor.`, r.id);
            doorIds[id] = true;
        });
        if (r.atmos.active && !r.atmos.messages.length) add(`Room ${label} has atmospheric messages enabled but none added (it will be skipped).`, r.id);
        if (r.stable.active && !r.stable.horses.length) add(`Room ${label} is a stable with no horses.`, r.id);
        macroIssues(r, `Room ${label}`).forEach(msg => add(msg, r.id));
    });

    // Reachability from the start room
    if (rooms.length) {
        const seen = new Set([rooms[0].id]);
        const queue = [rooms[0]];
        while (queue.length) {
            const r = queue.shift();
            exitsOf(r).forEach(e => { if (!seen.has(e.toId)) { seen.add(e.toId); queue.push(roomById(e.toId)); } });
        }
        rooms.filter(r => !seen.has(r.id)).forEach(r => add(`Room "${r.name}" (${maps.rooms[r.id]}.c) can't be reached from the start room "${rooms[0].name}".`, r.id));
    }

    // Duplicate primary ids
    const dupCheck = (list, kind) => {
        const byPrime = {};
        list.forEach(x => { const p = primaryId(x.idName); (byPrime[p] = byPrime[p] || []).push(x); });
        Object.entries(byPrime).filter(([, xs]) => xs.length > 1).forEach(([p, xs]) =>
            add(`${xs.length} ${kind} share the ID "${p}" (${xs.map(x => x.short).join(', ')}). They export as separate files, but players can't tell them apart by name.`));
    };
    dupCheck(objectLibrary, 'objects');
    objectLibrary.forEach(o => macroIssues(o, `Object "${o.short}"`).forEach(msg => add(msg)));
    monsterLibrary.forEach(m => macroIssues(m, `Monster "${m.short}"`).forEach(msg => add(msg)));
    dupCheck(monsterLibrary, 'monsters');

    // Keys that are needed but never placed anywhere
    const placed = new Set();
    rooms.forEach(r => r.objects.forEach(e => placed.add(e.id)));
    monsterLibrary.forEach(m => {
        const used = rooms.some(r => r.monsters.some(e => e.id === m.id));
        if (used) m.inventory.forEach(id => placed.add(id));
    });
    const keyNeeds = [];
    links.forEach(l => {
        if (l.door.active && l.door.state === 'locked') {
            const a = roomById(l.from), b = roomById(l.to);
            if (!l.door.keyObjId) keyNeeds.push({ msg: `The locked door between "${a.name}" and "${b.name}" has no key, so it can only be picked.`, roomId: a.id });
            else keyNeeds.push({ keyId: l.door.keyObjId, where: `the locked door between "${a.name}" and "${b.name}"`, roomId: a.id });
        }
    });
    objectLibrary.forEach(o => {
        if (o.type === 'container' && o.lockable && o.startsLocked && o.contKeyObjId) keyNeeds.push({ keyId: o.contKeyObjId, where: `the locked container "${o.short}"` });
    });
    keyNeeds.forEach(k => {
        if (k.msg) return add(k.msg, k.roomId);
        const key = objById(k.keyId);
        if (key && !placed.has(key.id)) add(`Key "${key.short}" opens ${k.where}, but it isn't placed in any room or carried by any placed monster.`, k.roomId);
    });

    // Library entries never used
    const usedMons = new Set();
    rooms.forEach(r => { r.monsters.forEach(e => usedMons.add(e.id)); r.stable.horses.forEach(id => usedMons.add(id)); });
    const unusedMons = monsterLibrary.filter(m => !usedMons.has(m.id));
    if (unusedMons.length) add(`${unusedMons.length} monster(s) are defined but not placed in any room: ${unusedMons.map(m => m.short).join(', ')}.`);

    return issues;
}

/* =========================================================================
   EXPORT
   ========================================================================= */
function collectExportFiles() {
    const maps = fileMaps();
    const area = makeSafe(exportSettings.areaName || "area");
    const files = [];
    files.push({ path: `${area}/include/include.h`, data: genInclude() });
    objectLibrary.forEach(o => files.push({ path: `${area}/obj/${maps.objs[o.id]}.c`, data: genObject(o, maps) }));
    monsterLibrary.forEach(m => files.push({ path: `${area}/mon/${maps.mons[m.id]}.c`, data: genMonster(m, maps) }));
    rooms.forEach(r => files.push({ path: `${area}/rooms/${maps.rooms[r.id]}.c`, data: genRoom(r, maps) }));
    files.push({ path: `${area}/docs/map.txt`, data: generateASCIIMap(maps.rooms) });

    const totalMonsters = rooms.reduce((acc, r) => acc + r.monsters.length, 0);
    const totalObjects = rooms.reduce((acc, r) => acc + r.objects.length, 0);
    files.push({ path: `${area}/docs/stats.txt`, data:
`Project Statistics
==================
Area Name:  ${exportSettings.areaName}
Base Path:  ${exportSettings.basePath}
Base Level: ${exportSettings.baseLevel}

Counts
------
Total Rooms:        ${rooms.length}
Placed Monsters:    ${totalMonsters}
Placed Objects:     ${totalObjects}
Unique Monster Defs:${monsterLibrary.length}
Unique Object Defs: ${objectLibrary.length}
` });
    return { area, files };
}

function exportLPC() {
    commit();
    const issues = validateProject();
    if (issues.length) openCheckModal(issues, true);
    else doExport();
}

function doExport() {
    const { area, files } = collectExportFiles();
    saveBlob(makeZip(files), `${area}.zip`);
    toast(`Exported ${area}.zip (${files.length} files)`, 'success');
}
