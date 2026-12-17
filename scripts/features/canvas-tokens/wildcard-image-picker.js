/**
 * Feature: Wildcard Image Picker
 * Description: A Token HUD button for tokens whose actor uses wildcard (random) token images. It opens a palette with
 *              every image to pick from; right-click on the button picks a random one, right-click on an image shows
 *              it in a popout. With more than a few images, a filter field above them narrows them by file name.
 *              The prototype token gets a default image used instead of a random one when the token is
 *              placed. File names can carry size values (`_scale1.5_`, `_height2_` …).
 *
 * Written from scratch after the module Token HUD Wildcard (mhilbrunner/token-hud-wildcard, originally by
 * javieros105); no code taken from it. It keeps that module's file name convention, and reads its default image
 * flag (`flags.token-hud-wildcard.default`) as a fallback. Differences, each one a problem in that module:
 *   - The palette is one of the HUD's own palettes (`data-action="togglePalette"`), so core keeps it open across HUD
 *     re-renders and closes the other palettes. It is filled only when opened, with cached thumbnails (Image
 *     Thumbnails, `createThumbnailObserver`), so no full-size image is loaded just because the HUD opened. Videos
 *     load their metadata only and play while hovered.
 *   - The image list comes from the world actor (`TokenDocument#baseActor`): core caches it there per actor
 *     (`Actor#getTokenImages`, cleared on prototype token changes), so unlinked tokens share one server request. It
 *     is fetched in a wrapper of `TokenHUD#_prepareContext`, which the render awaits, and the button is added in the
 *     `renderTokenHUD` hook without awaiting anything (no race with a HUD that re-rendered or closed meanwhile).
 *   - Uses the HUD's token (`app.document`), not the last controlled one. With several tokens of the same actor
 *     selected (and the HUD's token among them) the image applies to all of them.
 *   - Size values: only the values a file name carries are changed. Values carried by the previous image's name and
 *     not by the new one go back to the prototype token's. Everything else (a token resized by hand, mirroring) is
 *     kept. Only the file name is read, not the folders, and scale keeps the sign of a mirrored token.
 *   - The default image is passed to `Actor#getTokenDocument` (wrapper), so it only replaces the random pick core
 *     would make. Pasted, duplicated and scripted tokens with an image of their own keep it. Size values of the
 *     chosen image (default or random) apply on placement, unless the caller passed that value itself.
 *   - Media types from core (`ImageHelper.hasImageExtension`, `VideoHelper.hasVideoExtension`).
 *   - Filter field (from FILTER_MIN images): every word of the query has to appear in the file name (case and
 *     diacritics ignored; `_`, `-`, `.` count as spaces). Enter applies the first match, Escape clears the field, then
 *     returns focus to the canvas. Not focused when the palette opens: core gives focus back to the canvas so keyboard
 *     movement keeps working. The query survives HUD re-renders for the same token and is dropped when the HUD closes.
 *
 * Setting: `enableWildcardImagePicker` (world) only. File names are always read for size values.
 *
 * @introduced v14.46.0
 * @updated v14.46.1 (no player opt-out and no switch for size values in file names)
 * @updated v14.47.0 (filter field)
 */
