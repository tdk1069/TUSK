'use strict';
/* =========================================================================
   UI — sidebar, lists, modals, editors, LPC preview
   ========================================================================= */
const $ = id => document.getElementById(id);
const optionList = (values, selected) => values.map(v => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(v)}</option>`).join('');
/** Like optionList, but keeps an unknown current value selectable instead of silently showing the first option. */
const optionListKeep = (values, selected) => optionList(selected && !values.includes(selected) ? [selected, ...values] : values, selected);
const checkbox = (checked, onchange, label) => `<label class="check"><input type="checkbox" ${checked ? 'checked' : ''} onchange="${onchange}"> ${label}</label>`;

function getAlignLabel(val) {
    val = int(val);
    const closest = ALIGN_KEYS.reduce((prev, curr) => Math.abs(curr - val) < Math.abs(prev - val) ? curr : prev);
    return ALIGN_MAP[closest];
}

/* =========================================================================
   TABS & SIDEBAR
   ========================================================================= */
let currentTab = 'basic';
function showTab(tabId) {
    currentTab = tabId;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === 'tab-' + tabId));
    refreshLists();
    if (tabId === 'lpc') renderPreview();
}

function syncSettingsInputs() {
    $('area-name').value = exportSettings.areaName;
    $('base-path').value = exportSettings.basePath;
    $('base-level').value = exportSettings.baseLevel;
}

function syncUI() {
    if (!activeRoom) return;
    migrateRoom(activeRoom);
    $('r-name').value = activeRoom.name;
    $('r-long').value = activeRoom.longDesc;
    $('r-terrain').value = activeRoom.terrain;
    $('r-path').value = activeRoom.path;
    $('r-light').value = activeRoom.light;
    $('r-lightday').checked = activeRoom.lightDay.active;
    activeRoom.lightDay.values.forEach((v, i) => $('r-ld' + i).value = v);
    $('r-lightday-row').style.display = activeRoom.lightDay.active ? 'flex' : 'none';
    $('r-light').disabled = activeRoom.lightDay.active;
    $('r-nightlight').value = activeRoom.nightLight;
    $('r-combatmod').value = activeRoom.combatModifier;
    $('r-height').value = activeRoom.height;
    $('r-file').value = activeRoom.file;
    $('r-nopick').checked = activeRoom.noPick;
    $('r-nopickmsg').value = activeRoom.noPickMsg;
    $('nopick-msg-row').style.display = activeRoom.noPick ? 'block' : 'none';
    $('r-long-bar').innerHTML = macroToolbar('room-long');
    renderMacroUI('room-long');
    updateFileHint();
    refreshLists();
    draw();
    updateStatus();
    refreshPreviewIfVisible();
}

function updateFileHint() {
    const fname = fileMaps().rooms[activeRoom.id];
    $('r-file').placeholder = `auto: ${fname}`;
    $('room-file-hint').textContent = `${fname}.c`;
}

function syncRoom() {
    activeRoom.name = $('r-name').value;
    activeRoom.longDesc = $('r-long').value;
    activeRoom.terrain = $('r-terrain').value;
    activeRoom.path = int($('r-path').value);
    activeRoom.light = int($('r-light').value);
    activeRoom.lightDay.active = $('r-lightday').checked;
    activeRoom.lightDay.values = [0, 1, 2, 3].map(i => int($('r-ld' + i).value));
    $('r-lightday-row').style.display = activeRoom.lightDay.active ? 'flex' : 'none';
    $('r-light').disabled = activeRoom.lightDay.active;
    activeRoom.nightLight = $('r-nightlight').value === '' ? '' : int($('r-nightlight').value);
    activeRoom.combatModifier = int($('r-combatmod').value);
    activeRoom.height = int($('r-height').value);
    activeRoom.file = $('r-file').value.trim();
    activeRoom.noPick = $('r-nopick').checked;
    activeRoom.noPickMsg = $('r-nopickmsg').value;
    $('nopick-msg-row').style.display = activeRoom.noPick ? 'block' : 'none';
    renderMacroUI('room-long');
    updateFileHint();
    draw();
}

function updateStatus() {
    if (!activeRoom) return;
    const onLevel = rooms.filter(r => r.z === currentZ).length;
    const dirty = isDirty();
    $('level-label').textContent = `Level ${currentZ}`;
    $('statusbar').innerHTML =
        `<span>Level <b>${currentZ}</b> · ${onLevel} of ${rooms.length} rooms</span>` +
        `<span>Room: <b>${esc(activeRoom.name)}</b> <span class="muted">(${esc(fileMaps().rooms[activeRoom.id])}.c)</span></span>` +
        `<span class="${dirty ? 'warn' : 'ok'}">${dirty ? '● Unsaved changes (autosaved in this browser)' : '✓ Saved'}</span>` +
        `<span class="muted">Undo ${undoStack.length} · Redo ${redoStack.length}</span>` +
        `<span class="muted"><a href="#" onclick="openHelpModal(); return false;">? Shortcuts</a></span>`;
    $('file-tab-btn').textContent = dirty ? 'File ●' : 'File';
}

/* --- Lists in the sidebar --- */
function refreshLists() {
    if (!activeRoom) return;
    renderExitList();

    $('detail-list').innerHTML = activeRoom.details.map((d, i) =>
        `<div class="list-item" onclick="openDetailModal(${i})">
            <div class="ellipsis"><span class="badge">${esc(d.type.toUpperCase())}</span><h4 style="display:inline">${esc(d.keywords)}</h4></div>
            <button class="btn-red btn-sm" title="Remove" onclick="event.stopPropagation(); activeRoom.details.splice(${i},1); refreshLists(); draw();">✕</button>
        </div>`).join('') || `<div class="empty">No details yet. Add things players can look at, listen to, smell or search.</div>`;

    // Room contents
    $('room-obj-list').innerHTML = activeRoom.objects.map((entry, i) => {
        const o = objById(entry.id);
        return o ? `<div class="list-item static">
            <div class="row-between"><span>${esc(o.short)} <span class="muted">(${esc(o.type)})</span></span>
                <button class="btn-red btn-sm" onclick="activeRoom.objects.splice(${i},1); refreshLists(); draw();">✕</button></div>
            <input type="text" class="small" placeholder="Reset message (optional)" value="${esc(entry.msg)}" oninput="activeRoom.objects[${i}].msg=this.value">
        </div>` : '';
    }).join('') || `<div class="empty">Nothing placed in this room.</div>`;
    $('room-obj-select').innerHTML = objectLibrary.map(o => `<option value="${o.id}">${esc(o.short)} [${esc(primaryId(o.idName))}]</option>`).join('');

    $('room-mon-list').innerHTML = activeRoom.monsters.map((entry, i) => {
        const m = monById(entry.id);
        return m ? `<div class="list-item static">
            <div class="row-between"><span>${esc(m.short)}</span>
                <button class="btn-red btn-sm" onclick="activeRoom.monsters.splice(${i},1); refreshLists(); draw();">✕</button></div>
            <input type="text" class="small" placeholder="Reset message (optional)" value="${esc(entry.msg)}" oninput="activeRoom.monsters[${i}].msg=this.value">
        </div>` : '';
    }).join('') || `<div class="empty">No monsters in this room.</div>`;
    $('room-mon-select').innerHTML = monsterLibrary.map(m => `<option value="${m.id}">${esc(m.short)} [${esc(primaryId(m.idName))}]</option>`).join('');

    renderLibraries();
    renderSpecialFeatures();
}

function usageCount(kind, id) {
    let n = 0;
    if (kind === 'obj') {
        rooms.forEach(r => n += r.objects.filter(e => e.id === id).length);
        monsterLibrary.forEach(m => n += m.inventory.filter(x => x === id).length);
        links.forEach(l => { if (l.door.keyObjId === id) n++; });
        objectLibrary.forEach(o => { if (o.contKeyObjId === id) n++; });
    } else {
        rooms.forEach(r => { n += r.monsters.filter(e => e.id === id).length; n += r.stable.horses.filter(x => x === id).length; });
    }
    return n;
}

function renderLibraries() {
    const objFilter = ($('obj-filter').value || '').toLowerCase();
    const monFilter = ($('mon-filter').value || '').toLowerCase();
    const match = (x, f) => !f || `${x.idName} ${x.short} ${x.type || ''} ${x.race || ''} ${x.class || ''}`.toLowerCase().includes(f);

    $('global-obj-list').innerHTML = objectLibrary.filter(o => match(o, objFilter)).map(o => {
        const uses = usageCount('obj', o.id);
        return `<div class="list-item" onclick="openObjectModal('${o.id}')">
            <div class="ellipsis"><h4>${esc(o.short)}</h4><span>${esc(primaryId(o.idName))} · ${esc(o.type)}${o.subtype ? ' / ' + esc(o.subtype) : ''} · ${uses ? `used ${uses}×` : '<i>unused</i>'}</span></div>
            <div class="btn-group">
                <button class="btn-grey btn-sm" title="Duplicate" onclick="event.stopPropagation(); cloneObjectDef('${o.id}')">⧉</button>
                <button class="btn-red btn-sm" title="Delete" onclick="event.stopPropagation(); deleteObjectDef('${o.id}')">✕</button>
            </div></div>`;
    }).join('') || `<div class="empty">${objectLibrary.length ? 'No matches.' : 'No objects yet.'}</div>`;

    $('global-mon-list').innerHTML = monsterLibrary.filter(m => match(m, monFilter)).map(m => {
        const uses = usageCount('mon', m.id);
        return `<div class="list-item" onclick="openMonsterModal('${m.id}')">
            <div class="ellipsis"><h4>${esc(m.short)}</h4><span>${esc(primaryId(m.idName))} · Lvl ${esc(getLevelStr(m.levelAdj))} · ${esc(m.race)} ${esc(m.class)}${m.isMount ? ' · Mount' : ''} · ${uses ? `used ${uses}×` : '<i>unused</i>'}</span></div>
            <div class="btn-group">
                <button class="btn-grey btn-sm" title="Duplicate" onclick="event.stopPropagation(); cloneMonsterDef('${m.id}')">⧉</button>
                <button class="btn-red btn-sm" title="Delete" onclick="event.stopPropagation(); deleteMonsterDef('${m.id}')">✕</button>
            </div></div>`;
    }).join('') || `<div class="empty">${monsterLibrary.length ? 'No matches.' : 'No monsters yet.'}</div>`;
}

/* --- Exits --- */
function renderExitList() {
    const maps = fileMaps();
    const counts = {};
    exitsOf(activeRoom).forEach(e => counts[e.dir] = (counts[e.dir] || 0) + 1);
    let html = exitsOf(activeRoom).map(e => {
        const other = roomById(e.toId);
        const back = sideDir(e.link, other);
        const d = e.link.door;
        const dupe = counts[e.dir] > 1 ? `<span class="warn" title="Two exits share this direction">⚠</span>` : '';
        return `<div class="exit-row">
            <span class="exit-dir">${dupe}${esc(e.dir)}</span>
            <span class="exit-dest"><a href="#" onclick="selectRoom(roomById('${other.id}')); return false;" title="${esc(maps.rooms[other.id])}.c">${esc(other.name)}</a>${other.z !== activeRoom.z ? ` <span class="muted">(L${other.z})</span>` : ''}${back ? '' : ' <span class="muted" title="No exit back">→ one-way</span>'}</span>
            <button class="btn-sm ${d.active ? 'btn-blue' : 'btn-grey'}" onclick="openDoorModal('${e.link.id}')">${d.active ? `Door: ${esc(d.state)}` : 'Door'}</button>
            <button class="btn-sm btn-grey" title="Edit exit" onclick="openExitModal('${e.link.id}')">✎</button>
            <button class="btn-sm btn-red" title="Remove exit (both directions)" onclick="removeLink('${e.link.id}')">✕</button>
        </div>`;
    }).join('');
    html += incomingOnlyOf(activeRoom).map(inc => {
        const other = roomById(inc.fromId);
        return `<div class="exit-row incoming">
            <span class="exit-dir muted">in</span>
            <span class="exit-dest muted">from <a href="#" onclick="selectRoom(roomById('${other.id}')); return false;">${esc(other.name)}</a> (its ${esc(inc.dir)}), no exit back</span>
            <button class="btn-sm btn-grey" title="Add a return exit" onclick="openExitModal('${inc.link.id}')">✎</button>
            <button class="btn-sm btn-red" title="Remove" onclick="removeLink('${inc.link.id}')">✕</button>
        </div>`;
    }).join('');
    $('exit-list').innerHTML = html || "<div class='empty'>No exits. Use the compass or arrow keys to dig, or + Add Exit.</div>";
}

function removeLink(linkId) {
    const l = linkById(linkId);
    if (!l) return;
    const a = roomById(l.from), b = roomById(l.to);
    if (!confirm(`Remove the exit between "${a.name}" and "${b.name}" (both directions)?`)) return;
    links = links.filter(x => x !== l);
    markDirty(); refreshLists(); draw();
}

/* --- Room actions --- */
function deleteRoom() {
    if (!activeRoom) return;
    if (rooms.length <= 1) { toast("You can't delete the last room.", 'warn'); return; }
    if (!confirm(`Delete room "${activeRoom.name}" and all of its exits?`)) return;
    const neighbour = exitsOf(activeRoom).map(e => roomById(e.toId))[0];
    const deadId = activeRoom.id;
    links = links.filter(l => l.from !== deadId && l.to !== deadId);
    rooms = rooms.filter(r => r.id !== deadId);
    activeRoom = neighbour || rooms.find(r => r.z === currentZ) || rooms[0];
    currentZ = activeRoom.z;
    markDirty(); syncUI();
    toast("Room deleted (Ctrl+Z to undo)");
}

function copyRoom() {
    roomClipboard = {};
    ROOM_COPY_KEYS.forEach(k => roomClipboard[k] = deepClone(activeRoom[k]));
    toast(`Copied "${activeRoom.name}". Paste onto another room with Ctrl+V, or Shift+arrow to dig a copy.`);
}
function pasteRoom() {
    if (!roomClipboard) { toast("Nothing copied yet — use Copy Room first.", 'warn'); return; }
    Object.assign(activeRoom, deepClone(roomClipboard));
    markDirty(); syncUI();
    toast(`Pasted onto this room (Ctrl+Z to undo).`, 'success');
}

/* --- Room contents --- */
function addObjToRoom() { const v = $('room-obj-select').value; if (v) { activeRoom.objects.push({ id: v, msg: "" }); refreshLists(); draw(); } }
function addMonToRoom() { const v = $('room-mon-select').value; if (v) { activeRoom.monsters.push({ id: v, msg: "" }); refreshLists(); draw(); } }

/* --- Library management --- */
function deleteObjectDef(id) {
    const o = objById(id);
    const uses = usageCount('obj', id);
    if (!confirm(`Delete object "${o.short}"?` + (uses ? `\n\nIt is used ${uses} time(s) (in rooms, monster inventories, doors or containers). Those uses will be removed too.` : ''))) return;
    objectLibrary = objectLibrary.filter(x => x.id !== id);
    purgeDanglingRefs();
    markDirty(); refreshLists(); draw();
}
function deleteMonsterDef(id) {
    const m = monById(id);
    const uses = usageCount('mon', id);
    if (!confirm(`Delete monster "${m.short}"?` + (uses ? `\n\nIt is placed ${uses} time(s) in rooms or stables. Those placements will be removed too.` : ''))) return;
    monsterLibrary = monsterLibrary.filter(x => x.id !== id);
    purgeDanglingRefs();
    markDirty(); refreshLists(); draw();
}
function copyIdName(idName) {
    const parts = String(idName).split(',').map(s => s.trim());
    parts[0] = (parts[0] || 'item') + '_copy';
    return parts.join(',');
}
function cloneObjectDef(id) {
    const src = objById(id);
    const c = deepClone(src);
    c.id = uid('o'); c.seq = nextSeq++; c.idName = copyIdName(src.idName); c.short = src.short + ' (copy)';
    objectLibrary.splice(objectLibrary.indexOf(src) + 1, 0, c);
    markDirty(); refreshLists();
    openObjectModal(c.id);
}
function cloneMonsterDef(id) {
    const src = monById(id);
    const c = deepClone(src);
    c.id = uid('m'); c.seq = nextSeq++; c.idName = copyIdName(src.idName); c.short = src.short + ' (copy)';
    monsterLibrary.splice(monsterLibrary.indexOf(src) + 1, 0, c);
    markDirty(); refreshLists();
    openMonsterModal(c.id);
}

/* =========================================================================
   SPECIAL ROOM FEATURES (Atmos / Fishing / Stable)
   ========================================================================= */
function toggleFeature(key, checked) { activeRoom[key].active = checked; renderSpecialFeatures(); }
function addAtmosMsg() {
    const v = $('atmos-new-msg').value.trim();
    if (v) { activeRoom.atmos.messages.push(v); renderSpecialFeatures(); $('atmos-new-msg').focus(); }
}
function removeAtmosMsg(i) { activeRoom.atmos.messages.splice(i, 1); renderSpecialFeatures(); }
function addFish() {
    const n = $('fish-name').value.trim();
    const s = int($('fish-strength').value, 1);
    if (n) { activeRoom.fishing.fish.push({ name: n, strength: s }); renderSpecialFeatures(); }
}
function removeFish(i) { activeRoom.fishing.fish.splice(i, 1); renderSpecialFeatures(); }
function addStableHorse() { const v = $('stable-horse-sel').value; if (v) { activeRoom.stable.horses.push(v); renderSpecialFeatures(); } }
function removeStableHorse(i) { activeRoom.stable.horses.splice(i, 1); renderSpecialFeatures(); }

function renderSpecialFeatures() {
    if (!activeRoom) return;
    const a = activeRoom.atmos, f = activeRoom.fishing, s = activeRoom.stable;

    const atmosMsgs = a.messages.map((m, i) => `<span class="tag-pill">${esc(m)} <span class="remove" onclick="removeAtmosMsg(${i})">✕</span></span>`).join('');
    const atmosHTML = `
        <div class="panel">
            ${checkbox(a.active, "toggleFeature('atmos', this.checked)", 'Atmospheric Messages')}
            <div style="display:${a.active ? 'block' : 'none'}; margin-top:8px;">
                <div class="row">
                    <div class="col"><label>Chance (per 20s)</label><input type="number" value="${esc(a.chance)}" oninput="activeRoom.atmos.chance=int(this.value,20)"></div>
                    <div class="col">${checkbox(a.sequential, 'activeRoom.atmos.sequential=this.checked', 'Sequential (not random)')}</div>
                </div>
                <label>Add Message</label>
                <div class="row tight"><input type="text" id="atmos-new-msg" placeholder="A gust of wind swirls around you." onkeydown="if(event.key==='Enter'){addAtmosMsg();}"><button class="dir-btn" onclick="addAtmosMsg()">+</button></div>
                <div>${atmosMsgs || '<span class="empty-inline">No messages yet.</span>'}</div>
            </div>
        </div>`;

    const fishRows = f.fish.map((fi, i) => `<div class="exit-row"><span style="flex:1">${esc(fi.name)}</span><span style="width:50px; text-align:right;">${esc(fi.strength)}</span><button class="btn-red btn-sm" onclick="removeFish(${i})">✕</button></div>`).join('');
    const fishHTML = `
        <div class="panel">
            ${checkbox(f.active, "toggleFeature('fishing', this.checked)", 'Fishing Spot')}
            <div style="display:${f.active ? 'block' : 'none'}; margin-top:8px;">
                <div class="row">
                    <div class="col"><label>Max Fishers</label><input type="number" value="${esc(f.maxFishing)}" oninput="activeRoom.fishing.maxFishing=int(this.value,5)"></div>
                    <div class="col"><label>Bite Chance (1-20)</label><input type="number" value="${esc(f.chance)}" oninput="activeRoom.fishing.chance=int(this.value,4)"></div>
                    <div class="col"><label>Max Catch/Reset</label><input type="number" value="${esc(f.maxCatch)}" oninput="activeRoom.fishing.maxCatch=int(this.value,5)"></div>
                </div>
                <label>Custom Fish (optional — default fish used if none added)</label>
                <div class="row tight"><input type="text" id="fish-name" placeholder="Fish name" style="flex:2"><input type="number" id="fish-strength" placeholder="Strength" style="flex:1"><button class="dir-btn" onclick="addFish()">+</button></div>
                <div>${fishRows}</div>
            </div>
        </div>`;

    const mounts = monsterLibrary.filter(m => m.isMount);
    const stableOpts = mounts.map(m => `<option value="${m.id}">${esc(m.short)}</option>`).join('');
    const stableList = s.horses.map((mid, i) => { const m = monById(mid); return m ? `<span class="tag-pill">${esc(m.short)} <span class="remove" onclick="removeStableHorse(${i})">✕</span></span>` : ''; }).join('');
    const stableHTML = `
        <div class="panel">
            ${checkbox(s.active, "toggleFeature('stable', this.checked)", 'Stable')}
            <div style="display:${s.active ? 'block' : 'none'}; margin-top:8px;">
                <label>Horses (tick "Is Mount" on a monster first)</label>
                ${mounts.length ? `<div class="row tight"><select id="stable-horse-sel">${stableOpts}</select><button class="dir-btn" onclick="addStableHorse()">+</button></div>` : `<input disabled class="disabled" placeholder="No mounts defined yet">`}
                <div>${stableList}</div>
                <div class="row">
                    <div class="col"><label>Currency</label><input type="text" value="${esc(s.currency)}" placeholder="gold" oninput="activeRoom.stable.currency=this.value"></div>
                    <div class="col"><label>Allowed (comma list)</label><input type="text" value="${esc(s.allowed)}" oninput="activeRoom.stable.allowed=this.value"></div>
                    <div class="col"><label>Disallowed (comma list)</label><input type="text" value="${esc(s.disallowed)}" oninput="activeRoom.stable.disallowed=this.value"></div>
                </div>
            </div>
        </div>`;

    $('special-features').innerHTML = atmosHTML + fishHTML + stableHTML;
}

/* =========================================================================
   MODAL SYSTEM
   Edits inside a modal apply live (so the map and lists can react), but the
   project is snapshotted when the modal opens: Cancel/Esc restores it.
   ========================================================================= */
function openModal(title, opts = {}) {
    if (!modalSession) {
        commit();
        modalSession = { snap: snapshotString(), activeId: activeRoom && activeRoom.id };
    }
    modalSession.onSave = opts.onSave || null;
    $('modal-title').innerText = title;
    $('modal-save').innerText = opts.saveLabel || 'Save Changes';
    $('modal-save').style.display = opts.hideSave ? 'none' : '';
    $('modal-cancel').innerText = opts.cancelLabel || 'Cancel';
    $('modal-box').classList.toggle('wide', !!opts.wide);
    $('modal-overlay').style.display = 'flex';
}

function closeModalUI() {
    $('modal-overlay').style.display = 'none';
    $('modal-body').innerHTML = '';
    modalSession = null;
    refreshLists(); draw(); updateStatus();
}

function saveModal() {
    if (modalSession && modalSession.onSave && modalSession.onSave() === false) return;
    closeModalUI();
    commit();
}

/** confirmIfChanged: ask before throwing away edits (used for Esc / clicking outside). */
function cancelModal(confirmIfChanged) {
    if (!modalSession) return;
    const changed = snapshotString() !== modalSession.snap;
    if (changed && confirmIfChanged && !confirm("Discard the changes made in this window?")) return;
    const { snap, activeId } = modalSession;
    modalSession = null;
    if (changed) loadData(JSON.parse(snap), { keepView: true, activeId });
    $('modal-overlay').style.display = 'none';
    $('modal-body').innerHTML = '';
    refreshLists(); draw(); updateStatus();
}

/** Re-render a modal body while keeping its scroll position. */
function setModalBody(html) {
    const body = $('modal-body');
    const top = body.scrollTop;
    body.innerHTML = html;
    body.scrollTop = top;
}

/* --- Room comments --- */
function openCommentModal() {
    openModal("Room Comments");
    setModalBody(`<p class="hint">These lines are written as // comments at the top of the room's .c file.</p><textarea rows="10" oninput="activeRoom.comments = this.value">${esc(activeRoom.comments)}</textarea>`);
}

