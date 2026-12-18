'use strict';
/* =========================================================================
   STATE — project data, migrations, exits, undo/redo, autosave
   ========================================================================= */

const PROJECT_VERSION = 9;
const AUTOSAVE_KEY = 'tusk-autosave';
const SAVED_HASH_KEY = 'tusk-saved-hash';

let rooms = [];
let links = [];
let objectLibrary = [];
let monsterLibrary = [];
let exportSettings = { areaName: "new_area", basePath: "/d/domain/new_area/", baseLevel: 5 };
let nextSeq = 1;            // per-entity creation counter; gives stable file-name suffixes

let activeRoom = null;
let currentZ = 0;
let roomClipboard = null;

/* --- Lookups --- */
const roomById = id => rooms.find(r => r.id === id);
const objById  = id => objectLibrary.find(o => o.id === id);
const monById  = id => monsterLibrary.find(m => m.id === id);
const linkById = id => links.find(l => l.id === id);
function primaryId(idName) { return (String(idName ?? '').split(',')[0] || '').trim().toLowerCase(); }
function roomAt(x, y, z) { return rooms.find(r => r.x === x && r.y === y && r.z === z); }
function linkBetween(a, b) { return links.find(l => (l.from === a.id && l.to === b.id) || (l.from === b.id && l.to === a.id)); }
function normDir(d) { d = String(d ?? '').trim().toLowerCase(); return DIR_ALIASES[d] || d; }

/** Compass direction from r1 to r2 based on map position (used for digging and migrating old saves). */
function geomDir(r1, r2) {
    if (r2.z > r1.z) return "up";
    if (r2.z < r1.z) return "down";
    if (r2.y < r1.y) return r2.x < r1.x ? "northwest" : r2.x > r1.x ? "northeast" : "north";
    if (r2.y > r1.y) return r2.x < r1.x ? "southwest" : r2.x > r1.x ? "southeast" : "south";
    if (r2.x > r1.x) return "east";
    if (r2.x < r1.x) return "west";
    return "out";
}

/**
 * Every exit leading OUT of a room: [{ dir, toId, link }].
 * Each link stores dirFrom (exit name in the `from` room) and dirTo (exit name in the `to` room).
 * An empty direction means there is no exit on that side, i.e. the link is one-way.
 */
function exitsOf(room) {
    const out = [];
    links.forEach(l => {
        if (l.from === room.id && l.dirFrom) out.push({ dir: l.dirFrom, toId: l.to, link: l });
        if (l.to === room.id && l.dirTo) out.push({ dir: l.dirTo, toId: l.from, link: l });
    });
    return out;
}
/** One-way links that lead INTO a room with no exit back: [{ fromId, dir, link }]. */
function incomingOnlyOf(room) {
    const out = [];
    links.forEach(l => {
        if (l.to === room.id && !l.dirTo && l.dirFrom) out.push({ fromId: l.from, dir: l.dirFrom, link: l });
        if (l.from === room.id && !l.dirFrom && l.dirTo) out.push({ fromId: l.to, dir: l.dirTo, link: l });
    });
    return out;
}
/** Direction of the exit for `room`'s side of a link ('' if none). */
function sideDir(link, room) { return link.from === room.id ? link.dirFrom : link.dirTo; }

/* --- Factories --- */
function createRoom(x, y, z, name, props) {
    const r = { id: uid('r'), seq: nextSeq++, x, y, z, name, longDesc: "A generic room.", terrain: "indoor", comments: "", details: [], monsters: [], objects: [], file: "" };
    if (props) Object.assign(r, deepClone(props));
    migrateRoom(r);
    rooms.push(r);
    return r;
}

function createObjectDef(idName, short, type, subtype) {
    const obj = { id: uid('o'), seq: nextSeq++, idName, short, long: `It is ${short}.`, type, subtype, material: "plate", keyId: "" };
    migrateObject(obj);
    objectLibrary.push(obj);
    return obj;
}

function createMonsterDef(idName, short, race, cls) {
    const m = { id: uid('m'), seq: nextSeq++, idName, short, long: `A ${String(race).toLowerCase()}.`, race, class: cls, levelAdj: 0, gender: "neuter", alignment: 0, inventory: [] };
    migrateMonster(m);
    monsterLibrary.push(m);
    return m;
}

function newLink(fromRoom, toRoom, dirFrom, dirTo) {
    const l = { id: uid('l'), from: fromRoom.id, to: toRoom.id, dirFrom: dirFrom || "", dirTo: dirTo || "", door: { active: false } };
    migrateLink(l);
    links.push(l);
    return l;
}

