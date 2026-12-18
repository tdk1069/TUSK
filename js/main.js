'use strict';
/* =========================================================================
   STARTUP
   ========================================================================= */
function init() {
    window.addEventListener('resize', resize);
    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('dblclick', onDblClick);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('keydown', onKey);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // Any edit anywhere schedules an undo snapshot + autosave (no-op if nothing actually changed).
    document.addEventListener('input', markDirty);
    document.addEventListener('change', markDirty);
    document.addEventListener('click', markDirty);

    // Clicking the dark area outside a dialog cancels it (asking first if anything changed).
    $('modal-overlay').addEventListener('mousedown', e => { if (e.target.id === 'modal-overlay') cancelModal(true); });

    window.addEventListener('beforeunload', e => {
        commit();
        if (isDirty()) { e.preventDefault(); e.returnValue = ''; }
    });

    resize();
    let restored = false;
    const auto = localStorage.getItem(AUTOSAVE_KEY);
    if (auto) {
        try {
            loadData(JSON.parse(auto), { keepView: false, activeId: null });
            restored = true;
        } catch (e) {
            console.warn("Autosave could not be restored", e);
        }
    }
    if (!restored) {
        buildStarterProject();
        syncSettingsInputs();
        centerOn(activeRoom);
        syncUI();
    }
    lastSnap = snapshotString();
    autosave();
    if (!restored) markSaved();
    updateStatus();
    if (restored) toast(`Restored your last session (${rooms.length} rooms). Use File → New Project to start fresh.`, 'info', 6000);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
