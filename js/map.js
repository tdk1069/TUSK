'use strict';
/* =========================================================================
   MAP — canvas drawing, camera, mouse, keyboard, digging, levels
   ========================================================================= */
const canvas = document.getElementById('mapCanvas');
const ctx = canvas.getContext('2d');
let camera = { x: 0, y: 0 };
let zoom = 1;
let isPanning = false, lastMouse = { x: 0, y: 0 };
let draggingRoom = null, dragStartMouse = null, dragOrigin = null, dragMoved = false;
let linkDrag = null;   // { from: room, x, y } while shift-dragging a new exit
const HALF = ROOM_SIZE / 2;

/* --- Digging & moving --- */
/**
 * Move in a direction: follow an existing exit if there is one, otherwise dig.
 * Digging links to whatever room already sits in that grid cell, or creates one.
 * opts.copy: the new room copies every property of the current room (Shift+dig).
 */
function dig(dir, opts = {}) {
    if (!activeRoom || modalSession) return;
    dir = normDir(dir);
    const existing = exitsOf(activeRoom).find(e => e.dir === dir);
    if (existing) { selectRoom(roomById(existing.toId)); return; }

    const off = DIR_OFFSETS[dir];
    if (!off) return;
    const tx = activeRoom.x + off[0] * GRID, ty = activeRoom.y + off[1] * GRID, tz = activeRoom.z + off[2];
    let target = roomAt(tx, ty, tz);
    let created = false;
    if (!target) {
        const props = {};
        if (opts.copy) ROOM_COPY_KEYS.forEach(k => props[k] = activeRoom[k]);
        else ROOM_INHERIT_KEYS.forEach(k => props[k] = activeRoom[k]);
        target = createRoom(tx, ty, tz, opts.copy ? activeRoom.name : "New Room", props);
        created = true;
    }
    const link = linkBetween(activeRoom, target);
    if (!link) {
        const back = OPPOSITE[dir] || "";
        const backTaken = exitsOf(target).some(e => e.dir === back);
        newLink(activeRoom, target, dir, backTaken ? "" : back);
        if (backTaken) toast(`"${target.name}" already has a ${back} exit, so this exit is one-way.`, 'warn');
    } else if (!sideDir(link, activeRoom)) {
        // Rooms were linked one-way the other direction: add this side.
        if (link.from === activeRoom.id) link.dirFrom = dir; else link.dirTo = dir;
    }
    selectRoom(target);
    markDirty();
    if (created && document.getElementById('name-on-dig').checked) focusRoomName();
}

function selectRoom(r) {
    if (!r) return;
    activeRoom = r;
    currentZ = r.z;
    ensureVisible(r);
    syncUI();
}

function focusRoomName() {
    showTab('basic');
    const el = document.getElementById('r-name');
    el.focus();
    el.select();
}

/* --- Levels --- */
function setLevel(z) {
    currentZ = z;
    const onLevel = rooms.filter(r => r.z === z);
    if (onLevel.length && activeRoom.z !== z) {
        const best = onLevel.reduce((a, b) => (Math.hypot(a.x - activeRoom.x, a.y - activeRoom.y) <= Math.hypot(b.x - activeRoom.x, b.y - activeRoom.y) ? a : b));
        activeRoom = best;
        ensureVisible(best);
        syncUI();
    } else {
        draw(); updateStatus();
    }
}

/* --- Camera --- */
function centerOn(r) {
    if (!r) return;
    camera.x = -(r.x + HALF) * zoom;
    camera.y = -(r.y + HALF) * zoom;
    draw();
}
function ensureVisible(r) {
    const sx = canvas.width / 2 + camera.x + (r.x + HALF) * zoom;
    const sy = canvas.height / 2 + camera.y + (r.y + HALF) * zoom;
    const m = 80;
    if (sx < m || sy < m || sx > canvas.width - m || sy > canvas.height - m) centerOn(r);
}

/* --- Zoom --- */
function setZoom(z) {
    zoom = Math.min(3, Math.max(0.3, z));
    document.getElementById('zoom-label').innerText = Math.round(zoom * 100) + "%";
    draw();
}
function zoomIn() { setZoom(zoom * 1.25); }
function zoomOut() { setZoom(zoom / 1.25); }
function zoomReset() { setZoom(1); }
function onWheel(e) {
    e.preventDefault();
    // Zoom towards the mouse pointer.
    const before = worldPos(e);
    setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9));
    const after = worldPos(e);
    camera.x += (after.x - before.x) * zoom;
    camera.y += (after.y - before.y) * zoom;
    draw();
}

