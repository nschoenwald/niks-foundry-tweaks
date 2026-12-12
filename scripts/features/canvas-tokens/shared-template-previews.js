/**
 * Feature: Shared Template Previews
 * Description: While someone places a spell template (or draws one with Foundry's template tools), everyone else on the
 *              same scene and level sees it move, before it is confirmed. A GM's previews only go to other GMs unless
 *              the world setting says otherwise.
 *
 * The idea comes from Template Preview Broadcast by Injust (MIT license,
 * https://gitlab.com/injustfr/foundry-template-previewer). Written from scratch for this module.
 *
 * Direct reference to Foundry V14:
 * - V14 templates are Regions. Systems and macros place them with RegionLayer#placeRegion (placeRegions calls it once
 *   per region, with the private options _regionIndex / _regionCount, and keeps all previews until the last one is
 *   placed). Its onChange option is called after every change of the preview's shape.
 * - Foundry's own template tools draw with RegionLayer#_updateDragPreview while RegionLayer#templateMode is on. Regions
 *   drawn outside that mode are the GM's own work and aren't shared.
 * - Either way the preview is destroyed when the placement ends, is cancelled or the canvas is torn down
 *   (destroyRegion hook), so that hook is the one place that ends the sharing.
 * - The others draw a real Region with previewType "creation", like Foundry's own preview. It lives in a container of
 *   its own, not in RegionLayer#preview: PlaceablesLayer#_canDragLeftStart refuses to draw anything while that
 *   container has children, and clearPreviewContainer (any cancelled drag there) destroys them.
 * - Same limits as core's planned token movement: Show Ruler permission, 100 ms between updates, same scene and level.
 *
 * @introduced v14.44.0
 */
import { debug, getSetting, isFeatureActive } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";
import { patchMethod } from "../../utils/patch-helper.js";
import { registerSocketHandlers, emitSocket } from "../../utils/socket-router.js";

/** Time between two updates of one preview. */
const SEND_MS = 100;

/** A confirmed preview stays until its region is created, at most this long. */
const HANDOVER_MS = 1500;

/** The created region needs a moment to be drawn before the preview goes away. */
const DRAW_MS = 100;

/** Region fields the others need to draw the preview. */
const SHARED_FIELDS = ["color", "shapes", "elevation", "restriction", "highlightMode", "displayMeasurements", "_shapeConstraints"];

/**
 * A preview this user is placing right now.
 * @typedef {object} PreviewSession
 * @property {string} id
 * @property {boolean} placed         From placeRegion (true) or drawn with the template tools (false).
 * @property {boolean} confirmed      Placed, and a region is about to be created from it.
 * @property {Set<string>} viewers    Ids of the users who were sent the preview.
 * @property {string} lastSent        The last data sent, to skip updates without a change.
 * @property {() => void} update      Throttled sending.
 */

/** @type {Map<Region, PreviewSession>} */
const _sessions = new Map();

/**
 * Another user's preview on this canvas.
 * @typedef {object} RemotePreview
 * @property {string} userId
 * @property {Region} region
 * @property {string} structure       Types of the shapes it was last drawn with.
 * @property {number|null} timer      Set once it is confirmed and waits for its region.
 */

/** @type {Map<string, RemotePreview>} "<user id>.<preview id>" -> preview */
const _remote = new Map();

/** @type {PIXI.Container|null} */
let _container = null;

let _initialized = false;

const isEnabled = () => !getUnavailableWith("templatePreviewBroadcast")?.isActive()
    && isFeatureActive("enableSharedTemplatePreviews");

const canSeeOthers = () => isEnabled() && isFeatureActive("enableSharedTemplatePreviews", "clientEnableSharedTemplatePreviews");

/* -------------------------------------------- */
/*  Sending                                     */
/* -------------------------------------------- */

/**
 * Whether a placed region is a template, or at least something everyone will see. Regions a macro places for the GM
 * (e.g. a spawn area) keep Foundry's default visibility and are not shared.
 * @param {object} data  The data handed to placeRegion.
 * @returns {boolean}
 */
function isShareable(data) {
    if (!data) return false;
    if (data.flags?.core?.MeasuredTemplate || data["flags.core.MeasuredTemplate"]) return true;
    return data.visibility === CONST.REGION_VISIBILITY.ALWAYS;
}

/**
 * Who sees this preview: users on the same scene and level. Players don't get a GM's preview unless the setting
 * allows it, and never one that is hidden or attached to a hidden token.
 * @param {RegionDocument} document
 * @returns {User[]}
 */