/* --- Backward-compatible migration (safe to run repeatedly) --- */
function def(o, k, v) { if (o[k] === undefined || o[k] === null) o[k] = v; }

/** Description variations (DAYCHANGE etc., see macros.js) stored on a room, monster or object. */
function migrateMacros(o) {
    if (!o.macros || typeof o.macros !== 'object' || Array.isArray(o.macros)) o.macros = {};
    Object.keys(o.macros).forEach(k => {
        const m = o.macros[k];
        const T = m && MACRO_TYPES[m.type];
        if (!T) { delete o.macros[k]; return; }
        if (T.map) {
            if (!Array.isArray(m.entries)) m.entries = [];
            m.entries = m.entries.map(e => ({ key: String(e.key ?? '').trim().toLowerCase(), text: String(e.text ?? '') }));
            if (!m.entries.some(e => e.key === 'default')) m.entries.push({ key: 'default', text: '' });
        } else {
            m.values = T.slots.map((_, i) => String((m.values || [])[i] ?? ''));
        }
    });
    def(o, 'macroSeq', 1);
    const maxMacro = Math.max(0, ...Object.keys(o.macros).map(k => int(k, 0)));
    if (o.macroSeq <= maxMacro) o.macroSeq = maxMacro + 1;
}

function migrateObject(obj) {
    obj.id = String(obj.id);
    if (obj.seq === undefined) obj.seq = nextSeq++;
    def(obj, 'idName', 'item'); def(obj, 'short', 'an item'); def(obj, 'long', '');
    def(obj, 'type', 'simple'); def(obj, 'subtype', ''); def(obj, 'material', 'plate');
    migrateMacros(obj);
    def(obj, 'levelAdj', 0); def(obj, 'keyId', ''); def(obj, 'weightAdj', 0); def(obj, 'valueAdj', 0); def(obj, 'questItem', false);
    // Weapon
    def(obj, 'ac', 0); def(obj, 'skillLevel', 0); def(obj, 'decayRate', 0); def(obj, 'poisoned', false); def(obj, 'poisonAmount', 10);
    def(obj, 'wieldMsg', ''); def(obj, 'unwieldMsg', '');
    // Armour
    def(obj, 'acAdj', 0); def(obj, 'raceOverride', ''); def(obj, 'wearMsg', ''); def(obj, 'removeMsg', '');
    if (RACE_FIXES[obj.raceOverride]) obj.raceOverride = RACE_FIXES[obj.raceOverride];
    // Container / bag
    def(obj, 'maxCapacity', 200); def(obj, 'closeable', true); def(obj, 'startsClosed', true); def(obj, 'lockable', false);
    def(obj, 'contKeyObjId', ''); def(obj, 'startsLocked', false); def(obj, 'closedLong', ''); def(obj, 'openString', ''); def(obj, 'contMsg', '');
    obj.contKeyObjId = obj.contKeyObjId ? String(obj.contKeyObjId) : '';
}

function migrateMonster(m) {
    m.id = String(m.id);
    if (m.seq === undefined) m.seq = nextSeq++;
    def(m, 'idName', 'monster'); def(m, 'short', 'a monster'); def(m, 'long', '');
    def(m, 'race', 'Human'); def(m, 'class', 'None'); def(m, 'gender', 'neuter'); def(m, 'alignment', 0);
    if (RACE_FIXES[m.race]) m.race = RACE_FIXES[m.race];
    if (m.levelAdj === undefined) {
        // Very old saves stored an absolute level instead of an adjustment.
        m.levelAdj = (m.level !== undefined) ? int(m.level) - int(exportSettings.baseLevel, 5) : 0;
    }
    m.levelAdj = int(m.levelAdj);
    m.alignment = int(m.alignment);
    def(m, 'inventory', []); m.inventory = m.inventory.map(String);
    def(m, 'spells', []); def(m, 'mechanics', []);
    def(m, 'speechOut', ''); def(m, 'speechIn', ''); def(m, 'speechChance', 5); def(m, 'speechLang', 'common');
    def(m, 'isMount', false);
    def(m, 'talk', []);
    if (!Array.isArray(m.talk)) m.talk = [];
    m.talk = m.talk.map(pg => ({ options: (Array.isArray(pg && pg.options) ? pg.options : []).map(o => ({
        player: String(o.player ?? ''),
        npc: Array.isArray(o.npc) ? o.npc.join('\n') : String(o.npc ?? ''),
        target: int(o.target, -1),
    })) }));
    migrateMacros(m);
    m.mechanics.forEach(mech => {
        def(mech, 'priority', 1); def(mech, 'cooldown', 2); def(mech, 'initial_cooldown', 0); def(mech, 'global_cooldown', 0);
        def(mech, 'condition', ''); def(mech, 'cast_time', 0); def(mech, 'interrupt', 0); def(mech, 'message', ''); def(mech, 'lockout', 0);
    });
}

