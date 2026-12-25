/**
 * Feature: Remember Windows
 * Description: Sheets and journals open where you last moved them, in the size you last gave them.
 *
 * Foundry only remembers a window until the page is reloaded. This keeps the place of each document's window in this
 * browser (hidden client setting), so it is personal and per device.
 *
 * - Saved when a drag of the header or the resize handle ends, never for windows that were only opened. The size is
 *   only saved after resizing, so windows with an automatic height keep it.
 * - Restored in `preRenderApplicationV2` of the first render: `options.position` is what Foundry applies to the window at
 *   the end of that render, and it keeps the window inside the screen. A saved size also wins over the size per sheet
 *   type that D&D 5e keeps, because it was given to this very document.
 * - Covers framed document sheets (`DocumentSheetV2`), by application id, which contains the document's uuid. Other
 *   windows (combat tracker, file picker, dialogs, tools) manage themselves. Windows in their own browser window and
 *   minimized ones aren't saved.
 * - Macro editors: Macro Editor Improvements keeps one size for all macros, so only their position is kept here then.
 * - "Reset Window Position" in the window's menu removes the entry and puts the window back to its own size, centered.
 *
 * @introduced v14.51.0
 */
import { MODULE_ID, debug, getSetting } from "../../context.js";
import { keepsMacroSize } from "./macro-editor.js";

/** Hidden client setting: application id → `{ left, top, width?, height?, time }`. */
export const WINDOWS_SETTING = "rememberedWindows";

/** Windows kept; the ones used longest ago are dropped first. */
const MAX_WINDOWS = 300;

/** @type {WeakSet<HTMLElement>} Watched window elements (each opening creates a new one) */
const _watched = new WeakSet();

/** @returns {Record<string, object>} */
function readWindows() {
    return game.settings.get(MODULE_ID, WINDOWS_SETTING) ?? {};
}

/**
 * Store the entries, newest first up to the limit.
 * @param {Record<string, object>} windows
 */
function writeWindows(windows) {
    const entries = Object.entries(windows).sort((a, b) => (b[1].time ?? 0) - (a[1].time ?? 0)).slice(0, MAX_WINDOWS);
    game.settings.set(MODULE_ID, WINDOWS_SETTING, Object.fromEntries(entries))
        .catch(err => console.error(`${MODULE_ID} | Remember Windows: could not save`, err));
}

/**
 * Whether this feature takes care of a window.
 * @param {ApplicationV2} app
 * @returns {boolean}
 */
function isCovered(app) {
    return getSetting("enableRememberWindows") && (app instanceof foundry.applications.api.DocumentSheetV2)
        && app.hasFrame && app.options.window.positioned && Boolean(app.document?.id);
}

/**
 * preRenderApplicationV2: put the saved place into the first render.
 * @param {ApplicationV2} app
 * @param {object} context
 * @param {object} options  Render options.
 */
function onPreRender(app, context, options) {
    if (!options?.isFirstRender || options.window?.detach || options.window?.windowId || !isCovered(app)) return;
    const saved = readWindows()[app.id];
    if (!saved) return;
    options.position ??= {};
    for (const key of ["left", "top"]) {
        if (Number.isFinite(saved[key])) options.position[key] = saved[key];
    }
    if (!app.options.window.resizable || keepsMacroSize(app)) return;
    for (const key of ["width", "height"]) {
        if (saved[key] > 0) options.position[key] = saved[key];
    }
}

/**
 * Save the place of a window after the user moved or resized it.
 * @param {ApplicationV2} app
 * @param {{left: number, top: number, width: number|string, height: number|string}} before
 * @param {boolean} resized  Whether the resize handle was used.
 */
function savePlace(app, before, resized) {
    if (!app.rendered || app.minimized || app.window?.windowId || !isCovered(app)) return;
    const { left, top, width, height } = app.position;
    if (!Number.isFinite(left) || !Number.isFinite(top)) return;
    if ([left === before.left, top === before.top, width === before.width, height === before.height].every(Boolean)) return;
    const windows = { ...readWindows() };
    const entry = { ...windows[app.id], left: Math.round(left), top: Math.round(top), time: Date.now() };
    if (resized && Number.isFinite(width) && Number.isFinite(height)) {
        entry.width = Math.round(width);
        entry.height = Math.round(height);
    }
    windows[app.id] = entry;
    writeWindows(windows);
    debug(`Remember Windows | ${app.id}`, entry);
}

/**
 * renderApplicationV2: watch the window's header and resize handle.
 * @param {ApplicationV2} app
 */
function onRender(app) {
    const element = app.element;
    if (!element || _watched.has(element) || !isCovered(app)) return;
    _watched.add(element);
    element.addEventListener("pointerdown", event => {
        const resized = Boolean(event.target.closest(".window-resize-handle"));
        if (!resized && !event.target.closest(".window-header")) return;
        const before = { ...app.position };
        // After Foundry's own handler has finished the drag
        event.view.addEventListener("pointerup", () => setTimeout(() => savePlace(app, before, resized)),
            { once: true, capture: true });
    }, { capture: true });
}

/**
 * getHeaderControlsApplicationV2: "Reset Window Position" while a place is saved.
 * @param {ApplicationV2} app
 * @param {object[]} controls
 */
function onHeaderControls(app, controls) {
    if (!Array.isArray(controls) || app.window?.windowId || !isCovered(app)) return;
    controls.push({
        icon: "fa-solid fa-arrows-to-dot",
        label: "NFT.RememberWindows.Reset",
        visible: () => app.id in readWindows(),
        onClick: () => {
            const windows = { ...readWindows() };
            delete windows[app.id];
            writeWindows(windows);
            const { width, height } = app.options.position;
            app.setPosition({ width, height, left: undefined, top: undefined });
        }
    });
}

/** Called in `setup`. */
export function initRememberWindows() {
    Hooks.on("preRenderApplicationV2", onPreRender);
    Hooks.on("renderApplicationV2", onRender);
    Hooks.on("getHeaderControlsApplicationV2", onHeaderControls);
}
