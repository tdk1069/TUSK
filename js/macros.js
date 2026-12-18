'use strict';
/* =========================================================================
   DESCRIPTION MACROS (comdesc.h) — DAYCHANGE, SEASONCHANGE, ALIGNCHANGE,
   CLASSCHANGE, RACECHANGE
   -------------------------------------------------------------------------
   The designer writes plain text. A variation is shown in the text as a
   readable marker such as [[Time 1]]; its versions are stored on the owner
   (a room for now) in owner.macros[id]. On export, text containing markers
   becomes  COMBINE(({ "text ", DAYCHANGE("..", "..", "..", ".."), "text" }))
   ========================================================================= */

const MACRO_TYPES = {
    day: {
        label: 'Time of day', token: 'Time', icon: '☀', fn: 'DAYCHANGE',
        slots: ['Night', 'Dawn', 'Day', 'Dusk'],
        help: 'Shows different text depending on the time of day on the mud.',
        placeholders: ['Moonlight silvers the cobbles.', 'The first traders are setting out their stalls.', 'Merchants shout over the bustling crowd.', 'Lamps are being lit as the stalls close.'],
    },
    season: {
        label: 'Season', token: 'Season', icon: '❄', fn: 'SEASONCHANGE',
        slots: ['Winter', 'Spring', 'Summer', 'Autumn'],
        help: 'Shows different text depending on the season.',
        placeholders: ['Snow lies thick on the branches.', 'Fresh green buds cover the trees.', 'The trees are heavy with leaves.', 'Russet leaves drift to the ground.'],
    },
    align: {
        label: 'Alignment', token: 'Align', icon: '⚖', fn: 'ALIGNCHANGE',
        slots: ['Good', 'Neutral', 'Evil'],
        help: 'Shows different text to good, neutral (alignment -200 to 200) and evil characters.',
        placeholders: ['A warm feeling of welcome washes over you.', 'The shrine seems indifferent to you.', 'You feel watched, and unwelcome.'],
    },
    class: {
        label: 'Class', token: 'Class', icon: '⚔', fn: 'CLASSCHANGE', map: true,
        keyLabel: 'Class', keys: () => Object.keys(CLASS_SPELLS).filter(c => c !== 'None').map(c => c.toLowerCase()),
        help: 'Shows extra text to particular classes (guilds). Everyone else sees the default.',
    },
    race: {
        label: 'Race', token: 'Race', icon: '♟', fn: 'RACECHANGE', map: true,
        keyLabel: 'Race', keys: () => RACES.map(r => r.toLowerCase()),
        help: 'Shows extra text to particular races. Everyone else sees the default.',
    },
};
const MACRO_TOKEN_RE = /\[\[(?:Time|Season|Align|Class|Race) (\d+)\]\]/g;
const tokenFor = (type, id) => `[[${MACRO_TYPES[type].token} ${id}]]`;

function newMacro(type) {
    const T = MACRO_TYPES[type];
    return T.map ? { type, entries: [{ key: 'default', text: '' }] } : { type, values: T.slots.map(() => '') };
}

/** Ids of the macros referenced in a piece of text, in order. */
function macroIdsIn(text) {
    return [...String(text ?? '').matchAll(MACRO_TOKEN_RE)].map(m => m[1]);
}

/** All the text fields of an owner that may contain markers. */
function macroTextsOf(owner) {
    if (owner && Array.isArray(owner.details)) return [owner.longDesc, ...owner.details.map(d => d.desc)];
    return [owner.long];
}

function usesMacros(owner, extra = false) {
    return extra || macroTextsOf(owner).some(t => macroIdsIn(t).some(id => owner.macros && owner.macros[id]));
}

/**
 * Split text into [{ text }, { id }] segments. The single space that normally
 * follows a marker is moved onto the end of every non-empty version instead,
 * so an empty version never leaves a double space behind.
 */