/* --- Drawing --- */
function draw() {
    if (!activeRoom || !canvas.width) return;
    const byId = new Map(rooms.map(r => [r.id, r]));
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2 + camera.x, canvas.height / 2 + camera.y);
    ctx.scale(zoom, zoom);

    // Faint grid dots at cell origins
    const left = (-canvas.width / 2 - camera.x) / zoom, top = (-canvas.height / 2 - camera.y) / zoom;
    const right = left + canvas.width / zoom, bottom = top + canvas.height / zoom;
    ctx.fillStyle = '#1e1e1e';
    for (let gx = Math.floor(left / GRID) * GRID; gx < right; gx += GRID)
        for (let gy = Math.floor(top / GRID) * GRID; gy < bottom; gy += GRID)
            ctx.fillRect(gx + HALF - 1, gy + HALF - 1, 2, 2);

    // Ghost of the level below
    ctx.strokeStyle = 'rgba(120,140,160,0.25)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    rooms.forEach(r => { if (r.z === currentZ - 1) ctx.strokeRect(r.x + 4, r.y + 4, ROOM_SIZE - 8, ROOM_SIZE - 8); });
    ctx.setLineDash([]);

    // Links on this level
    const up = new Set(), down = new Set();
    links.forEach(l => {
        const r1 = byId.get(l.from), r2 = byId.get(l.to);
        if (!r1 || !r2) return;
        if (r1.z !== r2.z) {
            if (r2.z > r1.z) { up.add(r1.id); down.add(r2.id); } else { down.add(r1.id); up.add(r2.id); }
            return;
        }
        if (r1.z !== currentZ) return;
        const x1 = r1.x + HALF, y1 = r1.y + HALF, x2 = r2.x + HALF, y2 = r2.y + HALF;
        const custom = (l.dirFrom && !DIR_OFFSETS[l.dirFrom]) || (l.dirTo && !DIR_OFFSETS[l.dirTo]);
        ctx.beginPath();
        ctx.strokeStyle = custom ? '#6a5a8a' : '#444';
        ctx.lineWidth = 2;
        if (custom) ctx.setLineDash([5, 4]);
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.setLineDash([]);
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        // One-way arrow
        if (!l.dirFrom !== !l.dirTo) {
            const [ax, ay, bx, by] = l.dirFrom ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
            const ang = Math.atan2(by - ay, bx - ax);
            ctx.fillStyle = '#e67e22';
            ctx.beginPath();
            ctx.moveTo(mx + Math.cos(ang) * 7, my + Math.sin(ang) * 7);
            ctx.lineTo(mx + Math.cos(ang + 2.5) * 7, my + Math.sin(ang + 2.5) * 7);
            ctx.lineTo(mx + Math.cos(ang - 2.5) * 7, my + Math.sin(ang - 2.5) * 7);
            ctx.fill();
        }
        if (l.door && l.door.active) {
            ctx.fillStyle = l.door.state === 'locked' ? '#c0392b' : l.door.state === 'open' ? '#7f8c8d' : '#d35400';
            ctx.fillRect(mx - 4, my - 4, 8, 8);
        }
    });

    // Rooms
    const showLabels = zoom >= 0.75;
    ctx.font = '9px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    rooms.forEach(r => {
        if (r.z !== currentZ) return;
        const active = r === activeRoom;
        ctx.fillStyle = active ? '#e67e22' : '#2c3e50';
        ctx.fillRect(r.x, r.y, ROOM_SIZE, ROOM_SIZE);
        ctx.strokeStyle = active ? '#fff' : '#555';
        ctx.lineWidth = 1;
        ctx.strokeRect(r.x, r.y, ROOM_SIZE, ROOM_SIZE);
        if (r === draggingRoom && dragMoved) {
            ctx.save(); ctx.strokeStyle = '#e67e22'; ctx.setLineDash([4, 3]); ctx.lineWidth = 2;
            ctx.strokeRect(r.x - 2, r.y - 2, ROOM_SIZE + 4, ROOM_SIZE + 4); ctx.restore();
        }
        if (up.has(r.id)) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(r.x + 25, r.y + 5); ctx.lineTo(r.x + 30, r.y + 12); ctx.lineTo(r.x + 20, r.y + 12); ctx.fill(); }
        if (down.has(r.id)) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(r.x + 25, r.y + 30); ctx.lineTo(r.x + 30, r.y + 23); ctx.lineTo(r.x + 20, r.y + 23); ctx.fill(); }
        if (r.monsters.length) { ctx.fillStyle = "#8e44ad"; ctx.beginPath(); ctx.arc(r.x + ROOM_SIZE, r.y, 5, 0, 6.28); ctx.fill(); }
        if (r.objects.length) { ctx.fillStyle = "#27ae60"; ctx.beginPath(); ctx.arc(r.x + ROOM_SIZE, r.y + ROOM_SIZE, 5, 0, 6.28); ctx.fill(); }
        if (r.details.length) { ctx.fillStyle = "#3498db"; ctx.beginPath(); ctx.arc(r.x, r.y + ROOM_SIZE, 5, 0, 6.28); ctx.fill(); }
        if (r === rooms[0]) { ctx.fillStyle = "#f1c40f"; ctx.beginPath(); ctx.arc(r.x, r.y, 4, 0, 6.28); ctx.fill(); }
        if (showLabels) {
            // Truncate to the width of one grid cell so neighbouring labels never overlap.
            let name = r.name || '';
            const maxW = GRID - 6;
            if (ctx.measureText(name).width > maxW) {
                while (name.length > 1 && ctx.measureText(name + '…').width > maxW) name = name.slice(0, -1);
                name = name.trimEnd() + '…';
            }
            ctx.fillStyle = active ? '#f5c08a' : '#8a8a8a';
            ctx.fillText(name, r.x + HALF, r.y + ROOM_SIZE + 11);
        }
    });

    if (linkDrag) {
        ctx.strokeStyle = '#4a90e2'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(linkDrag.from.x + HALF, linkDrag.from.y + HALF); ctx.lineTo(linkDrag.x, linkDrag.y); ctx.stroke();
        ctx.setLineDash([]);
    }
    ctx.restore();

    if (!rooms.some(r => r.z === currentZ)) {
        ctx.fillStyle = '#666'; ctx.font = '14px Segoe UI, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`Level ${currentZ} is empty — double-click the map to create a room here.`, canvas.width / 2, canvas.height / 2);
    }
}

