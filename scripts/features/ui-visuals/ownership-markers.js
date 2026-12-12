/**
 * Feature: Ownership Markers
 * Description: Shows GMs which players can see a document, next to its name in the sidebar directories and next to
 * the pages in a journal's table of contents. One shape per access level, in the player's color. A click opens
 * Foundry's ownership window.
 *
 * Same idea as the module Ownership Viewer (id "permission_viewer"), written from scratch.
 *
 * A marker appears for "All Players" (if they have access) and for every player whose access differs from that, so a
 * player who is shut out of a shared document shows up too. Levels are compared as they apply: a page that inherits
 * takes its journal's level.
 *
 * Each entry gets a single element whose markers are one SVG background. Laying out one element per marker cost more
 * than three times as much as the whole directory without them. Entries with the same access share a cloned template.
 *
 * Not covered on purpose: scenes (Foundry offers no ownership window for them in the sidebar), playlists, and
 * everything in compendiums, where the compendium's own ownership decides.
 *
 * @introduced v14.43.0
 */
import { getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

const ACTION = "nftConfigureOwnership";
const MARKER_CLASS = "nft-ownership";
const JOURNAL_CLASS = "nft-ownership-journal";
const DOCUMENT_NAMES = new Set(["Actor", "Cards", "Item", "JournalEntry", "Macro", "RollTable"]);

/** Size of one marker's cell in px, and markers per row (a sidebar entry has room for several rows). */
const CELL = 12;
const PER_ROW = 8;

/** Marker shapes on a 12×12 grid. */
const SHAPES = {
    LIMITED: "M6 .8 11.2 6 6 11.2 .8 6Z",
    OBSERVER: "M1.5 1.5h9v9h-9Z",
    OWNER: "M6 1a5 5 0 1 0 0 10A5 5 0 1 0 6 1Z",
    INHERIT: "M.8 1.5h10.4L6 10.8Z"
};
const BLOCKED_SHAPE = "M2.5 2.5l7 7M9.5 2.5l-7 7";

/**
 * Ready-made marker elements by access ("<who>:<level>:<effective level>" per marker).
 * @type {Map<string, HTMLElement>}
 */
const _templates = new Map();

/** @type {Record<number, string>|null} Level → name */
let _levelNames = null;

/** @returns {boolean} */
function isActive() {
    return game.user.isGM && getSetting("enableOwnershipMarkers")
        && !getUnavailableWith("ownershipViewer")?.isActive();
}

/* -------------------------------------------- */
/*  Access                                      */
/* -------------------------------------------- */

/**
 * @typedef {object} Access
 * @property {string} id         User id, or "default" for all players.
 * @property {number} level      The level set on the document (may be INHERIT).
 * @property {number} effective  The level that applies.
 */

/**
 * Who has access to a document: all players first, then each player whose access differs.
 * @param {ClientDocument} doc
 * @param {User[]} players
 * @param {boolean} withDefault  Include the marker for all players?
 * @returns {Access[]}
 */
function getAccess(doc, players, withDefault) {
    const { INHERIT, NONE } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const own = doc.ownership;
    const parent = doc.parent?.ownership;
    const defaultLevel = own.default ?? NONE;
    const parentDefault = Math.max(parent?.default ?? NONE, NONE);
    const resolve = (level, id) => (level === INHERIT ? Math.max(parent?.[id] ?? parentDefault, NONE) : level);

    const everyone = resolve(defaultLevel, "default");
    const access = [];
    if (withDefault && everyone > NONE) access.push({ id: "default", level: defaultLevel, effective: everyone });
    for (const { id } of players) {
        const level = own[id] ?? defaultLevel;
        const effective = resolve(level, id);
        if (effective !== everyone) access.push({ id, level, effective });
    }
    return access;
}

/* -------------------------------------------- */
/*  Markers                                     */
/* -------------------------------------------- */

/**
 * @param {Access} access
 * @param {number} index
 * @returns {string} SVG of one marker
 */
function drawMarker({ id, level, effective }, index) {
    const color = id === "default" ? null : game.users.get(id).color.css;
    const x = (index % PER_ROW) * CELL;
    const y = Math.floor(index / PER_ROW) * CELL;
    let content;
    if (effective === CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE) {
        // Gray underneath, so dark colors stay visible on dark backgrounds and light ones on light backgrounds
        content = `<g fill="none" stroke-linecap="round"><path d="${BLOCKED_SHAPE}" stroke="#808080" stroke-width="3.4"/>`
            + `<path d="${BLOCKED_SHAPE}" stroke="${color}" stroke-width="2"/></g>`;
    }
    else {
        const path = SHAPES[_levelNames[level]];
        const outline = `stroke="#808080" stroke-width=".8"`;
        if (color) content = `<path d="${path}" fill="${color}" ${outline}/>`;
        else {
            content = `<clipPath id="c"><path d="${path}"/></clipPath><g clip-path="url(#c)">`
                + `<path d="M0 0h12L6 6Z" fill="#2a2"/><path d="M12 0v12L6 6Z" fill="#26e"/>`
                + `<path d="M12 12H0l6-6Z" fill="#d22"/><path d="M0 12V0l6 6Z" fill="#fd0"/></g>`
                + `<path d="${path}" fill="none" ${outline}/>`;
        }
    }
    return `<g transform="translate(${x} ${y})">${content}</g>`;
}

/**
 * @param {Access} access
 * @returns {string} One line of the tooltip, e.g. "Ann: Owner" or "All Players: Inherit (Observer)"
 */
function describe({ id, level, effective }) {
    const name = id === "default" ? game.i18n.localize("OWNERSHIP.AllPlayers") : game.users.get(id).name;
    const label = value => game.i18n.localize(`OWNERSHIP.${_levelNames[value]}`);
    const text = level === effective ? label(level) : `${label(level)} (${label(effective)})`;
    return foundry.utils.escapeHTML(`${name}: ${text}`);
}

/**
 * @param {Access[]} access
 * @returns {HTMLElement}
 */
function createMarkers(access) {
    const key = access.map(a => `${a.id}:${a.level}:${a.effective}`).join("|");
    let template = _templates.get(key);
    if (!template) {
        template = document.createElement("span");
        template.className = MARKER_CLASS;
        template.dataset.action = ACTION;
        template.ariaLabel = game.i18n.localize("OWNERSHIP.Configure");
        if (access.length) {
            const width = Math.min(access.length, PER_ROW) * CELL;
            const height = Math.ceil(access.length / PER_ROW) * CELL;
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`
                + `${access.map(drawMarker).join("")}</svg>`;
            template.style.width = `${width}px`;
            template.style.height = `${height}px`;
            template.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
            template.dataset.tooltipHtml = access.map(describe).join("<br>");
        }
        else {
            // Nobody: only an icon to click, shown while the mouse is over the entry
            template.classList.add("nft-ownership-none");
            template.dataset.tooltip = "";
        }
        _templates.set(key, template);
    }
    return template.cloneNode(true);
}

/* -------------------------------------------- */
/*  Applications                                */
/* -------------------------------------------- */

/**
 * Where an application lists documents.
 * @param {ApplicationV2} app
 * @returns {{collection: Collection, selector: string, idKey: string, target?: string}|null}
 */
function getList(app) {
    const { DocumentDirectory } = foundry.applications.sidebar;
    const { JournalEntrySheet } = foundry.applications.sheets.journal;
    if (app instanceof DocumentDirectory) {
        if (!DOCUMENT_NAMES.has(app.documentName)) return null;
        if (app.collection instanceof foundry.documents.collections.CompendiumCollection) return null;
        return { collection: app.collection, selector: "li.directory-item.document[data-entry-id]", idKey: "entryId" };
    }
    if (app instanceof JournalEntrySheet) {
        if (app.document.inCompendium) return null;
        return {
            collection: app.document.pages,
            selector: ".toc li[data-page-id]",
            idKey: "pageId",
            target: ".page-heading"
        };
    }
    return null;
}

/**
 * Open Foundry's ownership window for the clicked entry, next to it.
 * @this {ApplicationV2}
 * @param {PointerEvent} _event
 * @param {HTMLElement} target
 */
function onConfigureOwnership(_event, target) {
    const list = getList(this);
    const li = target.closest("li");
    const doc = list?.collection.get(li?.dataset[list.idKey]);
    if (!doc) return;
    const width = 420;
    const { top, left, right } = li.getBoundingClientRect();
    const { innerHeight, innerWidth } = li.ownerDocument.defaultView;
    const position = {
        width,
        top: Math.max(Math.min(top, innerHeight - 350), 0),
        left: Math.max(left >= width ? left - width : Math.min(right, innerWidth - width), 0)
    };
    const config = new foundry.applications.apps.DocumentOwnershipConfig({ document: doc, position });
    // As a child, the window opens where a popped-out journal or directory is
    if (this.hasFrame) this.renderChild(config);
    else config.render({ force: true });
}

/**
 * Add, replace or remove the markers of a rendered application.
 * @param {ApplicationV2} app
 * @param {HTMLElement} element
 */
function updateMarkers(app, element) {
    const list = getList(app);
    if (!list) return;
    for (const old of element.querySelectorAll(`.${MARKER_CLASS}`)) old.remove();
    const active = isActive();
    if (list.target) element.classList.toggle(JOURNAL_CLASS, active);
    if (!active) return;

    app.options.actions[ACTION] ??= onConfigureOwnership;
    _levelNames ??= foundry.utils.invertObject(CONST.DOCUMENT_OWNERSHIP_LEVELS);
    const players = game.users.filter(u => !u.isGM).sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
    // Carolingian UI shows (and switches) the level of all players on journal pages itself
    const withDefault = !(list.target && game.modules.get("crlngn-ui")?.active);

    for (const li of element.querySelectorAll(list.selector)) {
        const doc = list.collection.get(li.dataset[list.idKey]);
        const parent = list.target ? li.querySelector(list.target) : li;
        if (doc && parent) parent.append(createMarkers(getAccess(doc, players, withDefault)));
    }
}

/** Redraw every open list: the setting or a user changed. Also reaches windows popped out of the browser tab. */
export function refreshOwnershipMarkers() {
    _templates.clear();
    for (const app of foundry.applications.instances.values()) {
        if (app.rendered) updateMarkers(app, app.element);
    }
}

export function initOwnershipMarkers() {
    if (!game.user.isGM) return;
    Hooks.on("renderDocumentDirectory", (app, element, _context, { parts }) => {
        if (!parts || parts.includes("directory")) updateMarkers(app, element);
    });
    Hooks.on("renderJournalEntrySheet", (app, element, _context, { parts }) => {
        if (!parts || parts.includes("sidebar")) updateMarkers(app, element);
    });
    Hooks.on("createUser", () => refreshOwnershipMarkers());
    Hooks.on("deleteUser", () => refreshOwnershipMarkers());
    Hooks.on("updateUser", (_user, changes) => {
        if (["color", "name", "role"].some(key => key in changes)) refreshOwnershipMarkers();
    });
}
