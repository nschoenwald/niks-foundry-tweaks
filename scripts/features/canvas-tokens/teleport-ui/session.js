/**
 * Enhanced Teleport Targeting UI: the destination picking session (one at a time). Shows the banner, the ghost
 * preview and (without Automated Animations) the range border, follows the cursor, and ends on a valid click, ESC,
 * Cancel, a scene change or the caster's deletion. Part of the feature in `../autoanimations-teleport-ui.js`.
 *
 * Modes:
 *   - "aa": Automated Animations moves the token on its own click listener; the session only shows the UI and ends
 *     when that click lands on a valid spot. The A-A adapter (`aa-adapter.js`) captures and removes A-A's listener.
 *   - "blfx" / "api": the session resolves the destination itself through `resolve`, in BLFX's crosshair shape
 *     `{ x, y, rotation, distance, center }`, or null when cancelled.
 * Adapters hook into a session's life with `onSessionEvent("start" | "cancel" | "cleanup", fn)`.
 *
 * @introduced v14.24.0 (split out of autoanimations-teleport-ui.js)
 * @updated v14.37.0 (API sessions: `canPlace` lets the add-on refuse spots, with a reason on the banner)
 */
import { debug } from "../../../context.js";
import { attachHudPositioning } from "../../../utils/hud-position-helper.js";
import { createTeleportHud, removeHud, setHudRange, updateHudVisuals } from "./hud.js";
import { createGhost, destroyGhost, moveGhost, updateGhostVisuals } from "./ghost.js";
import { createRangeGraphics, destroyRangeGraphics, drawRangeBorder } from "./range-border.js";

/** The running session, or null. */
let activeSession = null;
let isUpdatingGhost = false;
let lastMoveErrorLogged = false;
let pendingMoveRAF = null;

/** @type {Record<"start"|"cancel"|"cleanup", Function[]>} Adapter callbacks, called with the session */
const listeners = { start: [], cancel: [], cleanup: [] };

/**
 * Register a callback for a session event. `start` runs before the session's own listeners are bound, `cancel` when
 * the user cancels (before cleanup), `cleanup` whenever a session ends.
 * @param {"start"|"cancel"|"cleanup"} event
 * @param {(session: object) => void} fn
 */
export function onSessionEvent(event, fn) {
    listeners[event].push(fn);
}

/**
 * @param {"start"|"cancel"|"cleanup"} event
 * @param {object} session
 */
function emit(event, session) {
    for (const fn of listeners[event]) {
        try {
            fn(session);
        } catch (err) {
            console.warn(`Nik's Foundry Tweaks | Teleport UI: ${event} handler failed: ${err?.message || err}`);
        }
    }
}

/** @returns {object|null} The running session. */
export function getActiveSession() {
    return activeSession;
}

/**
 * Start a session, replacing a running one.
 * @param {object} options
 * @param {"aa"|"blfx"|"api"} [options.mode="aa"]
 * @param {Token} options.sourceToken
 * @param {Item} [options.item]
 * @param {string} options.itemName
 * @param {number|null} options.range         Maximum distance, or null for no limit (distance shown only)
 * @param {boolean} [options.checkCollision]
 * @param {string} [options.measureType]      A-A's border shape
 * @param {string} [options.customImg]        Image shown as the preview instead of the token
 * @param {number} [options.customImgScale]
 * @param {Function} [options.resolve]        blfx / api: called once with the placement, or null when cancelled
 * @param {Function} [options.canPlace]       api: `(topLeft, { center, distance }) => true | string`, a string refuses the spot
 * @returns {boolean} Whether the session started.
 */
export function startTeleportSession({ mode = "aa", sourceToken, item, itemName, range, checkCollision, measureType, customImg, customImgScale, resolve, canPlace }) {
    try {
        if (activeSession) cleanupSession(false);

        const session = {
            mode, resolve, sourceToken, item, itemName, range, checkCollision, measureType, canPlace,
            onPointerMoveBound: () => onPointerMove(),
            onPointerDownBound: event => onPointerDown(event),
            onKeyDownBound: event => onKeyDown(event)
        };
        // Set at once, so a failure below still cleans up what was created
        activeSession = session;
        emit("start", session);

        session.hud = createTeleportHud({ itemName, range, onCancel: () => cancelTeleport() });
        document.body.appendChild(session.hud);
        session.detachPositioning = attachHudPositioning(session.hud);
        session.ghost = createGhost(sourceToken, { customImg, customImgScale });
        // A-A draws its own range border; BLFX and API sessions get ours
        session.rangeGraphics = (mode !== "aa") ? createRangeGraphics() : null;

        const canvasElement = canvas.app?.canvas ?? canvas.app?.view;
        if (canvasElement) canvasElement.style.cursor = "crosshair";
        document.body.classList.add("nft-teleport-active");

        window.addEventListener("pointermove", session.onPointerMoveBound, { passive: true });
        canvas.app?.stage?.addListener("pointerdown", session.onPointerDownBound);
        window.addEventListener("keydown", session.onKeyDownBound, true);

        lastMoveErrorLogged = false;
        drawRangeBorder(session, true);
        if (canvas.mousePosition) updateGhostAndHud(canvas.mousePosition);
        return true;
    } catch (err) {
        console.error(`Nik's Foundry Tweaks | Failed to start Teleport UI session: ${err?.message || err}`);
        ui.notifications?.error(`Teleport UI Error: ${err.message}`);
        // A BLFX session that fails to start falls back to BLFX's own crosshair, so don't resolve it here
        if (activeSession) activeSession.resolve = null;
        cleanupSession(false);
        return false;
    }
}