/* --- Tooltip --- */
function showTooltip(room, x, y) {
    const el = document.getElementById('room-tooltip');
    el.style.left = (x + 16) + 'px';
    el.style.top = (y + 16) + 'px';
    const exits = exitsOf(room).map(e => e.dir).join(', ') || 'none';
    el.innerHTML = `<strong>${esc(room.name)}</strong><br><span style="color:#888">Exits: ${esc(exits)}</span>`;
    el.style.display = 'block';
}
function hideTooltip() { document.getElementById('room-tooltip').style.display = 'none'; }

/* --- Mouse --- */
function worldPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - r.left - (canvas.width / 2 + camera.x)) / zoom,
        y: (e.clientY - r.top - (canvas.height / 2 + camera.y)) / zoom
    };
}
function roomAtPoint(p) {
    return rooms.find(rm => rm.z === currentZ && p.x > rm.x && p.x < rm.x + ROOM_SIZE && p.y > rm.y && p.y < rm.y + ROOM_SIZE);
}

function onDown(e) {
    if (e.button !== 0) return;
    const p = worldPos(e);
    const clicked = roomAtPoint(p);
    if (clicked && e.shiftKey) {
        linkDrag = { from: clicked, x: p.x, y: p.y };
    } else if (clicked) {
        draggingRoom = clicked;
        dragStartMouse = { x: e.clientX, y: e.clientY };
        dragOrigin = { x: clicked.x, y: clicked.y };
        dragMoved = false;
    } else {
        isPanning = true;
        lastMouse = { x: e.clientX, y: e.clientY };
        canvas.style.cursor = 'grabbing';
    }
}

function onMove(e) {
    if (isPanning) {
        camera.x += e.clientX - lastMouse.x; camera.y += e.clientY - lastMouse.y;
        lastMouse = { x: e.clientX, y: e.clientY };
        hideTooltip(); draw(); return;
    }
    if (linkDrag) {
        const p = worldPos(e); linkDrag.x = p.x; linkDrag.y = p.y;
        hideTooltip(); draw(); return;
    }
    if (draggingRoom) {
        const dx = (e.clientX - dragStartMouse.x) / zoom, dy = (e.clientY - dragStartMouse.y) / zoom;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
        if (dragMoved) { draggingRoom.x = dragOrigin.x + dx; draggingRoom.y = dragOrigin.y + dy; hideTooltip(); draw(); }
        return;
    }
    if (e.target !== canvas) { hideTooltip(); return; }
    const hovered = roomAtPoint(worldPos(e));
    if (hovered) showTooltip(hovered, e.clientX, e.clientY); else hideTooltip();
    canvas.style.cursor = hovered ? 'pointer' : 'default';
}