function splitMacroText(owner, text) {
    const segs = [];
    const src = String(text ?? '').replace(/\s+/g, ' ');
    let last = 0;
    for (const m of src.matchAll(MACRO_TOKEN_RE)) {
        if (m.index > last) segs.push({ text: src.slice(last, m.index) });
        const id = m[1];
        last = m.index + m[0].length;
        if (!owner.macros || !owner.macros[id]) continue;   // unknown marker: dropped (Check Area reports it)
        let trailing = false;
        if (src[last] === ' ' && last < src.length - 1) { trailing = true; last++; }
        segs.push({ id, trailing });
    }
    if (last < src.length) segs.push({ text: src.slice(last) });
    // Trim the outer ends of the whole description.
    if (segs.length && segs[0].text !== undefined) segs[0].text = segs[0].text.replace(/^ +/, '');
    const end = segs[segs.length - 1];
    if (end && end.text !== undefined) end.text = end.text.replace(/ +$/, '');
    return segs.filter(s => s.id || s.text);
}

const withTrail = (v, trailing) => (trailing && v.trim() ? v.trim() + ' ' : v.trim());

/** Wrap a string literal over several lines, keeping its leading/trailing spaces. */
function lpcLiteral(text, indent, width = 64) {
    const s = String(text ?? '').replace(/\s+/g, ' ');
    const pieces = s.match(/\s*\S+\s*/g);
    if (!pieces) return q(s);
    const lines = [];
    let cur = '';
    pieces.forEach(p => {
        if (cur && (cur + p).length > width) { lines.push(cur); cur = p; }
        else cur += p;
    });
    if (cur) lines.push(cur);
    return lines.map((l, i) => (i ? indent : '') + q(l)).join('\n');
}

/** LPC expression for one macro, e.g. DAYCHANGE("..", "..", "..", ".."). */
function macroExpr(owner, id, indent, trailing = false) {
    const m = owner.macros[id];
    const T = MACRO_TYPES[m.type];
    const in2 = indent + '    ';
    if (T.map) {
        const entries = m.entries.filter(e => String(e.key || '').trim());
        if (!entries.some(e => e.key === 'default')) entries.push({ key: 'default', text: '' });
        return `${T.fn}(([\n${entries.map(e => `${in2}${q(e.key.trim().toLowerCase())}: ${lpcLiteral(withTrail(e.text, trailing), in2 + '    ')}`).join(',\n')}\n${indent}]))`;
    }
    return `${T.fn}(\n${m.values.map(v => in2 + lpcLiteral(withTrail(v, trailing), in2 + '  ')).join(',\n')})`;
}

/** LPC expression for text that may contain markers: a plain literal, a lone macro, or COMBINE(...). */
function lpcTextExpr(owner, text, indent) {
    const segs = splitMacroText(owner, text);
    if (!segs.some(s => s.id)) return lpcLiteral(segs.map(s => s.text).join(''), indent + '  ');
    if (segs.length === 1) return macroExpr(owner, segs[0].id, indent, false);
    const in2 = indent + '    ';
    const parts = segs.map(s => s.id ? in2 + macroExpr(owner, s.id, in2, s.trailing) : in2 + lpcLiteral(s.text, in2 + '  '));
    return `COMBINE(({\n${parts.join(',\n')}\n${indent}}))`;
}

/** The set_long(...) line for an owner: plain wrapped text, or COMBINE when it has variations. */
function longCall(owner, text) {
    // Any marker (even an orphaned one, which lpcTextExpr drops) goes through the macro path.
    return macroIdsIn(text).length
        ? `    set_long(${lpcTextExpr(owner, text, '    ')});`
        : formatLPC("set_long", text);
}
/** ['#include <comdesc.h>'] when an owner's text uses variations, else []. */
function comdescInclude(owner) { return usesMacros(owner) ? ['#include <comdesc.h>'] : []; }