/**
 * Change the running session's range and refresh the banner and border (A-A's preset range for a BLFX session).
 * @param {number|null} range
 */
export function setSessionRange(range) {
    const session = activeSession;
    if (!session || !Number.isFinite(range) || (range <= 0)) return;
    session.range = range;
    setHudRange(session.hud, range);
    if ((session.mode !== "aa") && !session.rangeGraphics) session.rangeGraphics = createRangeGraphics();
    session.borderInRange = undefined;
    drawRangeBorder(session, true);
    session.lastSnappedX = session.lastSnappedY = undefined;
    if (canvas.mousePosition) updateGhostAndHud(canvas.mousePosition);
}

/**
 * The ghost's top-left corner for the cursor position.
 * A-A puts the token's top-left on the hovered grid space (matching where A-A moves it); BLFX and API sessions center
 * the token on the cursor and snap it like a token drag (matching BLFX's own crosshair).
 * @param {{x: number, y: number}} mousePos
 * @returns {{x: number, y: number}}
 */
function getDestination(mousePos) {
    const { mode, sourceToken } = activeSession;
    if (mode !== "aa") {
        const position = { x: mousePos.x - (sourceToken.w / 2), y: mousePos.y - (sourceToken.h / 2) };
        return sourceToken.getSnappedPosition?.(position) ?? canvas.grid.getTopLeftPoint(mousePos);
    }
    return canvas.grid.getTopLeftPoint(mousePos);
}

/**
 * Grid distance from the caster to a destination (both top-left corners).
 * @param {Token} sourceToken
 * @param {{x: number, y: number}} topLeft
 * @returns {number}
 */
function measureDistance(sourceToken, topLeft) {
    try {
        return canvas.grid.measurePath([sourceToken, topLeft], { gridSpaces: true }).distance;
    } catch {
        const dx = (topLeft.x - sourceToken.x) / (canvas.grid.size || 100);
        const dy = (topLeft.y - sourceToken.y) / (canvas.grid.size || 100);
        return Math.round(Math.hypot(dx, dy) * (canvas.scene?.grid?.distance || 5));
    }
}

/**
 * Whether a wall blocks the way to the cursor (only when the session checks collisions).
 * @param {{x: number, y: number}} mousePos
 * @returns {boolean}
 */
function isBlockedAt(mousePos) {
    const { sourceToken, checkCollision } = activeSession;
    if (!checkCollision || (typeof sourceToken.checkCollision !== "function")) return false;
    try {
        return !!sourceToken.checkCollision(canvas.grid.getCenterPoint(mousePos));
    } catch {
        return false;
    }
}

/**
 * Why the add-on refuses a destination (`canPlace` of an API session), or null when it is fine.
 * @param {{x: number, y: number}} topLeft
 * @param {number} distance
 * @returns {string|null}
 */
function refusalAt(topLeft, distance) {
    const { canPlace, sourceToken } = activeSession;
    if (typeof canPlace !== "function") return null;
    try {
        const center = sourceToken.getCenterPoint?.(topLeft)
            ?? { x: topLeft.x + (sourceToken.w / 2), y: topLeft.y + (sourceToken.h / 2) };
        const result = canPlace({ x: topLeft.x, y: topLeft.y }, { center, distance });
        if (result === true) return null;
        return (typeof result === "string" && result) ? result : game.i18n.localize("NFT.Teleport.PathBlocked");
    } catch (err) {
        console.warn(`Nik's Foundry Tweaks | Teleport UI: canPlace failed: ${err?.message || err}`);
        return null;
    }
}

/**
 * Coalesce pointer moves to one update per frame; log an error only once per session.
 */
function onPointerMove() {
    if (!activeSession || pendingMoveRAF) return;
    pendingMoveRAF = requestAnimationFrame(() => {
        pendingMoveRAF = null;
        if (!activeSession || isUpdatingGhost) return;
        try {
            const mousePos = canvas.mousePosition;
            if (!mousePos) return;
            isUpdatingGhost = true;
            updateGhostAndHud(mousePos);
        } catch (err) {
            if (!lastMoveErrorLogged) {
                console.error(`Nik's Foundry Tweaks | Error updating teleport destination preview: ${err?.message || err}`);
                ui.notifications?.error(`Teleport Preview Error: ${err.message}`);
                lastMoveErrorLogged = true;
            }
        } finally {
            isUpdatingGhost = false;
        }
    });
}