function migrateRoom(r) {
    r.id = String(r.id);
    if (r.seq === undefined) r.seq = nextSeq++;
    def(r, 'name', 'Room'); def(r, 'longDesc', ''); def(r, 'terrain', 'indoor'); def(r, 'comments', ''); def(r, 'file', '');
    def(r, 'light', 1); def(r, 'nightLight', ''); def(r, 'path', 0); def(r, 'combatModifier', 0); def(r, 'height', 0);
    def(r, 'noPick', false); def(r, 'noPickMsg', '');
    def(r, 'atmos', { active: false, chance: 20, sequential: false, messages: [] });
    def(r, 'fishing', { active: false, maxFishing: 5, chance: 4, maxCatch: 5, fish: [] });
    def(r, 'stable', { active: false, horses: [], currency: "", allowed: "", disallowed: "" });
    r.stable.horses = (r.stable.horses || []).map(String);
    if (!Array.isArray(r.details)) r.details = [];
    r.details = r.details.filter(d => d && typeof d === 'object').map(d => ({
        type: ['look', 'listen', 'smell', 'search'].includes(d.type) ? d.type : 'look',
        keywords: Array.isArray(d.keywords) ? d.keywords.join(', ') : String(d.keywords ?? ''),
        desc: String(d.desc ?? ''),
    }));
    if (!Array.isArray(r.objects)) r.objects = [];
    if (!Array.isArray(r.monsters)) r.monsters = [];
    r.objects = r.objects.map(o => (o && typeof o === 'object') ? { id: String(o.id), msg: o.msg || "" } : { id: String(o), msg: "" });
    r.monsters = r.monsters.map(m => {
        if (m && typeof m === 'object' && m.idName !== undefined) {
            // Very old saves embedded full monster definitions in rooms: move them into the library.
            const id = String(m.id);
            if (!monsterLibrary.some(x => x.id === id)) { const copy = deepClone(m); migrateMonster(copy); monsterLibrary.push(copy); }
            return { id, msg: "" };
        }
        return (m && typeof m === 'object') ? { id: String(m.id), msg: m.msg || "" } : { id: String(m), msg: "" };
    });
    if (r.nightLight !== '' && !Number.isFinite(parseFloat(r.nightLight))) r.nightLight = '';
    migrateMacros(r);
    def(r, 'lightDay', { active: false, values: [0, 1, 2, 1] });
}

function migrateLink(l) {
    def(l, 'id', uid('l'));
    l.from = String(l.from); l.to = String(l.to);
    if (l.dirFrom === undefined || l.dirTo === undefined) {
        // Older saves derived exit names from map positions; freeze them now so dragging rooms never changes exits.
        // Fill in only the side that is missing (an explicit "" means one-way and is kept).
        const a = roomById(l.from), b = roomById(l.to);
        if (l.dirFrom === undefined) l.dirFrom = (a && b) ? geomDir(a, b) : "";
        if (l.dirTo === undefined) l.dirTo = (a && b) ? geomDir(b, a) : "";
    }
    l.dirFrom = l.dirFrom ? normDir(l.dirFrom) : "";
    l.dirTo = l.dirTo ? normDir(l.dirTo) : "";
    if (!l.door) l.door = { active: false };
    const d = l.door;
    def(d, 'active', false);
    def(d, 'id', 'door');
    def(d, 'state', 'closed');
    if (d.keyObjId === undefined) {
        if (d.key) {
            let existing = objectLibrary.find(o => o.type === 'key' && o.keyId === d.key);
            if (!existing) { existing = createObjectDef(d.key, "a " + d.key, "key", ""); existing.keyId = d.key; }
            d.keyObjId = existing.id;
        } else d.keyObjId = "";
    }
    d.keyObjId = d.keyObjId ? String(d.keyObjId) : "";
    def(d, 'concealed', false);
    def(d, 'msgOpen', ''); def(d, 'msgClose', ''); def(d, 'msgLock', ''); def(d, 'msgUnlock', '');
}

