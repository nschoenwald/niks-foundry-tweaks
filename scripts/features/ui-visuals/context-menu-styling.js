/**
 * Feature: Context Menu Styling
 * Description: Color-codes destructive (Delete in red), additive (Duplicate in green) and visibility actions
 * (Reveal / Conceal in violet) in right-click context menus, in light and dark menus alike.
 *
 * Extension `contextMenuStyling` (system add-ons, see api.js): `deleteLabels`, `duplicateLabels`, `violetLabels`
 * (i18n keys of the system's own menu entries). `backgroundVars` is accepted for compatibility and ignored since
 * v14.24.0 (the colors adapt in CSS).
 *
 * @introduced v14.0.0 (moved from Nik's DnD5e Tweaks, added there in v14.34.0)
 * @updated v14.0.0 (system labels and background variable come from add-on extensions)
 * @updated v14.24.0 (rewritten: entries recognized by i18n key and icon only; colors adapt in CSS, no measuring)
 */
import { debug, isFeatureActive } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";
import { getExtensions } from "../../settings-registry.js";

/**
 * Context Menu Styling
 *
 * Each `ContextMenuEntry` keeps its `label` (usually an i18n key such as `SIDEBAR.Delete`) and `icon` (a class name or
 * an HTML string), and core stores the rendered `<li>` as `entry.element`. The kind of action is read from those two,
 * never from the visible text, so it works the same in every language and doesn't catch entries that merely start
 * with a word like "Remove" or "Copy" (e.g. "Copy Compendium ID", or "Remove Macro" from a hotbar slot):
 *   - delete: a trash icon (core uses it for every destructive entry, e.g. Delete, Remove Combatant, Remove Folder),
 *     or a key with a `…Delete…` segment (`COMPENDIUM.DeleteEntry`, `PLAYLIST.SoundDelete`, add-on keys).
 *   - duplicate: a copy or clone icon, or a key with a `…Duplicate…` segment.
 *   - violet: `CHAT.RevealMessage` / `CHAT.ConcealMessage`.
 *   Add-ons add exact keys through the extension.
 *
 * The colors (styles/style.css) are mixed with the menu's own text color, so they turn lighter on dark menus and
 * darker on light ones without measuring the background.
 */

/** Icons that mark an entry, by kind. Matched against whole class names. */
const ICONS = {
    delete: ["fa-trash", "fa-trash-can", "fa-trash-alt", "fa-trash-xmark", "fa-dumpster"],
    duplicate: ["fa-copy", "fa-clone"]
};

/** Key segments that mark an entry, by kind (case-sensitive, as i18n keys are written). */
const KEY_PATTERNS = {
    delete: /(?:^|\.)[A-Za-z0-9_]*Delete[A-Za-z0-9_]*(?:\.|$)/,
    duplicate: /(?:^|\.)[A-Za-z0-9_]*Duplicate[A-Za-z0-9_]*(?:\.|$)/
};

/** Exact keys that mark an entry, by kind (extensions add theirs). */
const CORE_KEYS = {
    delete: [],
    duplicate: [],
    violet: ["CHAT.RevealMessage", "CHAT.ConcealMessage"]
};

/** Extension field for each kind. */
const EXTENSION_FIELDS = { delete: "deleteLabels", duplicate: "duplicateLabels", violet: "violetLabels" };

/** CSS class for each kind. */
const CLASSES = { delete: "nft-context-delete", duplicate: "nft-context-duplicate", violet: "nft-context-violet" };

/**
 * Exact keys by kind, core's and every extension's.
 * @returns {Record<string, Set<string>>}
 */
function _keys() {
    const keys = {};
    for (const [kind, field] of Object.entries(EXTENSION_FIELDS)) {
        const extra = getExtensions("contextMenuStyling").flatMap(ext => (Array.isArray(ext[field]) ? ext[field] : []));
        keys[kind] = new Set([...CORE_KEYS[kind], ...extra]);
    }
    return keys;
}

/**
 * Class names of an entry's icon (a class string or an HTML string).
 * @param {string} [icon]
 * @returns {Set<string>}
 */
function _iconClasses(icon) {
    if (typeof icon !== "string") return new Set();
    const classes = icon.trim().startsWith("<") ? (icon.match(/class\s*=\s*["']([^"']*)["']/)?.[1] ?? "") : icon;
    return new Set(classes.split(/\s+/).filter(Boolean));
}

/**
 * The kind of action of a menu entry, or null.
 * @param {ContextMenuEntry} entry
 * @param {Record<string, Set<string>>} keys
 * @returns {"delete"|"duplicate"|"violet"|null}
 */
export function classifyEntry(entry, keys = _keys()) {
    const label = typeof entry?.label === "string" ? entry.label : (typeof entry?.name === "string" ? entry.name : "");
    const icons = _iconClasses(entry?.icon);
    for (const kind of ["delete", "duplicate", "violet"]) {
        if (keys[kind]?.has(label)) return kind;
        if (ICONS[kind]?.some(icon => icons.has(icon))) return kind;
        if (KEY_PATTERNS[kind]?.test(label)) return kind;
    }
    return null;
}

/**
 * Tag the rendered entries of a menu.
 * @param {ContextMenu} contextMenu
 */
function _applyContextMenuStyling(contextMenu) {
    const keys = _keys();
    for (const entry of contextMenu.menuItems ?? []) {
        const element = entry.element;
        if (!element) continue;
        const kind = classifyEntry(entry, keys);
        if (!kind) continue;
        element.classList.add(CLASSES[kind]);
        element.dataset.nftAction = kind;
    }
}

export function initContextMenuStyling() {
    // `_onRenderEntries` runs once the entries are rendered (and `entry.element` is set), before the menu is shown.
    patchMethod(
        "foundry.applications.ux.ContextMenu.prototype._onRenderEntries",
        async function(wrapped, menu, options = {}) {
            await wrapped(menu, options);
            try {
                if (isFeatureActive("enableContextMenuStyling", "clientEnableContextMenuStyling")) _applyContextMenuStyling(this);
            } catch (err) {
                console.error("Nik's Foundry Tweaks | Error applying context menu styling:", err);
            }
        },
        "WRAPPER"
    );

    debug("Context Menu Styling | Initialized");
}