function getViewers(document) {
    if (!isEnabled() || !canvas.ready || !game.user.hasPermission("SHOW_RULER")) return [];
    const token = canvas.scene.tokens.get(document._source.attachment.token);
    const hidden = document.hidden || token?.hidden;
    const players = !hidden && (!game.user.isGM || getSetting("sharedTemplatePreviewsFromGM"));
    return game.users.filter(u => u.active && !u.isSelf && (players || u.isGM)
        && (u.viewedScene === canvas.scene.id) && (u.viewedLevel === canvas.level.id));
}

/**
 * Tell users that a preview is gone.
 * @param {PreviewSession} session
 * @param {Iterable<string>} userIds
 */
function sendEnd(session, userIds) {
    emitSocket({ action: "templatePreviewEnd", id: session.id, confirmed: session.confirmed }, { to: [...userIds] });
}

/**
 * Send the preview's current state. Runs at most every SEND_MS per preview.
 * @param {Region} preview
 * @param {PreviewSession} session
 */
function send(preview, session) {
    if (_sessions.get(preview) !== session || preview.destroyed) return;
    const viewers = new Set(getViewers(preview.document).map(u => u.id));

    // Someone who may not see it any more (e.g. it snapped to a hidden token) must not keep the last state
    const lost = [...session.viewers].filter(id => !viewers.has(id));
    if (lost.length) sendEnd(session, lost);
    const isNew = [...viewers].some(id => !session.viewers.has(id));
    session.viewers = viewers;
    if (!viewers.size) return;

    const source = preview.document.toObject();
    const region = {};
    for (const field of SHARED_FIELDS) region[field] = source[field];
    const serialized = JSON.stringify(region);
    if (!isNew && (serialized === session.lastSent)) return;
    session.lastSent = serialized;
    emitSocket({
        action: "templatePreview",
        id: session.id,
        sceneId: canvas.scene.id,
        levelId: canvas.level.id,
        region
    }, { to: [...viewers] });
}

/**
 * A preview of this user changed.
 * @param {Region} preview
 * @param {boolean} placed
 */
function share(preview, placed) {
    if (!preview || preview.destroyed || !isEnabled()) return;
    let session = _sessions.get(preview);
    if (!session) {
        session = { id: foundry.utils.randomID(), placed, confirmed: false, viewers: new Set(), lastSent: "" };
        session.update = foundry.utils.throttle(() => send(preview, session), SEND_MS);
        _sessions.set(preview, session);
    }
    session.update();
}

/**
 * destroyRegion: the placement ended, one way or another.
 * @param {Region} region
 */
function onDestroyRegion(region) {
    const session = _sessions.get(region);
    if (!session) return;
    _sessions.delete(region);
    if (session.viewers.size) sendEnd(session, session.viewers);
}

/**
 * Wrapper of RegionLayer#placeRegion.
 */
async function placeRegion(wrapped, data, options = {}) {
    if (!isEnabled() || !isShareable(data)) return wrapped(data, options);
    const document = await wrapped(data, {
        ...options,
        onChange: args => {
            share(args.preview, true);
            return options.onChange?.(args);
        }
    });

    // Last region of a placeRegions call: core keeps the previews until all are placed, and the caller (e.g. dnd5e)
    // creates the region only after they are gone. Until then the others keep seeing what was placed.
    const isLast = (options._regionIndex ?? 0) === ((options._regionCount ?? 1) - 1);
    if (document && isLast) {
        for (const [preview, session] of _sessions) {
            if (session.placed && preview.document.shapes.length) session.confirmed = true;
        }
    }
    return document;
}

/**
 * Wrapper of RegionLayer#_updateDragPreview: Foundry's template tools.
 */
function updateDragPreview(wrapped, event) {
    const result = wrapped(event);
    if (this.templateMode) share(event?.interactionData?.preview, false);
    return result;
}

/* -------------------------------------------- */
/*  Receiving                                   */
/* -------------------------------------------- */

/**
 * Socket handler, called by the module socket router.
 * @param {object} data
 * @param {string} senderId  The real sender, passed by the server.
 */