import { MODULE_ID, debug, getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";
import { patchMethod } from "../../utils/patch-helper.js";
import { createThumbnailObserver, isThumbnailsActive } from "../ui-visuals/file-picker-thumbnails.js";

const PALETTE = "nftWildcard";
const DEFAULT_FLAG = "wildcardDefault";
/** Flag of the module Token HUD Wildcard, read when ours isn't set. */
const LEGACY_FLAG = "flags.token-hud-wildcard.default";
/** Fewest images that get a filter field (more than two rows of the palette). */
const FILTER_MIN = 9;

/**
 * Token fields a file name can set, each with its tags, most specific first (`_scaleX2` beats `_scale1.5`).
 * @type {Array<{field: string, tags: string[]}>}
 */
const FILE_NAME_FIELDS = [
    { field: "width", tags: ["width"] },
    { field: "height", tags: ["height"] },
    { field: "alpha", tags: ["alpha"] },
    { field: "texture.scaleX", tags: ["scaleX", "scale"] },
    { field: "texture.scaleY", tags: ["scaleY", "scale"] },
    { field: "texture.anchorX", tags: ["anchorX", "anchor"] },
    { field: "texture.anchorY", tags: ["anchorY", "anchor"] }
];
const SIGNED_FIELDS = new Set(["texture.scaleX", "texture.scaleY"]);
/** `_tag<number>`: the number directly follows the tag, so `_scale` never matches `_scaleX2`. */
const TAG_PATTERNS = new Map(["width", "height", "alpha", "scaleX", "scaleY", "scale", "anchorX", "anchorY", "anchor"]
    .map(tag => [tag, new RegExp(`_${tag}(\\d*\\.?\\d+)`)]));

/** @type {WeakMap<foundry.applications.hud.TokenHUD, string[]>} Images of the token the HUD is rendering. */
const _hudImages = new WeakMap();
/** @type {WeakMap<foundry.applications.hud.TokenHUD, {disconnect: Function}>} The palette's thumbnail observer. */
const _observers = new WeakMap();
/**
 * @type {WeakMap<foundry.applications.hud.TokenHUD, {tokenId: string, query: string, refocus: boolean}>}
 * The filter of the HUD's palette, kept across re-renders for the same token.
 */
const _filters = new WeakMap();

/** Whether the feature's world setting is on and Token HUD Wildcard isn't active. */
function isActive() {
    if (getUnavailableWith("tokenHudWildcard")?.isActive()) return false;
    return Boolean(getSetting("enableWildcardImagePicker"));
}

/* -------------------------------------------- */
/*  File names                                  */
/* -------------------------------------------- */

/**
 * The file name of a path, without folders, query or hash, decoded.
 * @param {string} path
 * @returns {string}
 */
function fileName(path) {
    const name = String(path ?? "").split(/[?#]/)[0].split("/").pop();
    try {
        return decodeURIComponent(name);
    } catch {
        return name;
    }
}

/**
 * The token values a file name sets.
 * @param {string} path
 * @returns {Record<string, number>} Field path → value
 */
export function parseFileNameValues(path) {
    const values = {};
    const name = fileName(path);
    if (!name.includes("_")) return values;
    for (const { field, tags } of FILE_NAME_FIELDS) {
        for (const tag of tags) {
            const match = TAG_PATTERNS.get(tag).exec(name);
            const value = match ? Number.parseFloat(match[1]) : NaN;
            if (Number.isFinite(value)) {
                values[field] = value;
                break;
            }
        }
    }
    if ("alpha" in values) values.alpha = Math.clamp(values.alpha, 0, 1);
    return values;
}

/**
 * Keep the sign of a mirrored scale.
 * @param {string} field
 * @param {number} value
 * @param {number} current
 * @returns {number}
 */
function withSign(field, value, current) {
    if (!SIGNED_FIELDS.has(field)) return value;
    return Math.abs(value) * (current < 0 ? -1 : 1);
}

/**
 * The update that gives a token a new image, with the size values of the new and the previous file name.
 * @param {TokenDocument} tokenDoc
 * @param {string} src
 * @returns {object}
 */
function imageUpdate(tokenDoc, src) {
    const update = { _id: tokenDoc.id, "texture.src": src };
    const next = parseFileNameValues(src);
    const previous = parseFileNameValues(tokenDoc.texture.src);
    const prototype = tokenDoc.baseActor?.prototypeToken;
    for (const { field } of FILE_NAME_FIELDS) {
        let value;
        if (field in next) value = next[field];
        else if ((field in previous) && prototype) value = foundry.utils.getProperty(prototype, field);
        else continue;
        if (typeof value !== "number") continue;
        update[field] = withSign(field, value, foundry.utils.getProperty(tokenDoc, field));
    }
    return update;
}

/**
 * @param {string} src
 * @returns {"image"|"video"|null}
 */
function mediaType(src) {
    const { ImageHelper, VideoHelper } = foundry.helpers.media;
    if (VideoHelper.hasVideoExtension(src)) return "video";
    if (ImageHelper.hasImageExtension(src)) return "image";
    return null;
}

/* -------------------------------------------- */
/*  Token HUD                                   */
/* -------------------------------------------- */

/**
 * The wildcard images of a token's actor, from core's cache on the world actor.
 * @param {TokenDocument} tokenDoc
 * @returns {Promise<string[]>} Images and videos, empty unless there are at least two
 */
async function tokenImages(tokenDoc) {
    const actor = tokenDoc?.baseActor;
    if (!actor?.prototypeToken?.randomImg) return [];
    const images = (await actor.getTokenImages()).filter(src => mediaType(src));
    return images.length > 1 ? images : [];
}

/**
 * TokenHUD#_prepareContext: fetch the images while core awaits the render, so the hook below needs no await.
 * @this {foundry.applications.hud.TokenHUD}
 */
async function wrapPrepareContext(wrapped, ...args) {
    const context = await wrapped(...args);
    _hudImages.delete(this);
    if (isActive()) {
        try {
            _hudImages.set(this, await tokenImages(this.document));
        } catch (err) {
            console.error(`${MODULE_ID} | Wildcard Image Picker:`, err);
        }
    }
    return context;
}

/**
 * Add the button and the (empty) palette. Core's _postRender opens the palette again if it was open.
 * @param {foundry.applications.hud.TokenHUD} app
 * @param {HTMLElement} element
 */
function onRenderTokenHUD(app, element) {
    _observers.get(app)?.disconnect();
    _observers.delete(app);
    const images = _hudImages.get(app);
    if (!images?.length || !isActive()) return;
    const column = element.querySelector(".col.right");
    if (!column) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "control-icon nft-wildcard-button";
    button.dataset.action = "togglePalette";
    button.dataset.palette = PALETTE;
    button.dataset.tooltip = "";
    button.ariaLabel = game.i18n.localize("NFT.WildcardImages.Button");
    button.innerHTML = `<i class="fa-solid fa-images" inert></i>`;

    const palette = document.createElement("div");
    palette.className = "palette nft-wildcard-images";
    palette.dataset.palette = PALETTE;
    const grid = document.createElement("div");
    grid.className = "nft-wildcard-grid";
    if (images.length >= FILTER_MIN) palette.append(createFilter(app, grid, images.length));
    palette.append(grid);
    column.append(button, palette);

    // Filled on the first click (this listener runs before core's delegated togglePalette), or now if it stays open
    button.addEventListener("click", () => fillPalette(app, grid, images));
    button.addEventListener("contextmenu", event => {
        event.preventDefault();
        event.stopPropagation();
        pickRandom(app, images);
    });
    if (app.activePalette === PALETTE) {
        fillPalette(app, grid, images);
        const state = _filters.get(app);
        if (state?.refocus) {
            state.refocus = false;
            palette.querySelector(".nft-wildcard-filter input")?.focus();
        }
    }

    palette.addEventListener("click", event => {
        const entry = event.target.closest(".nft-wildcard-entry");
        if (!entry) return;
        event.preventDefault();
        event.stopPropagation();
        applyImage(app, entry.dataset.src);
    });
    palette.addEventListener("contextmenu", event => {
        const entry = event.target.closest(".nft-wildcard-entry");
        if (!entry) return;
        event.preventDefault();
        event.stopPropagation();
        new foundry.applications.apps.ImagePopout({
            src: entry.dataset.src,
            uuid: app.document.actor?.uuid ?? null,
            window: { title: app.document.name }
        }).render({ force: true });
    });
}

/**
 * Lowercase words without diacritics; `_`, `-` and `.` separate words like spaces.
 * @param {string} text
 * @returns {string[]}
 */
function searchWords(text) {
    return String(text ?? "").stripDiacritics().toLowerCase().split(/[\s_.-]+/).filter(Boolean);
}

/**
 * The filter field above the images. Its query is restored if the HUD re-renders for the same token.
 * @param {foundry.applications.hud.TokenHUD} app
 * @param {HTMLElement} grid
 * @param {number} count
 * @returns {HTMLElement}
 */
function createFilter(app, grid, count) {
    const tokenId = app.document.id;
    let state = _filters.get(app);
    if (state?.tokenId !== tokenId) {
        state = { tokenId, query: "", refocus: false };
        _filters.set(app, state);
    }

    const wrapper = document.createElement("div");
    wrapper.className = "nft-wildcard-filter";
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-magnifying-glass";
    icon.inert = true;
    const input = document.createElement("input");
    input.type = "search";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.value = state.query;
    input.placeholder = game.i18n.format("NFT.WildcardImages.Filter", { count });
    input.ariaLabel = input.placeholder;
    wrapper.append(icon, input);

    const apply = () => {
        state.query = input.value;
        applyFilter(grid, input.value);
    };
    input.addEventListener("input", apply);
    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            const first = grid.querySelector(".nft-wildcard-entry:not(.hidden)");
            if (!first) return;
            // The update re-renders the HUD: focus the new field again
            state.refocus = first.dataset.src !== app.document.texture.src;
            applyImage(app, first.dataset.src);
        } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            if (input.value) {
                input.value = "";
                apply();
            } else canvas.app.view.focus();
        }
    });
    grid.dataset.empty = game.i18n.localize("NFT.WildcardImages.NoMatch");
    return wrapper;
}