/** What a player would see, for the preview. ctx: { day, season, align: slot index; class, race: key }. */
function renderMacroText(owner, text, ctx) {
    return splitMacroText(owner, text).map(s => {
        if (!s.id) return s.text;
        const m = owner.macros[s.id];
        const T = MACRO_TYPES[m.type];
        let v;
        if (T.map) {
            const want = String(ctx[m.type] || 'default').toLowerCase();
            v = (m.entries.find(e => e.key.toLowerCase() === want) || m.entries.find(e => e.key === 'default') || { text: '' }).text;
        } else v = m.values[ctx[m.type] || 0] || '';
        return withTrail(v, s.trailing);
    }).join('');
}

/** Problems for Check Area. */
function macroIssues(owner, label) {
    const out = [];
    const referenced = new Set();
    macroTextsOf(owner).forEach(t => macroIdsIn(t).forEach(id => {
        referenced.add(id);
        if (!owner.macros || !owner.macros[id]) out.push(`${label} contains a marker for variation ${id}, which no longer exists — it will be left out. Remove the marker text.`);
    }));
    referenced.forEach(id => {
        const m = owner.macros && owner.macros[id];
        if (!m) return;
        const texts = MACRO_TYPES[m.type].map ? m.entries.map(e => e.text) : m.values;
        if (!texts.some(t => String(t).trim())) out.push(`${label}: ${tokenFor(m.type, id)} has no text in any version.`);
    });
    return out;
}

/* =========================================================================
   EDITOR UI
   A "field" ties a textarea to the object that owns its macros.
   ========================================================================= */
const MACRO_FIELDS = {
    'room-long': { owner: () => activeRoom, el: 'r-long', chips: 'r-long-macros', preview: true },
    'detail': { owner: () => activeRoom, el: 'detail-desc', chips: 'detail-macros', preview: true },
    'mon-long': { owner: () => monById(editMonId), el: 'mon-long', chips: 'mon-long-macros', preview: true },
    'obj-long': { owner: () => objById(editObjId), el: 'obj-long', chips: 'obj-long-macros', preview: true },
};

let macroEdit = null;          // the variation being edited in the small overlay
let macroPreviewCtx = { day: 2, season: 2, align: 1, class: 'default', race: 'default' };
const macroPreviewOpen = {};

function macroToolbar(fieldKey) {
    return `<div class="macro-bar"><span class="muted" title="Show different text by time of day, season, alignment, class or race">Vary:</span>${Object.entries(MACRO_TYPES).map(([type, T]) =>
        `<button type="button" class="macro-btn" title="${esc(T.help)}" onclick="startMacro('${fieldKey}','${type}')">${T.icon} ${esc(T.token)}</button>`).join('')}</div>`;
}

