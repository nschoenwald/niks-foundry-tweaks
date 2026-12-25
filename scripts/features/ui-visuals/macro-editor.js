/**
 * Feature: Macro Editor Improvements
 * Description: An Apply button (and Ctrl+S / Cmd+S) saves a macro without closing its window, and the window opens in
 * the size you last gave it.
 *
 * One size for all macros, kept in this browser. Core renders the whole sheet again after every update, which replaces
 * the code editor and loses the cursor and the undo history. After an Apply only the footer is rendered (the window title
 * follows by itself), unless the macro's approval changed, which the body shows too.
 *
 * @introduced v14.41.0
 * @updated v14.51.0 (keepsMacroSize, for Remember Windows)
 */
import { MODULE_ID, getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

/** Hidden client setting holding `{ width, height }`. */
export const SIZE_SETTING = "macroEditorSize";

/** @type {WeakSet<object>} Windows whose size was restored */
const _seen = new WeakSet();

/** @type {Map<object, {approved: boolean, busy: boolean}>} Windows that are saving, with the macro's approval before */
const _saving = new Map();

/** How long after saving the update's render may still arrive, in milliseconds. */
const RENDER_GRACE = 500;

/** @returns {boolean} */
function isActive() {
    return getSetting("enableMacroEditor") && !getUnavailableWith("monksLittleDetails")?.isActive();
}

/**
 * Whether this feature sets the size of a window.
 * @param {ApplicationV2} app
 * @returns {boolean}
 */
export function keepsMacroSize(app) {
    return (app.document?.documentName === "Macro") && Boolean(isActive());
}

/**
 * Whether the macro exists already: one that is still being created is made by its Save button.
 * @param {MacroConfig} app
 * @returns {boolean}
 */
function canApply(app) {
    const macro = app.document;
    return app.isEditable && Boolean(macro.collection?.has(macro.id));
}

/**
 * Save without closing.
 * @param {MacroConfig} app
 */
async function applyChanges(app) {
    if (_saving.get(app)?.busy || !canApply(app)) return;
    const save = { approved: app.document.isApproved, busy: true };
    _saving.set(app, save);
    try {
        await app.submit();
        ui.notifications.info("NFT.MacroEditor.Saved", { format: { name: app.document.name } });
    } catch (err) {
        ui.notifications.error(err.message, { console: false });
        console.error(err);
    } finally {
        save.busy = false;
        setTimeout(() => {
            if (_saving.get(app) === save) _saving.delete(app);
        }, RENDER_GRACE);
    }
}

/**
 * Limit the render that follows an Apply to the footer, so the code editor stays as it is.
 * @param {MacroConfig} app
 */
function keepEditorOnApply(app) {
    const configure = app._configureRenderOptions;
    app._configureRenderOptions = function (options) {
        configure.call(this, options);
        if ((options.renderContext === "updateMacro") && (_saving.get(app)?.approved === app.document.isApproved)) options.parts = ["footer"];
    };
}

/**
 * @param {MacroConfig} app
 * @param {HTMLElement} element
 */
function onRender(app, element) {
    if (!isActive()) return;

    const saveButton = element.querySelector('.form-footer button[type="submit"]');
    if (saveButton && canApply(app) && !element.querySelector(".nft-macro-apply")) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "nft-macro-apply";
        button.dataset.tooltipText = game.i18n.localize("NFT.MacroEditor.ApplyTooltip");
        const icon = document.createElement("i");
        icon.className = "fa-solid fa-check";
        icon.inert = true;
        const label = document.createElement("span");
        label.textContent = game.i18n.localize("NFT.MacroEditor.Apply");
        button.append(icon, label);
        button.addEventListener("click", () => applyChanges(app));
        saveButton.after(button);
    }

    if (_seen.has(app)) return;
    _seen.add(app);
    keepEditorOnApply(app);

    // The element stays the same for the window's lifetime
    element.addEventListener("keydown", event => {
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || (event.code !== "KeyS")) return;
        if (!canApply(app)) return;
        event.preventDefault();
        event.stopPropagation();
        applyChanges(app);
    });

    if (app.window?.windowId) return; // opened in its own browser window, which has its own size
    const { width, height } = game.settings.get(MODULE_ID, SIZE_SETTING) ?? {};
    if (Number.isFinite(width) && Number.isFinite(height)) app.setPosition({ width, height });
    watchResize(app, element);
}

/**
 * Remember the size when the user finishes dragging the resize handle.
 * @param {MacroConfig} app
 * @param {HTMLElement} element
 */
function watchResize(app, element) {
    element.querySelector(".window-resize-handle")?.addEventListener("pointerdown", () => {
        element.ownerDocument.addEventListener("pointerup", () => {
            const { width, height } = app.position;
            if (app.window?.windowId || !Number.isFinite(width) || !Number.isFinite(height)) return;
            game.settings.set(MODULE_ID, SIZE_SETTING, { width: Math.round(width), height: Math.round(height) });
        }, { once: true });
    });
}

export function initMacroEditor() {
    Hooks.on("renderMacroConfig", onRender);
}