/* --- Project (de)serialisation --- */
function projectData() {
    return { version: PROJECT_VERSION, rooms, links, objectLibrary, monsterLibrary, exportSettings, nextSeq };
}
function snapshotString() { return JSON.stringify(projectData()); }

/**
 * Replace the whole project with data `d` (from a file, autosave, undo or a cancelled modal).
 * Throws if the data is not a usable project.
 */
function loadData(d, opts = {}) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.rooms) || d.rooms.length === 0) throw new Error("This file doesn't contain any rooms.");
    const prevActiveId = opts.activeId ?? (activeRoom && activeRoom.id);
    exportSettings = Object.assign({ areaName: "new_area", basePath: "/d/domain/new_area/", baseLevel: 5 }, d.exportSettings || {});
    nextSeq = int(d.nextSeq, 1);
    // Ids are used inside the editor's onclick handlers, so keep them to safe characters.
    const badIds = [...d.rooms, ...(d.objectLibrary || []), ...(d.monsterLibrary || []), ...(d.links || [])]
        .map(x => x && x.id).filter(id => id !== undefined && !/^[A-Za-z0-9_.-]+$/.test(String(id)));
    if (badIds.length) throw new Error(`These ids contain characters other than letters, digits, _ . - : ${badIds.slice(0, 5).map(String).join(', ')}`);
    const missingPos = d.rooms.filter(r => !r || !['x', 'y', 'z'].every(k => Number.isFinite(Number(r[k]))));
    if (missingPos.length) throw new Error(`${missingPos.length} room(s) are missing numeric x / y / z coordinates (e.g. "${(missingPos[0] && missingPos[0].name) || '?'}").`);
    d.rooms.forEach(r => { r.x = Number(r.x); r.y = Number(r.y); r.z = Number(r.z); });
    rooms = d.rooms;
    links = Array.isArray(d.links) ? d.links : [];
    objectLibrary = Array.isArray(d.objectLibrary) ? d.objectLibrary : [];
    monsterLibrary = Array.isArray(d.monsterLibrary) ? d.monsterLibrary : [];

    // Make sure stored seqs never collide with newly assigned ones.
    const maxSeq = Math.max(0, ...[...rooms, ...objectLibrary, ...monsterLibrary].map(x => int(x.seq, 0)));
    nextSeq = Math.max(nextSeq, maxSeq + 1);

    objectLibrary.forEach(migrateObject);
    monsterLibrary.forEach(migrateMonster);
    rooms.forEach(migrateRoom);
    links.forEach(migrateLink);
    links = links.filter(l => roomById(l.from) && roomById(l.to) && l.from !== l.to);
    purgeDanglingRefs();

    activeRoom = (prevActiveId && opts.keepView !== false && roomById(prevActiveId)) || rooms[0];
    if (!opts.keepView || !rooms.some(r => r.z === currentZ)) currentZ = activeRoom.z;
    if (!opts.keepView && typeof centerOn === 'function') centerOn(activeRoom);
    if (typeof syncSettingsInputs === 'function') syncSettingsInputs();
    if (typeof syncUI === 'function') syncUI();
}

/** Remove references to library entries that no longer exist. */
function purgeDanglingRefs() {
    const objIds = new Set(objectLibrary.map(o => o.id));
    const monIds = new Set(monsterLibrary.map(m => m.id));
    rooms.forEach(r => {
        r.objects = r.objects.filter(e => objIds.has(e.id));
        r.monsters = r.monsters.filter(e => monIds.has(e.id));
        r.stable.horses = r.stable.horses.filter(id => monIds.has(id));
    });
    monsterLibrary.forEach(m => { m.inventory = m.inventory.filter(id => objIds.has(id)); });
    objectLibrary.forEach(o => { if (o.contKeyObjId && !objIds.has(o.contKeyObjId)) o.contKeyObjId = ""; });
    links.forEach(l => { if (l.door.keyObjId && !objIds.has(l.door.keyObjId)) l.door.keyObjId = ""; });
}

/* =========================================================================
   UNDO / REDO / AUTOSAVE
   Every change calls markDirty(). After a short idle the whole project is
   snapshotted; if it differs from the last snapshot it becomes an undo step
   and is autosaved to localStorage.
   ========================================================================= */