function onUp(e) {
    if (isPanning) { isPanning = false; canvas.style.cursor = 'default'; return; }
    if (linkDrag) {
        const target = roomAtPoint(worldPos(e));
        const from = linkDrag.from;
        linkDrag = null;
        draw();
        if (target && target !== from) quickLink(from, target);
        return;
    }
    if (!draggingRoom) return;
    if (dragMoved) {
        const snappedX = Math.round(draggingRoom.x / GRID) * GRID;
        const snappedY = Math.round(draggingRoom.y / GRID) * GRID;
        const collision = rooms.find(rm => rm !== draggingRoom && rm.z === draggingRoom.z && rm.x === snappedX && rm.y === snappedY);
        if (collision) { draggingRoom.x = dragOrigin.x; draggingRoom.y = dragOrigin.y; toast("That cell is occupied", 'warn'); }
        else { draggingRoom.x = snappedX; draggingRoom.y = snappedY; markDirty(); }
        draw();
    } else {
        activeRoom = draggingRoom;
        syncUI();
    }
    draggingRoom = null;
}

function onDblClick(e) {
    const p = worldPos(e);
    const clicked = roomAtPoint(p);
    if (clicked) { selectRoom(clicked); focusRoomName(); return; }
    const x = Math.round((p.x - HALF) / GRID) * GRID, y = Math.round((p.y - HALF) / GRID) * GRID;
    if (roomAt(x, y, currentZ)) return;
    const props = {};
    if (activeRoom) ROOM_INHERIT_KEYS.forEach(k => props[k] = activeRoom[k]);
    const r = createRoom(x, y, currentZ, "New Room", props);
    selectRoom(r);
    markDirty();
    toast("Room created (not linked). Shift-drag from another room to it to add an exit.");
}

/** Link two rooms with directions derived from their positions; open the exit editor if that would clash. */
function quickLink(a, b) {
    if (linkBetween(a, b)) { toast(`"${a.name}" and "${b.name}" are already linked — edit the exit in the Room tab.`, 'warn'); return; }
    const dir = geomDir(a, b), back = geomDir(b, a);
    const clash = exitsOf(a).some(e => e.dir === dir) || exitsOf(b).some(e => e.dir === back);
    activeRoom = a; currentZ = a.z; syncUI();
    if (clash) { openExitModal(null, { targetId: b.id, dir, back }); return; }
    newLink(a, b, dir, back);
    markDirty(); syncUI();
    toast(`Linked: ${dir} to "${b.name}", ${back} back.`, 'success');
}

/* --- Keyboard --- */
const KEY_DIRS = {
    ArrowUp: 'north', ArrowDown: 'south', ArrowLeft: 'west', ArrowRight: 'east',
    Numpad8: 'north', Numpad2: 'south', Numpad4: 'west', Numpad6: 'east',
    Numpad7: 'northwest', Numpad9: 'northeast', Numpad1: 'southwest', Numpad3: 'southeast',
    PageUp: 'up', PageDown: 'down', NumpadAdd: 'up', NumpadSubtract: 'down'
};

function onKey(e) {
    const t = e.target;
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    const mod = e.ctrlKey || e.metaKey;

    if (macroEdit) {
        if (e.key === 'Escape') { e.preventDefault(); closeMacroEditor(); }
        return;
    }
    if (modalSession) {
        if (e.key === 'Escape') { e.preventDefault(); cancelModal(true); }
        return;
    }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); downloadJSON(); return; }
    if (typing) {
        if (e.key === 'Escape') t.blur();
        return;
    }
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); return; }
    if (mod && e.key.toLowerCase() === 'c') { copyRoom(); return; }
    if (mod && e.key.toLowerCase() === 'v') { pasteRoom(); return; }
    if (mod || e.altKey) return;

    const dir = KEY_DIRS[e.code] || KEY_DIRS[e.key];
    if (dir) { e.preventDefault(); dig(dir, { copy: e.shiftKey }); return; }

    switch (e.key) {
        case 'Delete': e.preventDefault(); deleteRoom(); break;
        case 'Enter': case 'F2': e.preventDefault(); focusRoomName(); break;
        case 'Home': e.preventDefault(); centerOn(activeRoom); break;
        case '[': setLevel(currentZ - 1); break;
        case ']': setLevel(currentZ + 1); break;
        case '=': case '+': zoomIn(); break;
        case '-': zoomOut(); break;
        case '0': zoomReset(); break;
        case '?': openHelpModal(); break;
    }
}

function resize() {
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight;
    draw();
}
