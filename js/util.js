'use strict';
/* =========================================================================
   UTILITIES — escaping, numbers, ids, toasts, downloads, zip writer
   ========================================================================= */

/** Escape a value for safe use inside HTML text or a quoted attribute. */
function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Escape a value for the inside of an LPC string literal. */
function lpcEsc(s) {
    return String(s ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\r?\n/g, '\\n')
        .replace(/\t/g, ' ');
}

/** A complete, quoted LPC string literal. */
function q(s) { return `"${lpcEsc(s)}"`; }

/** Collapse newlines / runs of whitespace into single spaces. */
function oneLine(s) { return String(s ?? '').replace(/\s+/g, ' ').trim(); }

/** Parse a number; fall back to `def` only when the field is blank or not a number (0 is kept). */
function num(v, def = 0) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : def;
}
function int(v, def = 0) {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : def;
}

/** Short unique id, safe for use inside inline onclick='...' strings. */
let __uidCounter = 0;
function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}${(__uidCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

function makeSafe(s) {
    return String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || "unk";
}

/** Fast non-cryptographic string hash (used to tell whether the project changed since last save). */
function hashStr(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h >>> 0) + ':' + s.length;
}

/** Wrap a long string into a multi-line LPC call: fn("....." \n "....."); */
function formatLPC(fnName, text, indentLevel = 1) {
    const indent = "    ".repeat(indentLevel);
    const words = oneLine(text).split(' ').filter(Boolean).map(lpcEsc);
    const lines = [];
    let currentLine = "";
    words.forEach(word => {
        if (currentLine.length + word.length + 1 > 70 && currentLine.length) {
            lines.push(currentLine);
            currentLine = word + " ";
        } else {
            currentLine += word + " ";
        }
    });
    if (currentLine.trim().length > 0) lines.push(currentLine);

    if (lines.length === 0) return `${indent}${fnName}("");`;
    if (lines.length === 1) return `${indent}${fnName}("${lines[0].trim()}");`;

    const formattedLines = lines.map((line, i) => {
        const isFirst = i === 0, isLast = i === lines.length - 1;
        const content = isLast ? line.trim() : line;
        const prefix = isFirst ? `"` : `${indent}  "`;
        const suffix = isLast ? `");` : `"`;
        return prefix + content + suffix;
    }).join('\n');
    return `${indent}${fnName}(${formattedLines}`;
}

/* --- Toast notifications --- */
function toast(msg, type = 'info', ms = 3500) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 400); }, ms);
}

/* --- Download a Blob as a file (replaces FileSaver.js) --- */
function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* --- Minimal ZIP writer (store / no compression) — replaces JSZip --- */
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();
function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

/**
 * Build a .zip Blob from [{ path: "area/rooms/x.c", data: "text" }, ...].
 * Files are stored uncompressed, which every unzip tool accepts.
 */
function makeZip(files) {
    const enc = new TextEncoder();
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (Math.floor(now.getSeconds() / 2));
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

    const chunks = [];
    const central = [];
    let offset = 0;

    files.forEach(f => {
        const name = enc.encode(f.path);
        const data = enc.encode(f.data);
        const crc = crc32(data);

        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);         // version needed
        local.setUint16(6, 0x0800, true);     // flags: UTF-8 names
        local.setUint16(8, 0, true);          // method: store
        local.setUint16(10, dosTime, true);
        local.setUint16(12, dosDate, true);
        local.setUint32(14, crc, true);
        local.setUint32(18, data.length, true);
        local.setUint32(22, data.length, true);
        local.setUint16(26, name.length, true);
        local.setUint16(28, 0, true);
        chunks.push(local.buffer, name, data);

        const cd = new DataView(new ArrayBuffer(46));
        cd.setUint32(0, 0x02014b50, true);
        cd.setUint16(4, 20, true);            // version made by
        cd.setUint16(6, 20, true);            // version needed
        cd.setUint16(8, 0x0800, true);
        cd.setUint16(10, 0, true);
        cd.setUint16(12, dosTime, true);
        cd.setUint16(14, dosDate, true);
        cd.setUint32(16, crc, true);
        cd.setUint32(20, data.length, true);
        cd.setUint32(24, data.length, true);
        cd.setUint16(28, name.length, true);
        // extra len, comment len, disk no, internal attrs, external attrs = 0
        cd.setUint32(42, offset, true);
        central.push(cd.buffer, name);

        offset += 30 + name.length + data.length;
    });

    const cdSize = central.reduce((n, b) => n + (b.byteLength ?? b.length), 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);

    return new Blob([...chunks, ...central, end.buffer], { type: 'application/zip' });
}