/* --- Details / senses --- */
let editDetailIdx = -1;
function openDetailModal(idx) {
    openModal("Edit Detail / Sense");
    if (idx === -1) { activeRoom.details.push({ type: "look", keywords: "", desc: "" }); idx = activeRoom.details.length - 1; }
    editDetailIdx = idx;
    const d = activeRoom.details[idx];
    const types = [['look', 'Look (Item)'], ['listen', 'Listen (Sound)'], ['smell', 'Smell (Scent)'], ['search', 'Search']];
    modalSession.onSave = () => {
        const det = activeRoom.details[editDetailIdx];
        if (!det.keywords.trim()) { alert("Please enter at least one keyword (e.g. sign, wooden sign)."); return false; }
    };
    setModalBody(`
        <label>Type</label><select onchange="activeRoom.details[editDetailIdx].type = this.value">${types.map(([v, l]) => `<option value="${v}" ${d.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label>Keywords (comma separated)</label><input type="text" id="detail-kw" value="${esc(d.keywords)}" placeholder="sign, wooden sign" oninput="activeRoom.details[editDetailIdx].keywords = this.value">
        <label>Description</label>
        ${macroToolbar('detail')}
        <textarea rows="6" id="detail-desc" oninput="activeRoom.details[editDetailIdx].desc = this.value; renderMacroUI('detail')" ondblclick="macroDblClick('detail', this)" placeholder="It reads: &quot;Beware.&quot;">${esc(d.desc)}</textarea>
        <div id="detail-macros"></div>`);
    renderMacroUI('detail');
    setTimeout(() => $('detail-kw') && $('detail-kw').focus(), 0);
}

/* --- Doors --- */
let editLinkId = null;
function openDoorModal(linkId) {
    editLinkId = linkId;
    openModal("Edit Door");
    renderDoorModal();
}
function renderDoorModal() {
    const l = linkById(editLinkId);
    const d = l.door;
    const a = roomById(l.from), b = roomById(l.to);
    const keyOptions = objectLibrary.filter(o => o.type === 'key').map(o => `<option value="${o.id}" ${d.keyObjId === o.id ? 'selected' : ''}>${esc(o.short)} [${esc(keyIdOf(o))}]</option>`).join('');
    setModalBody(`
        <p class="hint">Between <b>${esc(a.name)}</b>${l.dirFrom ? ` (${esc(l.dirFrom)})` : ''} and <b>${esc(b.name)}</b>${l.dirTo ? ` (${esc(l.dirTo)})` : ''}. The door is added on both sides.</p>
        <label>Has Door?</label><select onchange="updateDoor('active', this.value === 'true')"><option value="false" ${!d.active ? 'selected' : ''}>No</option><option value="true" ${d.active ? 'selected' : ''}>Yes</option></select>
        <div style="display:${d.active ? 'block' : 'none'}">
            <label>Door ID (what players type, e.g. "door", "gate", "trapdoor")</label><input type="text" value="${esc(d.id)}" oninput="updateDoor('id', this.value)">
            <label>State</label><select onchange="updateDoor('state', this.value)">${['open', 'closed', 'locked'].map(s => `<option value="${s}" ${d.state === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select>
            <label>Key</label>
            <select onchange="selectDoorKey(this.value)">
                <option value="" ${!d.keyObjId ? 'selected' : ''}>No Key</option>
                ${keyOptions}
                <option value="__new__">+ Create New Key...</option>
            </select>
            ${checkbox(d.concealed, "updateDoor('concealed', this.checked)", 'Concealed (exit hidden while closed)')}
            <details class="panel">
                <summary>Custom Messages (optional)</summary>
                <label>On Open</label><input type="text" value="${esc(d.msgOpen)}" oninput="updateDoor('msgOpen', this.value)">
                <label>On Close</label><input type="text" value="${esc(d.msgClose)}" oninput="updateDoor('msgClose', this.value)">
                <label>On Lock</label><input type="text" value="${esc(d.msgLock)}" oninput="updateDoor('msgLock', this.value)">
                <label>On Unlock</label><input type="text" value="${esc(d.msgUnlock)}" oninput="updateDoor('msgUnlock', this.value)">
            </details>
        </div>`);
}
function updateDoor(key, val) {
    const l = linkById(editLinkId);
    l.door[key] = val;
    if (key === 'active' || key === 'state') renderDoorModal();
    draw();
}
function selectDoorKey(val) {
    const l = linkById(editLinkId);
    if (val === '__new__') {
        const base = (l.door.id || 'door').trim();
        let idName = `${base} key`;
        if (objectLibrary.some(o => primaryId(o.idName) === idName.toLowerCase())) idName = `${base} key ${nextSeq}`;
        const obj = createObjectDef(idName, `a ${idName.replace(/ \d+$/, '')}`, "key", "");
        obj.keyId = makeSafe(idName);
        l.door.keyObjId = obj.id;
        toast(`Created key "${obj.short}" — remember to place it in a room or give it to a monster.`);
    } else {
        l.door.keyObjId = val;
    }
    renderDoorModal();
}

/* --- Exits (add / edit) --- */
let exitEdit = null;
/**
 * linkId: edit an existing link (from the active room's point of view), or null to add one.
 * preset: { targetId, dir, back } to pre-fill a new exit.
 */
function openExitModal(linkId, preset = {}) {
    const l = linkId ? linkById(linkId) : null;
    let targetId = preset.targetId || '', dir = preset.dir || '', back = preset.back ?? '';
    if (l) {
        targetId = l.from === activeRoom.id ? l.to : l.from;
        dir = sideDir(l, activeRoom) || '';
        back = sideDir(l, roomById(targetId)) || '';
    }
    exitEdit = { linkId };
    openModal(l ? "Edit Exit" : "Add Exit", { onSave: saveExitModal, saveLabel: l ? 'Save Exit' : 'Add Exit' });
    const maps = fileMaps();
    const others = rooms.filter(r => r !== activeRoom).sort((a, b) => b.z - a.z || a.name.localeCompare(b.name));
    const roomOpts = others.map(r => `<option value="${r.id}" ${r.id === targetId ? 'selected' : ''}>L${r.z}: ${esc(r.name)} (${esc(maps.rooms[r.id])}.c)</option>`).join('');
    setModalBody(`
        <datalist id="dir-list">${[...STD_DIRS, 'in', 'out', 'enter', 'climb', 'portal'].map(d => `<option value="${d}">`).join('')}</datalist>
        <p class="hint">From <b>${esc(activeRoom.name)}</b>. Directions can be any word (e.g. <i>enter</i>, <i>climb</i>, <i>portal</i>). Leave the return direction empty for a one-way exit.</p>
        <label>Leads to</label>
        <select id="exit-target">${roomOpts}</select>
        <div class="row">
            <div class="col"><label>Direction from here</label><input id="exit-dir" list="dir-list" value="${esc(dir)}" placeholder="north" oninput="autoReturnDir()"></div>
            <div class="col"><label>Return direction (from there)</label><input id="exit-back" list="dir-list" value="${esc(back)}" placeholder="(one-way)" oninput="exitEdit.backTouched = true"></div>
        </div>
        <button class="action-btn btn-grey btn-sm" style="margin-top:6px" onclick="$('exit-back').value = OPPOSITE[normDir($('exit-dir').value)] || ''">Use opposite</button>
        <button class="action-btn btn-grey btn-sm" style="margin-top:6px" onclick="$('exit-back').value = ''">Make one-way</button>`);
    exitEdit.backTouched = !!l || preset.back !== undefined;
    setTimeout(() => $('exit-dir') && $('exit-dir').focus(), 0);
}
function autoReturnDir() {
    if (exitEdit.backTouched) return;
    $('exit-back').value = OPPOSITE[normDir($('exit-dir').value)] || '';
}
function saveExitModal() {
    const target = roomById($('exit-target').value);
    const dir = normDir($('exit-dir').value);
    const back = normDir($('exit-back').value);
    if (!target) { alert("Choose the room this exit leads to."); return false; }
    if (!dir && !back) { alert("Enter at least one direction."); return false; }
    if (!dir && !confirm(`There will be no exit from "${activeRoom.name}" — only one from "${target.name}" back here. Continue?`)) return false;

    const existing = exitEdit.linkId ? linkById(exitEdit.linkId) : null;
    const other = existing || linkBetween(activeRoom, target);
    const clashHere = exitsOf(activeRoom).find(e => e.dir === dir && e.link !== other);
    const clashThere = back && exitsOf(target).find(e => e.dir === back && e.link !== other);
    if (clashHere && !confirm(`"${activeRoom.name}" already has a ${dir} exit (to "${roomById(clashHere.toId).name}"). Add another anyway?`)) return false;
    if (clashThere && !confirm(`"${target.name}" already has a ${back} exit. Add another anyway?`)) return false;

    let l = existing;
    if (!l && other) {
        if (!confirm(`These rooms are already linked. Replace that exit's directions?`)) return false;
        l = other;
    }
    if (!l) l = newLink(activeRoom, target, dir, back);
    l.from = activeRoom.id; l.to = target.id; l.dirFrom = dir; l.dirTo = back;
    markDirty();
}

/* --- Area check --- */
function openCheckModal(issues, forExport) {
    issues = issues || validateProject();
    openModal(forExport ? "Check Before Export" : "Area Check", {
        saveLabel: forExport ? 'Export Anyway' : 'Close',
        cancelLabel: forExport ? 'Cancel' : 'Close',
        hideSave: !forExport,
        onSave: forExport ? () => { setTimeout(doExport, 0); } : null,
    });
    const items = issues.map(i => `<li>${esc(i.msg)}${i.roomId ? ` <a href="#" onclick="cancelModal(false); selectRoom(roomById('${i.roomId}')); return false;">go to room</a>` : ''}</li>`).join('');
    setModalBody(issues.length
        ? `<p class="hint">${issues.length} thing(s) worth a look. None of them stop the export.</p><ul class="issues">${items}</ul>`
        : `<p>✓ No problems found.</p>`);
}

/* --- Help --- */
function openHelpModal() {
    openModal("Keyboard Shortcuts", { hideSave: true, cancelLabel: 'Close' });
    const rows = [
        ['Arrow keys / Numpad 1-9', 'Move along an exit, or dig a new room in that direction'],
        ['PgUp / PgDn, Numpad + / −', 'Move or dig up / down'],
        ['Shift + direction', 'Dig a copy of the current room (all details, contents, features)'],
        ['Shift + drag room → room', 'Link two existing rooms'],
        ['Double-click empty map', 'Create an unlinked room there'],
        ['Double-click room / Enter / F2', 'Rename the current room'],
        ['[ and ]', 'View the level below / above'],
        ['Delete', 'Delete the current room'],
        ['Ctrl+C / Ctrl+V', 'Copy room properties / paste them onto the current room'],
        ['Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z)', 'Undo / redo'],
        ['Ctrl+S', 'Save project as JSON'],
        ['Home', 'Centre the map on the current room'],
        ['+ / − / 0, mouse wheel', 'Zoom in / out / reset'],
        ['Esc', 'Leave a text field, or cancel a dialog'],
        ['Double-click a [[Time 1]] marker', 'Edit that description variation'],
    ];
    setModalBody(`<table class="keys">${rows.map(([k, v]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(v)}</td></tr>`).join('')}</table>
        <p class="hint">Map: <span style="color:#f1c40f">●</span> start room · <span style="color:#8e44ad">●</span> monsters · <span style="color:#27ae60">●</span> objects · <span style="color:#3498db">●</span> details · ▲▼ up/down exits · ■ door (red = locked) · orange arrow = one-way · dashed line = custom exit · dotted outlines = level below.</p>`);
}

/* =========================================================================
   OBJECT EDITOR
   ========================================================================= */
let editObjId = null;
function openObjectModal(id) {
    openModal("Edit Object", { onSave: () => { if (!primaryId(objById(editObjId).idName)) { alert("The object needs an ID."); return false; } } });
    if (id === -1) id = createObjectDef("item", "a new item", "simple", "").id;
    editObjId = id;
    renderObjectModal();
}
function updateObj(k, v, rerender) {
    const o = objById(editObjId);
    o[k] = v;
    if (k === 'type') {
        if (v === 'weapon') o.subtype = "blade";
        else if (v === 'armour') { o.subtype = "helmet"; o.material = "plate"; }
        else if (v === 'clothing') o.subtype = "belt";
        else o.subtype = "";
    }
    if (rerender) renderObjectModal();
}

function renderObjectModal() {
    const obj = objById(editObjId);
    migrateObject(obj);
    const sel = (key, values) => `<select onchange="updateObj('${key}', this.value)">${optionListKeep(values, obj[key])}</select>`;
    let typeSelect = `<input disabled class="disabled" placeholder="N/A">`;
    if (obj.type === 'weapon') typeSelect = sel('subtype', VALID_WEAPON_TYPES);
    else if (obj.type === 'armour') typeSelect = sel('subtype', VALID_ARMOUR_TYPES);
    else if (obj.type === 'clothing') typeSelect = sel('subtype', VALID_CLOTHING_TYPES);
    const matSelect = obj.type === 'armour' ? `<div class="col"><label>Material</label>${sel('material', VALID_MATERIALS)}</div>` : "";
    const keyUI = obj.type === 'key' ? `<div class="panel"><label style="margin-top:0">Lock Match ID</label><input type="text" value="${esc(obj.keyId)}" placeholder="${esc(keyIdOf(obj))}" oninput="updateObj('keyId', this.value)"><p class="hint">Doors and bags that use this key will look for this ID. Leave blank to use "${esc(makeSafe(primaryId(obj.idName)))}".</p></div>` : "";
    const categories = [['simple', 'Simple'], ['key', 'Key'], ['weapon', 'Weapon'], ['armour', 'Armour'], ['clothing', 'Clothing'], ['container', 'Container / Bag']];

    let extra = "";
    if (obj.type === 'weapon') {
        extra = `
        <div class="panel">
            <div class="row">
                <div class="col"><label style="margin-top:0">Hilt AC</label><input type="number" value="${esc(obj.ac)}" oninput="updateObj('ac', int(this.value))"></div>
                <div class="col"><label style="margin-top:0">Min Skill Level (0=default)</label><input type="number" value="${esc(obj.skillLevel)}" oninput="updateObj('skillLevel', int(this.value))"></div>
                <div class="col"><label style="margin-top:0">Decay Rate (0=default)</label><input type="number" value="${esc(obj.decayRate)}" oninput="updateObj('decayRate', int(this.value))"></div>
            </div>
            ${checkbox(obj.poisoned, "updateObj('poisoned', this.checked, true)", 'Starts Poisoned')}
            ${obj.poisoned ? `<label>Poison Amount</label><input type="number" value="${esc(obj.poisonAmount)}" oninput="updateObj('poisonAmount', int(this.value, 10))">` : ''}
            <label>Message on Wield (optional)</label><input type="text" value="${esc(obj.wieldMsg)}" oninput="updateObj('wieldMsg', this.value)">
            <label>Message on Unwield (optional)</label><input type="text" value="${esc(obj.unwieldMsg)}" oninput="updateObj('unwieldMsg', this.value)">
        </div>`;
    } else if (obj.type === 'armour') {
        extra = `
        <div class="panel">
            <div class="row">
                <div class="col"><label style="margin-top:0">AC Adjustment</label><input type="number" value="${esc(obj.acAdj)}" oninput="updateObj('acAdj', int(this.value))"></div>
                <div class="col"><label style="margin-top:0">Race Override (optional)</label><select onchange="updateObj('raceOverride', this.value)"><option value="" ${!obj.raceOverride ? 'selected' : ''}>-- default --</option>${optionListKeep(RACES, obj.raceOverride)}</select></div>
            </div>
            <label>Message on Wear (optional)</label><input type="text" value="${esc(obj.wearMsg)}" oninput="updateObj('wearMsg', this.value)">
            <label>Message on Remove (optional)</label><input type="text" value="${esc(obj.removeMsg)}" oninput="updateObj('removeMsg', this.value)">
        </div>`;
    } else if (obj.type === 'container') {
        const keyOptions = objectLibrary.filter(o => o.type === 'key' && o.id !== obj.id).map(o => `<option value="${o.id}" ${obj.contKeyObjId === o.id ? 'selected' : ''}>${esc(o.short)} [${esc(keyIdOf(o))}]</option>`).join('');
        extra = `
        <div class="panel">
            <div class="row">
                <div class="col"><label style="margin-top:0">Max Capacity</label><input type="number" value="${esc(obj.maxCapacity)}" oninput="updateObj('maxCapacity', int(this.value, 200))"></div>
                <div class="col">${checkbox(obj.closeable, "updateObj('closeable', this.checked)", 'Closeable')}</div>
                <div class="col">${checkbox(obj.startsClosed, "updateObj('startsClosed', this.checked)", 'Starts Closed')}</div>
            </div>
            ${checkbox(obj.lockable, "updateObj('lockable', this.checked, true)", 'Lockable (Bag)')}
            ${obj.lockable ? `
            <div class="row">
                <div class="col"><label>Opens With</label>${keyOptions ? `<select onchange="updateObj('contKeyObjId', this.value)"><option value="" ${!obj.contKeyObjId ? 'selected' : ''}>No Key</option>${keyOptions}</select>` : `<input disabled class="disabled" placeholder="No key objects defined yet">`}</div>
                <div class="col">${checkbox(obj.startsLocked, "updateObj('startsLocked', this.checked)", 'Starts Locked')}</div>
            </div>` : ''}
            <label>Closed Description Suffix (optional)</label><input type="text" value="${esc(obj.closedLong)}" oninput="updateObj('closedLong', this.value)">
            <label>Open Description Suffix (optional)</label><input type="text" value="${esc(obj.openString)}" oninput="updateObj('openString', this.value)">
            <label>"Contains:" Message Override (optional)</label><input type="text" value="${esc(obj.contMsg)}" oninput="updateObj('contMsg', this.value)">
        </div>`;
    }

    setModalBody(`
        <div class="row">
            <div class="col"><label>ID (comma separated, first is the name)</label><input type="text" value="${esc(obj.idName)}" oninput="updateObj('idName', this.value)"></div>
            <div class="col"><label>Short</label><input type="text" value="${esc(obj.short)}" oninput="updateObj('short', this.value)"></div>
        </div>
        ${keyUI}
        <div class="row">
            <div class="col"><label>Category</label><select onchange="updateObj('type', this.value, true)">${categories.map(([v, l]) => `<option value="${v}" ${obj.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="col"><label>Type</label>${typeSelect}</div>${matSelect}
        </div>
        <div class="row">
            <div class="col"><label>Lvl Adj</label><input type="number" value="${esc(obj.levelAdj)}" oninput="updateObj('levelAdj', int(this.value))"></div>
            <div class="col"><label>Weight Adj</label><input type="number" value="${esc(obj.weightAdj)}" oninput="updateObj('weightAdj', int(this.value))"></div>
            <div class="col"><label>Value Adj</label><input type="number" value="${esc(obj.valueAdj)}" oninput="updateObj('valueAdj', int(this.value))"></div>
        </div>
        ${checkbox(obj.questItem, "updateObj('questItem', this.checked)", 'Quest Item (cannot be sold to shops)')}
        <label>Long Desc</label>
        ${macroToolbar('obj-long')}
        <textarea rows="4" id="obj-long" oninput="updateObj('long', this.value); renderMacroUI('obj-long')" ondblclick="macroDblClick('obj-long', this)">${esc(obj.long)}</textarea>
        <div id="obj-long-macros"></div>
        ${extra}
        ${previewBlock('obj', obj.id)}`);
    renderMacroUI('obj-long');
}

/* =========================================================================
   MONSTER EDITOR
   ========================================================================= */
let editMonId = null;
let editMechIdx = -1;
const curMon = () => monById(editMonId);

function openMonsterModal(id) {
    openModal("Edit Monster", { wide: true, onSave: () => { if (!primaryId(curMon().idName)) { alert("The monster needs an ID."); return false; } } });
    if (id === -1) id = createMonsterDef(`monster${nextSeq}`, "a new monster", "Human", "None").id;
    editMonId = id;
    editMechIdx = -1;
    renderMonsterModal();
}

function updateMon(k, v) { curMon()[k] = v; }
function updateMonClass(v) {
    const m = curMon();
    if (m.spells.length && !confirm(`Changing class to ${v} will remove the ${m.spells.length} ${m.class} skill(s) already chosen. Continue?`)) { renderMonsterModal(); return; }
    m.class = v; m.spells = [];
    renderMonsterModal();
}
function updateAlignUI(val) { val = int(val); curMon().alignment = val; $('align-lbl').innerText = `${getAlignLabel(val)} (${val})`; }

function renderMonsterModal() {
    const m = curMon();
    migrateMonster(m);
    setModalBody(`
        <div class="row">
            <div class="col"><label>ID (comma separated, first is the name)</label><input type="text" value="${esc(m.idName)}" oninput="updateMon('idName', this.value)"></div>
            <div class="col"><label>Short Desc</label><input type="text" value="${esc(m.short)}" oninput="updateMon('short', this.value)"></div>
        </div>
        <div class="row">
            <div class="col" style="flex:0.6"><label>Lvl Adj</label><input type="number" value="${esc(m.levelAdj)}" oninput="updateMon('levelAdj', int(this.value))"></div>
            <div class="col" style="flex:0.8"><label>Gender</label><select onchange="updateMon('gender', this.value)">${optionListKeep(GENDERS, m.gender)}</select></div>
            <div class="col"><label>Race</label><select onchange="updateMon('race', this.value)">${optionListKeep(RACES, m.race)}</select></div>
            <div class="col"><label>Class</label><select onchange="updateMonClass(this.value)">${optionListKeep(Object.keys(CLASS_SPELLS), m.class)}</select></div>
        </div>
        ${checkbox(m.isMount, "updateMon('isMount', this.checked)", 'Is Mount (usable in Stables)')}
        <div class="row">
            <div class="col">
                <div class="align-container"><label style="margin-top:0">Alignment</label><span id="align-lbl" class="align-val">${getAlignLabel(m.alignment)} (${m.alignment})</span><input type="range" min="-1250" max="1250" step="50" value="${esc(m.alignment)}" oninput="updateAlignUI(this.value)"></div>
            </div>
            <div class="col"><label>Inventory (worn / wielded on load)</label><div id="mon-inv-box"></div></div>
        </div>
        <label>Long Description</label>
        ${macroToolbar('mon-long')}
        <textarea rows="3" id="mon-long" oninput="updateMon('long', this.value); renderMacroUI('mon-long')" ondblclick="macroDblClick('mon-long', this)">${esc(m.long)}</textarea>
        <div id="mon-long-macros"></div>

        <div class="panel"><label style="margin-top:0">Class Spells / Skills</label><div id="mon-spell-box"></div></div>

        <details class="panel" ${m.mechanics.length ? 'open' : ''}>
            <summary>Combat Mechanics <span class="muted">(${m.mechanics.length})</span></summary>
            <div id="mech-list" style="margin:10px 0;"></div>
            ${mechanicForm()}
        </details>

        <details class="panel" ${(m.speechOut || m.speechIn) ? 'open' : ''}>
            <summary>Chatter</summary>
            <div class="row">
                <div class="col"><label>Speech Chance (%)</label><input type="number" value="${esc(m.speechChance)}" oninput="updateMon('speechChance', int(this.value, 5))"></div>
                <div class="col"><label>Language</label><input type="text" value="${esc(m.speechLang)}" oninput="updateMon('speechLang', this.value)"></div>
            </div>
            <div class="row">
                <div class="col"><label>Out-of-Combat Chat (1 per line)</label><textarea rows="3" class="mono" oninput="updateMon('speechOut', this.value)" placeholder="The trees whisper secrets...">${esc(m.speechOut)}</textarea></div>
                <div class="col"><label>In-Combat Chat (1 per line)</label><textarea rows="3" class="mono" oninput="updateMon('speechIn', this.value)" placeholder="Die, intruder!">${esc(m.speechIn)}</textarea></div>
            </div>
        </details>

        <details class="panel" ${m.talk.length ? 'open' : ''}>
            <summary>Conversation (set_talk) <span class="muted">(${m.talk.length} page${m.talk.length === 1 ? '' : 's'})</span></summary>
            <p class="hint">Players start it with <i>talk to &lt;name&gt;</i>; page 0 is where every conversation starts. Each NPC response is a mud command (<i>say …</i>, <i>emote …</i>, <i>smile</i>); put several on separate lines to have the NPC do them in order. Exported with <code>inherit TALKER;</code> and <code>set_pre_talk_fun((: set_up_talk :));</code>.</p>
            <div id="talk-editor"></div>
        </details>

        ${previewBlock('mon', m.id)}`);
    renderMacroUI('mon-long');
    renderMonInventory();
    renderMonSpells();
    renderMechList();
    renderTalkEditor();
}

/* Inventory */
function renderMonInventory() {
    const m = curMon();
    const invOpts = objectLibrary.map(o => `<option value="${o.id}">${esc(o.short)}</option>`).join('');
    const invList = m.inventory.map((oid, i) => { const o = objById(oid); return o ? `<span class="tag-pill">${esc(o.short)} <span class="remove" onclick="removeMonInv(${i})">✕</span></span>` : ''; }).join('');
    $('mon-inv-box').innerHTML = `<div class="row tight"><select id="mon-inv-sel">${invOpts}</select><button class="dir-btn" onclick="addMonInv()">+</button></div><div>${invList}</div>`;
}
function addMonInv() { const v = $('mon-inv-sel').value; if (v) { curMon().inventory.push(v); renderMonInventory(); } }
function removeMonInv(i) { curMon().inventory.splice(i, 1); renderMonInventory(); }

/* Spells */
function renderMonSpells() {
    const m = curMon();
    const avail = (CLASS_SPELLS[m.class] || []).filter(s => !m.spells.includes(s));
    $('mon-spell-box').innerHTML =
        (avail.length ? `<div class="row tight"><select id="mon-spell-sel">${optionList(avail)}</select><button class="dir-btn" onclick="addMonSpell()">+</button></div>`
            : `<input disabled class="disabled" placeholder="${(CLASS_SPELLS[m.class] || []).length ? 'All skills added' : 'This class has no skill list'}">`) +
        `<div>${m.spells.map((s, i) => `<span class="tag-pill">${esc(s)} <span class="remove" onclick="removeMonSpell(${i})">✕</span></span>`).join('')}</div>`;
}
function addMonSpell() { const v = $('mon-spell-sel').value; if (v && !curMon().spells.includes(v)) { curMon().spells.push(v); renderMonSpells(); } }
function removeMonSpell(i) { curMon().spells.splice(i, 1); renderMonSpells(); }

/* Combat mechanics */
function mechanicForm() {
    return `
    <div class="subpanel">
        <h4 id="mech-form-title" style="margin:0 0 10px; color:#888;">Add New Mechanic</h4>
        <div class="row tight">
            <input type="text" id="mech-name" placeholder="Name (e.g. Bone Storm)" style="flex:1">
            <input type="text" id="mech-cmd" placeholder="Command (e.g. fear $T)" style="flex:2">
            <input type="number" id="mech-pri" placeholder="Pri (1)" title="Priority (blank = 1)" style="width:70px; flex:none">
        </div>
        <details class="help">
            <summary>ⓘ Command Target Substitutions</summary>
            <div class="help-box"><div class="sub-grid">
                <strong>$T</strong> <span>The current target</span>
                <strong>$A</strong> <span>The current top of aggro <span class="muted">(can vary from target due to taunts)</span></span>
                <strong>$a</strong> <span>The second top of aggro <span class="muted">(i.e. second after tank)</span></span>
                <strong>$R</strong> <span>Random person from current attackers</span>
                <strong>$r</strong> <span>Random person from attackers, <span class="danger">EXCLUDING</span> the current target</span>
                <strong>$H</strong> <span>The current top of Healing Done</span>
                <strong>$h</strong> <span>Random attacker, <span class="danger">EXCLUDING</span> the top of Healing Done</span>
                <strong>$C</strong> <span>Custom target. <span class="muted">You must override query_mechanic_target() in code</span></span>
            </div></div>
        </details>
        <div class="row tight">
            <input type="number" id="mech-cd" placeholder="CD (s), blank=2" title="Cooldown">
            <input type="number" id="mech-icd" placeholder="InitCD (s)" title="Initial Cooldown">
            <input type="number" id="mech-gcd" placeholder="GCD (s)" title="Global Cooldown">
            <input type="number" id="mech-cast" placeholder="Cast (s)" title="Cast Time" step="0.1">
        </div>
        <input type="text" id="mech-cond" class="mono" placeholder="Condition, raw LPC (e.g. query_hp() < 500)">
        <details class="help">
            <summary>ⓘ Condition Examples</summary>
            <div class="help-box"><ul>
                <li><code>query_hp() &lt; query_max_hp() / 2</code><br><span class="muted">Triggers when the monster drops below 50% health.</span></li>
                <li><code>query_hp() &lt; 500</code><br><span class="muted">Triggers when the monster has less than 500 HP remaining.</span></li>
                <li><code>sizeof(query_attackers()) &gt; 1</code><br><span class="muted">Only if fighting more than one enemy (great for AoE abilities).</span></li>
                <li><code>$1-&gt;query_hp() &lt; 200</code><br><span class="muted">The current target is passed as $1. Triggers if the target is below 200 HP.</span></li>
                <li><code>random(100) &lt; 30</code><br><span class="muted">30% chance to execute even if the cooldown is ready.</span></li>
            </ul></div>
        </details>
        <input type="text" id="mech-msg" placeholder="Message on Cast (e.g. $T screams!)">
        <div style="display:flex; gap:15px; margin:5px 0 10px;">
            <label class="check inline"><input type="checkbox" id="mech-int"> Interruptible</label>
            <label class="check inline"><input type="checkbox" id="mech-lock"> No Room Lockout</label>
        </div>
        <div class="row tight">
            <button class="action-btn btn-blue" id="mech-submit" onclick="submitMechanic()">+ Add Mechanic</button>
            <button class="action-btn btn-grey" id="mech-cancel" style="display:none; width:auto" onclick="resetMechForm()">Cancel Edit</button>
        </div>
    </div>`;
}

function renderMechList() {
    const m = curMon();
    $('mech-list').innerHTML = m.mechanics.map((mech, i) => `
        <div class="list-item static ${i === editMechIdx ? 'editing' : ''}">
            <div class="row-between">
                <span><strong>${esc(mech.name)}</strong> (Cmd: <span class="accent">${esc(mech.cmd)}</span>)</span>
                <div class="btn-group">
                    <button class="btn-grey btn-sm" onclick="editMechanic(${i})">✎ Edit</button>
                    <button class="btn-red btn-sm" onclick="removeMechanic(${i})">✕</button>
                </div>
            </div>
            <div class="mech-meta">Pri: ${esc(mech.priority)} | CD: ${esc(mech.cooldown)}s | InitCD: ${esc(mech.initial_cooldown)}s | GCD: ${esc(mech.global_cooldown)}s | Cast: ${esc(mech.cast_time)}s${mech.interrupt ? ' | Interruptible' : ''}${mech.lockout ? ' | No Lockout' : ''}</div>
            ${mech.condition ? `<div class="mech-meta cond">Cond: ${esc(mech.condition)}</div>` : ''}
            ${mech.message ? `<div class="mech-meta msg">Msg: ${esc(mech.message)}</div>` : ''}
        </div>`).join('') || '<div class="empty">No mechanics added yet.</div>';
}

function submitMechanic() {
    const m = curMon();
    const name = $('mech-name').value.trim(), cmd = $('mech-cmd').value.trim();
    if (!name || !cmd) { alert("Name and Command are required."); return; }
    const mech = {
        name, cmd,
        priority: int($('mech-pri').value, 1),
        cooldown: num($('mech-cd').value, 2),
        initial_cooldown: num($('mech-icd').value, 0),
        global_cooldown: num($('mech-gcd').value, 0),
        condition: $('mech-cond').value.trim(),
        cast_time: num($('mech-cast').value, 0),
        interrupt: $('mech-int').checked ? 1 : 0,
        message: $('mech-msg').value,
        lockout: $('mech-lock').checked ? 1 : 0,
    };
    if (editMechIdx >= 0) m.mechanics[editMechIdx] = mech; else m.mechanics.push(mech);
    resetMechForm();
}
function editMechanic(i) {
    const mech = curMon().mechanics[i];
    editMechIdx = i;
    $('mech-name').value = mech.name; $('mech-cmd').value = mech.cmd; $('mech-pri').value = mech.priority;
    $('mech-cd').value = mech.cooldown; $('mech-icd').value = mech.initial_cooldown; $('mech-gcd').value = mech.global_cooldown;
    $('mech-cast').value = mech.cast_time; $('mech-cond').value = mech.condition; $('mech-msg').value = mech.message;
    $('mech-int').checked = !!mech.interrupt; $('mech-lock').checked = !!mech.lockout;
    $('mech-form-title').textContent = `Editing "${mech.name}"`;
    $('mech-submit').textContent = '✓ Update Mechanic';
    $('mech-cancel').style.display = '';
    renderMechList();
    $('mech-name').focus();
}
function resetMechForm() {
    editMechIdx = -1;
    ['mech-name', 'mech-cmd', 'mech-pri', 'mech-cd', 'mech-icd', 'mech-gcd', 'mech-cast', 'mech-cond', 'mech-msg'].forEach(id => $(id).value = '');
    $('mech-int').checked = false; $('mech-lock').checked = false;
    $('mech-form-title').textContent = 'Add New Mechanic';
    $('mech-submit').textContent = '+ Add Mechanic';
    $('mech-cancel').style.display = 'none';
    renderMechList();
}
function removeMechanic(i) {
    curMon().mechanics.splice(i, 1);
    if (editMechIdx === i) resetMechForm(); else { if (editMechIdx > i) editMechIdx--; renderMechList(); }
}

/* Conversation tree (set_talk) */
function renderTalkEditor() {
    const pages = curMon().talk;
    const targetOpts = cur => `<option value="-1" ${cur === -1 ? 'selected' : ''}>Exit (-1)</option>` + pages.map((_, i) => `<option value="${i}" ${cur === i ? 'selected' : ''}>Page ${i}</option>`).join('');
    $('talk-editor').innerHTML = pages.map((page, pi) => `
        <div class="talk-page">
            <div class="row-between"><strong>Page ${pi}</strong><button class="btn-red btn-sm" onclick="removeTalkPage(${pi})">Delete page</button></div>
            ${page.options.map((opt, oi) => `
            <div class="talk-opt">
                <div class="move-controls">
                    <button class="btn-grey btn-sm" ${oi === 0 ? 'disabled' : ''} onclick="moveTalkOpt(${pi},${oi},-1)">▲</button>
                    <button class="btn-grey btn-sm" ${oi === page.options.length - 1 ? 'disabled' : ''} onclick="moveTalkOpt(${pi},${oi},1)">▼</button>
                </div>
                <div><label>Player says</label><input type="text" value="${esc(opt.player)}" oninput="curMon().talk[${pi}].options[${oi}].player=this.value"></div>
                <div><label>NPC response (one command per line)</label><textarea rows="${Math.max(1, String(opt.npc).split('\n').length)}" class="talk-npc" placeholder="smile&#10;say Hello there!" oninput="curMon().talk[${pi}].options[${oi}].npc=this.value; this.rows=Math.max(1,this.value.split('\n').length)">${esc(opt.npc)}</textarea></div>
                <div><label>Goes to</label><select onchange="curMon().talk[${pi}].options[${oi}].target=int(this.value,-1)">${targetOpts(opt.target)}</select></div>
                <button class="btn-red btn-sm" onclick="removeTalkOpt(${pi},${oi})">✕</button>
            </div>`).join('')}
            <button class="action-btn btn-grey btn-sm" onclick="addTalkOpt(${pi})">+ Add option</button>
        </div>`).join('') + `<button class="action-btn btn-blue" onclick="addTalkPage()">+ Add page</button>`;
}
function addTalkPage() {
    const pages = curMon().talk;
    pages.push({ options: pages.length ? [] : [{ player: "Hello, who are you?", npc: "say Who wants to know?", target: -1 }] });
    renderTalkEditor();
}
function removeTalkPage(pi) {
    if (!confirm(`Delete page ${pi}? Options that went to it will exit the conversation instead.`)) return;
    const pages = curMon().talk;
    pages.splice(pi, 1);
    // Keep "Goes to" pointing at the same pages after renumbering.
    pages.forEach(p => p.options.forEach(o => { if (o.target === pi) o.target = -1; else if (o.target > pi) o.target--; }));
    renderTalkEditor();
}
function addTalkOpt(pi) { curMon().talk[pi].options.push({ player: "", npc: "say ", target: -1 }); renderTalkEditor(); }
function removeTalkOpt(pi, oi) { curMon().talk[pi].options.splice(oi, 1); renderTalkEditor(); }
function moveTalkOpt(pi, oi, d) {
    const opts = curMon().talk[pi].options;
    const ni = oi + d;
    if (ni < 0 || ni >= opts.length) return;
    [opts[oi], opts[ni]] = [opts[ni], opts[oi]];
    renderTalkEditor();
}

/* =========================================================================
   LPC PREVIEW
   ========================================================================= */
/** A collapsible "Preview LPC" block for the object / monster editors. */
function previewBlock(kind, id) {
    return `<details class="panel" ontoggle="if(this.open) this.querySelector('pre').textContent = genPreview('${kind}', '${id}')">
        <summary>Preview LPC</summary><pre class="code"></pre></details>`;
}
function genPreview(kind, id) {
    const maps = fileMaps();
    if (kind === 'room') { const r = roomById(id); return r ? genRoom(r, maps) : ''; }
    if (kind === 'obj') { const o = objById(id); return o ? genObject(o, maps) : ''; }
    if (kind === 'mon') { const m = monById(id); return m ? genMonster(m, maps) : ''; }
    if (kind === 'include') return genInclude();
    if (kind === 'map') return generateASCIIMap(maps.rooms);
    return '';
}

function renderPreview() {
    const sel = $('lpc-target');
    const prev = sel.value || 'room:@active';
    const maps = fileMaps();
    sel.innerHTML =
        `<option value="room:@active">Current room — ${esc(maps.rooms[activeRoom.id])}.c</option>` +
        `<optgroup label="Rooms">${rooms.map(r => `<option value="room:${r.id}">${esc(maps.rooms[r.id])}.c — ${esc(r.name)}</option>`).join('')}</optgroup>` +
        `<optgroup label="Objects">${objectLibrary.map(o => `<option value="obj:${o.id}">${esc(maps.objs[o.id])}.c — ${esc(o.short)}</option>`).join('')}</optgroup>` +
        `<optgroup label="Monsters">${monsterLibrary.map(m => `<option value="mon:${m.id}">${esc(maps.mons[m.id])}.c — ${esc(m.short)}</option>`).join('')}</optgroup>` +
        `<optgroup label="Other"><option value="include:">include/include.h</option><option value="map:">docs/map.txt</option></optgroup>`;
    sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'room:@active';
    const [kind, rawId] = sel.value.split(':');
    const id = rawId === '@active' ? activeRoom.id : rawId;
    $('lpc-code').textContent = genPreview(kind, id);
}
function refreshPreviewIfVisible() { if (currentTab === 'lpc' && !modalSession) renderPreview(); }
function copyPreview() {
    navigator.clipboard.writeText($('lpc-code').textContent)
        .then(() => toast("Copied to clipboard", 'success'))
        .catch(() => toast("Couldn't access the clipboard — select the text and copy it manually.", 'warn'));
}