/**
 * Show only the entries whose file name contains every word of the query.
 * @param {HTMLElement} grid
 * @param {string} query
 */
function applyFilter(grid, query) {
    const words = searchWords(query);
    let shown = 0;
    for (const entry of grid.querySelectorAll(".nft-wildcard-entry")) {
        const name = entry.dataset.search ?? "";
        const match = words.every(word => name.includes(word));
        entry.classList.toggle("hidden", !match);
        if (match) shown++;
    }
    grid.classList.toggle("nft-wildcard-empty", !shown && grid.childElementCount > 0);
}

/**
 * Fill the palette once: thumbnails for images, videos that load their metadata only and play while hovered.
 * @param {foundry.applications.hud.TokenHUD} app
 * @param {HTMLElement} grid
 * @param {string[]} images
 */
function fillPalette(app, grid, images) {
    if (grid.querySelector(".nft-wildcard-entry")) return;
    const current = app.document.texture.src;
    const thumbnails = isThumbnailsActive();
    const pending = [];
    for (const src of images) {
        const entry = document.createElement("div");
        entry.className = "nft-wildcard-entry";
        entry.classList.toggle("active", src === current);
        entry.dataset.src = src;
        entry.dataset.tooltipText = fileName(src);
        entry.dataset.search = searchWords(fileName(src)).join(" ");

        if (mediaType(src) === "video") {
            const video = document.createElement("video");
            Object.assign(video, { muted: true, loop: true, preload: "metadata", playsInline: true, src });
            entry.addEventListener("mouseenter", () => video.play().catch(() => {}));
            entry.addEventListener("mouseleave", () => video.pause());
            entry.append(video);
        } else {
            const img = document.createElement("img");
            img.alt = "";
            img.decoding = "async";
            img.loading = "lazy";
            // No src yet: the thumbnail observer sets a placeholder or a cached thumbnail
            if (thumbnails) img.dataset.nftThumbSrc = src;
            pending.push([img, src]);
            entry.append(img);
        }
        grid.append(entry);
    }
    // A query restored after a re-render
    const state = _filters.get(app);
    if (grid.dataset.empty && (state?.tokenId === app.document.id) && state.query) applyFilter(grid, state.query);

    if (thumbnails) {
        const observer = createThumbnailObserver({ root: grid, rootMargin: "200px 0px" });
        observer.observe(pending.map(([img]) => img));
        _observers.set(app, observer);
    }
    // Images the observer left alone (feature off, SVG, GIF, a thumbnail that failed before) load the file itself
    for (const [img, src] of pending) {
        if (!img.hasAttribute("src")) img.src = src;
    }
}