function onPreviewSocket(data, senderId) {
    if (!senderId || (senderId === game.user.id) || (typeof data?.id !== "string")) return;
    const key = `${senderId}.${data.id}`;
    if (data.action === "templatePreviewEnd") return endRemote(key, data.confirmed === true);

    if (!canSeeOthers() || !canvas.ready) return;
    if ((data.sceneId !== canvas.scene.id) || (data.levelId !== canvas.level.id)) return;
    const source = {};
    for (const field of SHARED_FIELDS) {
        if (data.region && (field in data.region)) source[field] = data.region[field];
    }
    if (!source.shapes?.length) return removeRemote(key);

    const existing = _remote.get(key);
    if (existing && !existing.region.destroyed) updateRemote(existing, source);
    else createRemote(key, senderId, source);
}

/** Types of a region's shapes. The shape controls are only rebuilt when the region is drawn again. */
const structureOf = shapes => shapes.map(s => `${s.type}.${s.base?.type ?? ""}`).join();

/**
 * @param {string} key
 * @param {string} userId
 * @param {object} source
 */
function createRemote(key, userId, source) {
    const document = new CONFIG.Region.documentClass({ name: "Preview", ...source }, { parent: canvas.scene });
    const region = new CONFIG.Region.objectClass(document);
    region._previewType = "creation";
    document._object = region;
    _remote.set(key, { userId, region, structure: structureOf(source.shapes), timer: null });
    getContainer().addChild(region);
    region.draw();
    debug("Shared Template Previews | Showing a preview of", game.users.get(userId)?.name);
}

/**
 * @param {RemotePreview} remote
 * @param {object} source
 */
function updateRemote(remote, source) {
    remote.region.document.updateSource(source);
    const structure = structureOf(source.shapes);
    const redraw = structure !== remote.structure;
    remote.structure = structure;
    remote.region.renderFlags.set(redraw ? { redraw: true } : { refreshShapes: true });
}

/**
 * Remove a preview: at once, or when its region appears.
 * @param {string} key
 * @param {boolean} confirmed
 */
function endRemote(key, confirmed) {
    const remote = _remote.get(key);
    if (!remote) return;
    if (confirmed) removeLater(key, remote, HANDOVER_MS);
    else removeRemote(key);
}

/**
 * @param {string} key
 * @param {RemotePreview} remote
 * @param {number} ms
 */
function removeLater(key, remote, ms) {
    clearTimeout(remote.timer);
    remote.timer = setTimeout(() => removeRemote(key), ms);
}

/**
 * @param {string} key
 */
function removeRemote(key) {
    const remote = _remote.get(key);
    if (!remote) return;
    _remote.delete(key);
    clearTimeout(remote.timer);
    if (!remote.region.destroyed) remote.region.destroy({ children: true });
}

/**
 * Remove every preview, or those of one user.
 * @param {string} [userId]
 */
function clearRemote(userId) {
    for (const [key, remote] of [..._remote]) {
        if (!userId || (remote.userId === userId)) removeRemote(key);
    }
}

/**
 * The container of the other users' previews, on top of the regions and out of reach of the mouse.
 * @returns {PIXI.Container}
 */
function getContainer() {
    if (_container && !_container.destroyed && (_container.parent === canvas.regions)) return _container;
    _container = canvas.regions.addChild(new PIXI.Container());
    _container.eventMode = "none";
    _container.interactiveChildren = false;
    return _container;
}

/**
 * createRegion: the region of a confirmed preview arrived.
 * @param {RegionDocument} document
 * @param {object} options
 * @param {string} userId
 */
function onCreateRegion(document, options, userId) {
    if (document.parent !== canvas.scene) return;
    for (const [key, remote] of _remote) {
        if ((remote.userId === userId) && (remote.timer !== null)) removeLater(key, remote, DRAW_MS);
    }
}

/* -------------------------------------------- */

/**
 * Re-evaluate after a setting change.
 */
export function updateSharedTemplatePreviews() {
    if (!canSeeOthers()) clearRemote();
    for (const session of _sessions.values()) session.update();
}

export function initSharedTemplatePreviews() {
    if (_initialized) return;
    _initialized = true;

    patchMethod("foundry.canvas.layers.RegionLayer.prototype.placeRegion", placeRegion, "WRAPPER");
    patchMethod("foundry.canvas.layers.RegionLayer.prototype._updateDragPreview", updateDragPreview, "WRAPPER");
    Hooks.on("destroyRegion", onDestroyRegion);
    Hooks.on("createRegion", onCreateRegion);
    Hooks.on("canvasTearDown", () => clearRemote());
    Hooks.on("userConnected", (user, connected) => {
        if (!connected) clearRemote(user.id);
    });
}

registerSocketHandlers("Shared Template Previews", ["templatePreview", "templatePreviewEnd"], onPreviewSocket);