let undoStack = [], redoStack = [];
let lastSnap = null;
let commitTimer = null;
let savedHash = localStorage.getItem(SAVED_HASH_KEY) || null;
let modalSession = null;   // set while a modal is open; commits wait until it closes

function markDirty() {
    clearTimeout(commitTimer);
    commitTimer = setTimeout(commit, 350);
}

function commit() {
    clearTimeout(commitTimer); commitTimer = null;
    if (modalSession) return;
    const s = snapshotString();
    if (s === lastSnap) return;
    if (lastSnap !== null) {
        undoStack.push({ snap: lastSnap, activeId: activeRoom && activeRoom.id });
        if (undoStack.length > 200) undoStack.shift();
    }
    redoStack = [];
    lastSnap = s;
    autosave();
    afterCommit();
}

/** Start a fresh history (after loading or creating a project). */
function resetHistory() {
    undoStack = []; redoStack = [];
    lastSnap = snapshotString();
    autosave();
    afterCommit();
}

function undo() {
    if (modalSession) return;
    commit();
    if (!undoStack.length) { toast("Nothing to undo"); return; }
    redoStack.push({ snap: lastSnap, activeId: activeRoom && activeRoom.id });
    const step = undoStack.pop();
    lastSnap = step.snap;
    loadData(JSON.parse(lastSnap), { keepView: true, activeId: step.activeId });
    autosave(); afterCommit();
}
function redo() {
    if (modalSession) return;
    commit();
    if (!redoStack.length) { toast("Nothing to redo"); return; }
    undoStack.push({ snap: lastSnap, activeId: activeRoom && activeRoom.id });
    const step = redoStack.pop();
    lastSnap = step.snap;
    loadData(JSON.parse(lastSnap), { keepView: true, activeId: step.activeId });
    autosave(); afterCommit();
}

function autosave() {
    try { localStorage.setItem(AUTOSAVE_KEY, lastSnap); }
    catch (e) { console.warn("Autosave failed", e); }
}
function isDirty() { return lastSnap !== null && hashStr(lastSnap) !== savedHash; }
function markSaved() {
    commit();
    savedHash = hashStr(lastSnap);
    try { localStorage.setItem(SAVED_HASH_KEY, savedHash); } catch (e) { /* ignore */ }
    afterCommit();
}
function afterCommit() {
    if (typeof updateStatus === 'function') updateStatus();
    if (typeof refreshPreviewIfVisible === 'function') refreshPreviewIfVisible();
}

/* --- New / save / load project files --- */
function buildStarterProject() {
    rooms = []; links = []; objectLibrary = []; monsterLibrary = [];
    exportSettings = { areaName: "new_area", basePath: "/d/domain/new_area/", baseLevel: 5 };
    nextSeq = 1;
    activeRoom = createRoom(0, 0, 0, "The Start");
    createObjectDef("sword", "a rusty sword", "weapon", "blade");
    createMonsterDef("guard", "a guard", "Human", "Fighter");
    currentZ = 0;
}

function newProject() {
    if (isDirty() && !confirm("Start a new project? Unsaved changes to the current project will be lost (save it as JSON first if you need it).")) return;
    buildStarterProject();
    if (typeof centerOn === 'function') centerOn(activeRoom);
    syncSettingsInputs();
    syncUI();
    resetHistory();
    markSaved();
    toast("New project started");
}

function downloadJSON() {
    commit();
    const name = makeSafe(exportSettings.areaName || 'mud') + '.json';
    saveBlob(new Blob([JSON.stringify(projectData(), null, 1)], { type: 'application/json' }), name);
    markSaved();
    toast(`Saved ${name}`, 'success');
}

function importData() {
    if (isDirty() && !confirm("Load a project? Unsaved changes to the current project will be lost.")) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
            let data;
            try { data = JSON.parse(ev.target.result); }
            catch (err) { alert(`Couldn't read "${file.name}": it isn't valid JSON.\n\n${err.message}`); return; }
            const backup = snapshotString();
            try {
                loadData(data, { keepView: false, activeId: null });
            } catch (err) {
                loadData(JSON.parse(backup), { keepView: true });
                alert(`Couldn't load "${file.name}": ${err.message}\n\nYour current project was left unchanged.`);
                return;
            }
            resetHistory();
            markSaved();
            toast(`Loaded ${file.name} (${rooms.length} rooms)`, 'success');
        };
        reader.onerror = () => alert(`Couldn't read "${file.name}".`);
        reader.readAsText(file);
    };
    input.click();
}