/**
 * The tokens an image applies to: the HUD's token, and with it selected, every selected token of the same actor.
 * @param {foundry.applications.hud.TokenHUD} app
 * @returns {TokenDocument[]}
 */
function targetTokens(app) {
    const tokenDoc = app.document;
    if (!app.object?.controlled || !tokenDoc.actorId) return [tokenDoc];
    const others = canvas.tokens.controlled
        .map(token => token.document)
        .filter(doc => (doc !== tokenDoc) && (doc.actorId === tokenDoc.actorId) && doc.isOwner);
    return [tokenDoc, ...others];
}

/**
 * @param {foundry.applications.hud.TokenHUD} app
 * @param {string} src
 */
async function applyImage(app, src) {
    if (!src || !app.document) return;
    const updates = targetTokens(app)
        .filter(doc => doc.texture.src !== src)
        .map(doc => imageUpdate(doc, src));
    if (!updates.length) return;
    try {
        await app.document.parent.updateEmbeddedDocuments("Token", updates);
        debug(`Wildcard Image Picker: ${updates.length} token(s) set to ${src}`);
    } catch (err) {
        console.error(`${MODULE_ID} | Wildcard Image Picker:`, err);
        ui.notifications.error("NFT.WildcardImages.UpdateFailed", { localize: true });
    }
}

/**
 * Right-click on the button: a random image other than the current one.
 * @param {foundry.applications.hud.TokenHUD} app
 * @param {string[]} images
 */