/**
 * Move the ghost and refresh the banner and border for the cursor position (once per grid space).
 * @param {{x: number, y: number}} mousePos
 */
function updateGhostAndHud(mousePos) {
    const session = activeSession;
    if (!mousePos || !session) return;
    const { sourceToken, range, ghost, hud } = session;

    const topLeft = getDestination(mousePos);
    if (!topLeft) return;
    // Within the same grid space, position, distance and collision are the same
    if ((session.lastSnappedX === topLeft.x) && (session.lastSnappedY === topLeft.y)) return;
    session.lastSnappedX = topLeft.x;
    session.lastSnappedY = topLeft.y;

    moveGhost(ghost, topLeft);
    const distance = measureDistance(sourceToken, topLeft);
    const inRange = (range == null) || (distance <= range);
    const refusal = inRange ? refusalAt(topLeft, distance) : null;
    const isBlocked = isBlockedAt(mousePos) || !!refusal;
    const isValid = inRange && !isBlocked;

    if (ghost) updateGhostVisuals(ghost, { isValid, inRange, isBlocked, sourceToken });
    if (hud) updateHudVisuals(hud, { distance, range, isValid, inRange, isBlocked, refusal });
    drawRangeBorder(session, inRange);
}

/**
 * Left click: end the session on a valid destination. Right click is ignored so canvas panning keeps working.
 * @param {PIXI.FederatedPointerEvent} event
 */
function onPointerDown(event) {
    const session = activeSession;
    if (!session) return;
    if ((event.data?.button ?? event.button) !== 0) return;
    const mousePos = canvas.mousePosition;
    if (!mousePos) return;

    const { mode, sourceToken, range } = session;
    const topLeft = getDestination(mousePos);
    if (!topLeft) return;
    const distance = measureDistance(sourceToken, topLeft);
    const valid = ((range == null) || (distance <= range)) && !isBlockedAt(mousePos) && !refusalAt(topLeft, distance);
    if (!valid) return;

    if (mode !== "aa") {
        // BLFX / API: hand back the destination, in the shape of BLFX's crosshair
        const center = sourceToken.getCenterPoint?.(topLeft)
            ?? { x: topLeft.x + (sourceToken.w / 2), y: topLeft.y + (sourceToken.h / 2) };
        session.result = {
            x: topLeft.x,
            y: topLeft.y,
            rotation: sourceToken.document?.rotation ?? 0,
            distance: Math.trunc(distance),
            center
        };
        debug(`Teleport destination clicked (${mode}); handing it back.`);
    } else {
        // A-A's own listener moves the token and plays the sequence
        debug("Valid teleport destination clicked; cleaning up UI for animation sequence.");
    }
    cleanupSession(false);
}

/**
 * ESC cancels.
 * @param {KeyboardEvent} event
 */
function onKeyDown(event) {
    if (!activeSession) return;
    if ((event.key === "Escape") || (event.code === "Escape")) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        cancelTeleport();
    }
}

/**
 * Cancel the running session without moving the token.
 */
export function cancelTeleport() {
    if (!activeSession) return;
    debug("Canceling teleport targeting session via ESC or Cancel button");
    emit("cancel", activeSession);
    cleanupSession(true);
    ui.notifications?.info("Teleport canceled.");
}

/**
 * End the running session: remove the UI and listeners, and hand the result (or null) to a waiting caller.
 * @param {boolean} [isCancel=false]
 */
export function cleanupSession(isCancel = false) {
    const session = activeSession;
    if (!session) return;
    activeSession = null;

    session.detachPositioning?.();
    removeHud(session.hud);
    destroyGhost(session.ghost);
    destroyRangeGraphics(session.rangeGraphics);

    const canvasElement = canvas.app?.canvas ?? canvas.app?.view;
    if (canvasElement) canvasElement.style.cursor = "";
    document.body.classList.remove("nft-teleport-active");

    window.removeEventListener("pointermove", session.onPointerMoveBound);
    try {
        canvas.app?.stage?.removeListener("pointerdown", session.onPointerDownBound);
    } catch { /* stage gone */ }
    window.removeEventListener("keydown", session.onKeyDownBound, true);

    emit("cleanup", session);
    if (pendingMoveRAF) {
        cancelAnimationFrame(pendingMoveRAF);
        pendingMoveRAF = null;
    }
    isUpdatingGhost = false;
    lastMoveErrorLogged = false;

    // A waiting caller (BLFX, API) gets the destination, or null (cancelled, scene change, token deleted)
    try {
        session.resolve?.(isCancel ? null : (session.result ?? null));
    } catch (err) {
        console.warn(`Nik's Foundry Tweaks | Failed to hand the teleport destination back: ${err?.message || err}`);
    }
}