/** Re-draw the chips (and preview) under a field. */
function renderMacroUI(fieldKey) {
    const f = MACRO_FIELDS[fieldKey];
    const box = $(f.chips), el = $(f.el);
    if (!box || !el) return;
    const owner = f.owner();
    const ids = [...new Set(macroIdsIn(el.value))];
    if (!ids.length) { box.innerHTML = ''; return; }

    const chips = ids.map(id => {
        const m = owner.macros && owner.macros[id];
        if (!m) return `<span class="macro-chip missing" title="This marker's variation was deleted">⚠ marker ${esc(id)} has no variation <span class="remove" onclick="removeMacro('${fieldKey}','${id}')">✕</span></span>`;
        const T = MACRO_TYPES[m.type];
        const summary = T.map
            ? m.entries.filter(e => e.text.trim()).map(e => e.key).join(', ') || 'empty'
            : T.slots.map((s, i) => m.values[i].trim() ? s : null).filter(Boolean).join(', ') || 'empty';
        return `<span class="macro-chip" title="Click to edit" onclick="editMacro('${fieldKey}','${id}')">${T.icon} <b>${esc(T.token)} ${esc(id)}</b> <span class="muted">${esc(summary)}</span><span class="remove" title="Remove this variation" onclick="event.stopPropagation(); removeMacro('${fieldKey}','${id}')">✕</span></span>`;
    }).join('');

    let preview = '';
    if (f.preview) {
        const types = [...new Set(ids.map(id => owner.macros && owner.macros[id] && owner.macros[id].type).filter(Boolean))];
        const sel = type => {
            const T = MACRO_TYPES[type];
            if (T.map) {
                const keys = ['default', ...new Set(owner.macros && Object.values(owner.macros).filter(m => m.type === type).flatMap(m => m.entries.map(e => e.key)).filter(k => k && k !== 'default'))];
                return `<select onchange="macroPreviewCtx.${type}=this.value; renderMacroUI('${fieldKey}')">${keys.map(k => `<option value="${esc(k)}" ${macroPreviewCtx[type] === k ? 'selected' : ''}>${esc(k === 'default' ? `any other ${T.token.toLowerCase()}` : k)}</option>`).join('')}</select>`;
            }
            return `<select onchange="macroPreviewCtx.${type}=int(this.value); renderMacroUI('${fieldKey}')">${T.slots.map((s, i) => `<option value="${i}" ${macroPreviewCtx[type] === i ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
        };
        preview = `<details class="macro-preview" ${macroPreviewOpen[fieldKey] ? 'open' : ''} ontoggle="macroPreviewOpen['${fieldKey}'] = this.open">
            <summary>◉ Preview as a player sees it</summary>
            <div class="macro-preview-sel">${types.map(sel).join('')}</div>
            <div class="macro-preview-text">${esc(renderMacroText(owner, el.value, macroPreviewCtx)) || '<span class="muted">(nothing)</span>'}</div>
        </details>`;
    }
    box.innerHTML = `<div class="macro-chips">${chips}</div>${preview}`;
}

/** Start a new variation; the marker is inserted at the cursor when it is saved. */
function startMacro(fieldKey, type) {
    const f = MACRO_FIELDS[fieldKey];
    const el = $(f.el);
    const owner = f.owner();
    if (!owner.macros) owner.macros = {};
    if (!owner.macroSeq) owner.macroSeq = 1;
    macroEdit = { fieldKey, isNew: true, type, draft: newMacro(type), sel: [el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length] };
    openMacroEditor();
}

function editMacro(fieldKey, id) {
    const owner = MACRO_FIELDS[fieldKey].owner();
    const m = owner.macros[id];
    macroEdit = { fieldKey, isNew: false, id, type: m.type, draft: deepClone(m) };
    openMacroEditor();
}

/** Double-clicking a marker in the textarea opens it. */
function macroDblClick(fieldKey, el) {
    const pos = el.selectionStart;
    for (const m of el.value.matchAll(MACRO_TOKEN_RE)) {
        if (pos >= m.index && pos <= m.index + m[0].length) {
            const owner = MACRO_FIELDS[fieldKey].owner();
            if (owner.macros && owner.macros[m[1]]) { el.setSelectionRange(m.index, m.index + m[0].length); editMacro(fieldKey, m[1]); }
            return;
        }
    }
}

function removeMacro(fieldKey, id) {
    const f = MACRO_FIELDS[fieldKey];
    const owner = f.owner();
    const el = $(f.el);
    const m = owner.macros && owner.macros[id];
    if (m && !confirm(`Remove ${tokenFor(m.type, id)} and all of its text from this description?`)) return;
    const re = new RegExp(`\\s?\\[\\[(?:Time|Season|Align|Class|Race) ${id}\\]\\]`, 'g');
    el.value = el.value.replace(re, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    // Keep the data if another field of the same owner still uses this marker.
    if (owner.macros && !macroTextsOf(owner).some(t => macroIdsIn(t).includes(id))) delete owner.macros[id];
    renderMacroUI(fieldKey);
    markDirty();
}

function openMacroEditor() {
    const { type, draft, isNew } = macroEdit;
    const T = MACRO_TYPES[type];
    const owner = MACRO_FIELDS[macroEdit.fieldKey].owner();
    const id = isNew ? owner.macroSeq : macroEdit.id;
    $('macro-title').textContent = `${T.icon} ${T.label} variation — ${tokenFor(type, id)}`;
    $('macro-save').textContent = isNew ? 'Insert into description' : 'Save';
    let body = `<p class="hint">${esc(T.help)} ${isNew ? `It will appear where your cursor was, as the marker <code>${esc(tokenFor(type, id))}</code>.` : ''} Leave a box empty to show nothing then.</p>`;
    if (T.map) {
        body += `<datalist id="macro-keys">${T.keys().map(k => `<option value="${esc(k)}">`).join('')}</datalist><div id="macro-entries"></div>
            <button class="action-btn btn-grey btn-sm" style="margin-top:6px" onclick="macroAddEntry()">+ Add ${esc(T.keyLabel.toLowerCase())}</button>`;
    } else {
        body += T.slots.map((s, i) => `<label>${s}</label><textarea rows="2" data-slot="${i}" placeholder="${esc(T.placeholders[i])}">${esc(draft.values[i])}</textarea>`).join('');
    }
    $('macro-body').innerHTML = body;
    if (T.map) renderMacroEntries();
    $('macro-overlay').style.display = 'flex';
    setTimeout(() => { const first = $('macro-body').querySelector('textarea'); if (first) first.focus(); }, 0);
}

function readMacroForm() {
    const { type, draft } = macroEdit;
    if (MACRO_TYPES[type].map) {
        draft.entries = [...$('macro-entries').querySelectorAll('.macro-entry')].map(row => ({
            key: (row.querySelector('input') ? row.querySelector('input').value : 'default').trim().toLowerCase(),
            text: row.querySelector('textarea').value,
        }));
    } else {
        $('macro-body').querySelectorAll('textarea[data-slot]').forEach(t => draft.values[int(t.dataset.slot)] = t.value);
    }
}

function renderMacroEntries() {
    const T = MACRO_TYPES[macroEdit.type];
    $('macro-entries').innerHTML = macroEdit.draft.entries.map((e, i) => e.key === 'default'
        ? `<div class="macro-entry"><label>Everyone else (default)</label><textarea rows="2">${esc(e.text)}</textarea></div>`
        : `<div class="macro-entry"><div class="row-between"><input list="macro-keys" value="${esc(e.key)}" placeholder="${esc(T.keyLabel.toLowerCase())}, e.g. ${esc(T.keys()[0] || '')}"><button class="btn-red btn-sm" onclick="macroRemoveEntry(${i})">✕</button></div><textarea rows="2">${esc(e.text)}</textarea></div>`).join('');
}
function macroAddEntry() { readMacroForm(); macroEdit.draft.entries.splice(macroEdit.draft.entries.length - 1, 0, { key: '', text: '' }); macroEdit.draft.entries.sort((a, b) => (a.key === 'default') - (b.key === 'default')); renderMacroEntries(); }
function macroRemoveEntry(i) { readMacroForm(); macroEdit.draft.entries.splice(i, 1); renderMacroEntries(); }

function saveMacroEditor() {
    readMacroForm();
    const { fieldKey, isNew, draft } = macroEdit;
    const f = MACRO_FIELDS[fieldKey];
    const owner = f.owner();
    if (MACRO_TYPES[draft.type].map) {
        draft.entries = draft.entries.filter(e => e.key === 'default' || e.key || e.text.trim());
        if (draft.entries.some(e => e.key !== 'default' && !e.key)) { alert(`Give every entry a ${MACRO_TYPES[draft.type].keyLabel.toLowerCase()}.`); return; }
    }
    let id = macroEdit.id;
    if (isNew) {
        id = String(owner.macroSeq++);
        const el = $(f.el);
        const [a, b] = macroEdit.sel;
        const before = el.value.slice(0, a), after = el.value.slice(b);
        const token = (before && !/\s$/.test(before) ? ' ' : '') + tokenFor(draft.type, id) + (after && !/^\s/.test(after) ? ' ' : '');
        el.value = before + token + after;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.focus();
        el.setSelectionRange(before.length + token.length, before.length + token.length);
    }
    owner.macros[id] = draft;
    closeMacroEditor();
    renderMacroUI(fieldKey);
    markDirty();
}

function closeMacroEditor() {
    $('macro-overlay').style.display = 'none';
    $('macro-body').innerHTML = '';
    macroEdit = null;
}