function pickRandom(app, images) {
    const choices = images.filter(src => src !== app.document.texture.src);
    if (!choices.length) return;
    applyImage(app, choices[Math.floor(Math.random() * choices.length)]);
}

/* -------------------------------------------- */
/*  Placing a token                             */
/* -------------------------------------------- */

/**
 * The default image of a prototype token, if it has one.
 * @param {PrototypeToken} prototype
 * @returns {string}
 */
function defaultImage(prototype) {
    return foundry.utils.getProperty(prototype, `flags.${MODULE_ID}.${DEFAULT_FLAG}`)
        || foundry.utils.getProperty(prototype, LEGACY_FLAG)
        || "";
}

/**
 * Actor#getTokenDocument: the default image instead of core's random pick, and the chosen image's size values.
 * Only when core would pick a random image, i.e. the caller didn't pass one.
 * @this {Actor}
 */
async function wrapGetTokenDocument(wrapped, data = {}, ...args) {
    const random = this.prototypeToken?.randomImg && !data?.texture?.src && isActive();
    if (!random) return wrapped(data, ...args);

    const fallback = defaultImage(this.prototypeToken);
    const passed = data ?? {};
    const tokenData = fallback ? foundry.utils.mergeObject(passed, { texture: { src: fallback } }, { inplace: false }) : passed;
    const tokenDoc = await wrapped(tokenData, ...args);
    try {
        const values = parseFileNameValues(tokenDoc.texture.src);
        const changes = {};
        for (const [field, value] of Object.entries(values)) {
            if (foundry.utils.hasProperty(passed, field)) continue;
            changes[field] = withSign(field, value, foundry.utils.getProperty(tokenDoc, field));
        }
        if (!foundry.utils.isEmpty(changes)) tokenDoc.updateSource(changes);
    } catch (err) {
        console.error(`${MODULE_ID} | Wildcard Image Picker:`, err);
    }
    return tokenDoc;
}

/* -------------------------------------------- */
/*  Prototype Token configuration               */
/* -------------------------------------------- */

/**
 * Add the default image field below "Randomize Wildcard Images" (core re-renders the tab when that is toggled).
 * @param {foundry.applications.sheets.PrototypeTokenConfig} app
 * @param {HTMLElement} element
 */
function onRenderPrototypeTokenConfig(app, element) {
    if (!isActive()) return;
    const source = app.token?._source;
    if (!source?.randomImg) return;
    const randomGroup = element.querySelector('[name="randomImg"]')?.closest(".form-group");
    if (!randomGroup || randomGroup.parentElement.querySelector(".nft-wildcard-default")) return;

    const name = `flags.${MODULE_ID}.${DEFAULT_FLAG}`;
    const id = `${app.id}-nft-wildcard-default`;
    const group = document.createElement("div");
    group.className = "form-group nft-wildcard-default";
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = game.i18n.localize("NFT.WildcardImages.DefaultLabel");
    const fields = document.createElement("div");
    fields.className = "form-fields";
    const picker = document.createElement("file-picker");
    picker.setAttribute("name", name);
    picker.setAttribute("type", "imagevideo");
    picker.id = id;
    picker.setAttribute("value", foundry.utils.getProperty(source, name) || foundry.utils.getProperty(source, LEGACY_FLAG) || "");
    fields.append(picker);
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = game.i18n.localize("NFT.WildcardImages.DefaultHint");
    group.append(label, fields, hint);
    randomGroup.after(group);
}

/* -------------------------------------------- */

/** Render the open Token HUD again, e.g. after a setting changed. */
export function refreshWildcardImagePicker() {
    const hud = canvas?.hud?.token;
    if (hud?.rendered && hud.object) hud.render();
}

export function initWildcardImagePicker() {
    patchMethod("foundry.applications.hud.TokenHUD.prototype._prepareContext", wrapPrepareContext, "WRAPPER");
    patchMethod("foundry.documents.Actor.prototype.getTokenDocument", wrapGetTokenDocument, "WRAPPER");
    Hooks.on("renderTokenHUD", onRenderTokenHUD);
    Hooks.on("closeTokenHUD", app => {
        _observers.get(app)?.disconnect();
        _observers.delete(app);
        _filters.delete(app);
    });
    Hooks.on("renderPrototypeTokenConfig", onRenderPrototypeTokenConfig);
}
