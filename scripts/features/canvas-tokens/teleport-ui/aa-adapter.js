/**
 * Enhanced Teleport Targeting UI: Automated Animations (A-A) teleport presets.
 * Part of the feature in `../autoanimations-teleport-ui.js`.
 *
 * A-A's teleportation sequence (`src/animation-functions/custom-sequences/teleportation.js`) adds an anonymous
 * `pointerdown` listener to `canvas.app.stage` and moves the token when it is clicked inside the range. There is no
 * hook or exported function in between, so while a session starts, `stage.addListener` / `stage.on` are replaced for
 * a moment to capture that listener: ESC / Cancel then remove it, and a BLFX session for the same cast drops it.
 * The range border is A-A's own Sequencer effect "teleportation"; its shape is set to follow the scene's grid.
 *
 * @introduced v14.24.0 (split out of autoanimations-teleport-ui.js)
 */
import { debug, isFeatureActive } from "../../../context.js";
import { getActiveSession, cleanupSession, onSessionEvent, setSessionRange, startTeleportSession } from "./session.js";

/** Sequencer effect name of A-A's range border. */
const AA_BORDER_EFFECT = "teleportation";

/** How long the stage interception, or the suppression of A-A's border, lasts at most. */
const INTERCEPT_MS = 5000;

let capturedAAListener = null;
let isInterceptingStage = false;
/** Safety timer that ends the current stage interception; cleared when it ends sooner. */
let interceptionTimer = null;
let originalAddListener = null;
let originalOn = null;
/** While set, A-A's next stage pointerdown listener is dropped instead of added (A-A disarmed for a BLFX session). */
let disarmAAListener = false;
/** Until this time (ms), Sequencer effects named "teleportation" (A-A's range border) are ended as they appear. */
let suppressAABorderUntil = 0;

/** Register the A-A hooks. Called once when A-A is active. */
export function initAAAdapter() {
    Hooks.on("aa.preDataSanitize", onAAPreDataSanitize);
    Hooks.on("aa.preAnimationStart", onAAPreAnimationStart);

    // Sequencer ended A-A's border from elsewhere: the pick is over
    Hooks.on("endedSequencerEffect", effect => {
        if ((effect?.data?.name === AA_BORDER_EFFECT) && (getActiveSession()?.mode === "aa")) cleanupSession(false);
    });

    // A-A disarmed for a BLFX session: its range border may only appear after we disarmed it
    Hooks.on("createSequencerEffect", effect => {
        if ((effect?.data?.name !== AA_BORDER_EFFECT) || (Date.now() > suppressAABorderUntil)) return;
        endAABorder();
    });

    onSessionEvent("start", session => {
        if (session.mode === "aa") setupStageInterception(session.onPointerDownBound);
    });
    onSessionEvent("cancel", session => {
        removeCapturedListener();
        if (session.mode === "aa") endAABorder();
    });
    onSessionEvent("cleanup", () => restoreStageInterception());
}

/**
 * Hook `aa.preDataSanitize`: a teleport preset starts its workflow.
 * @param {object} handler
 * @param {object} data
 */
function onAAPreDataSanitize(handler, data) {
    if (!isFeatureActive("enableAutoanimationsTeleportUI", "clientEnableAutoanimationsTeleportUI")) return;
    if (!handler || !data) return;
    if ((data.menu !== "preset") || (data.presetType !== "teleportation")) return;

    const sourceToken = handler.sourceToken;
    if (!sourceToken || (sourceToken.scene?.id !== canvas.scene?.id)) return;
    // Only for the controlling player or GM
    if (!sourceToken.isOwner && !game.user.isGM) return;

    const range = data.data?.options?.range ?? data.options?.range ?? 30;
    const checkCollision = data.data?.options?.checkCollision ?? data.options?.checkCollision ?? false;
    const measureType = data.data?.options?.measureType ?? data.options?.measureType ?? "circle";
    const itemName = handler.itemName || handler.item?.name || "Teleport";
    debug(`Detected Autoanimations Teleportation preset for "${itemName}" (range: ${range}, collision: ${checkCollision}, measure: ${measureType})`);

    // BLFX already asks for a destination for this token on this cast: keep BLFX's session, disarm A-A
    const session = getActiveSession();
    if ((session?.mode === "blfx") && (session.sourceToken === sourceToken)) {
        warnDoubleTeleport(sourceToken);
        if (session.range == null) setSessionRange(range);
        disarmAA();
        return;
    }

    startTeleportSession({ mode: "aa", sourceToken, item: handler.item, itemName, range, checkCollision, measureType });
}

/**
 * Hook `aa.preAnimationStart`: take over the sanitized options, and make the border follow the scene's grid.
 * @param {object} sanitizedData
 */
function onAAPreAnimationStart(sanitizedData) {
    const session = getActiveSession();
    if (session?.mode !== "aa") return;
    const opts = sanitizedData?.primary?.options;
    if (!opts) return;
    opts.measureType = getGridMeasureType();
    if (opts.range !== undefined) session.range = opts.range;
    if (opts.checkCollision !== undefined) session.checkCollision = opts.checkCollision;
    session.measureType = opts.measureType;
}

/**
 * The A-A border shape that matches the scene's grid rules: a square ("equidistant") only on square grids where every
 * diagonal counts as one square (5/5/5), a circle ("alternating") for every other diagonal rule, hex grids and gridless
 * scenes. A-A's in-range check already measures with the grid, so only the shape changes.
 * @returns {"equidistant"|"alternating"}
 */
function getGridMeasureType() {
    const grid = canvas.grid;
    return (grid?.isSquare && (grid.diagonals === CONST.GRID_DIAGONALS.EQUIDISTANT)) ? "equidistant" : "alternating";
}

/**
 * Replace `stage.addListener` / `stage.on` until A-A adds its pointerdown listener (or INTERCEPT_MS pass).
 * @param {Function} ownPointerDownHandler  The session's own listener, let through untouched
 */
function setupStageInterception(ownPointerDownHandler) {
    if (isInterceptingStage || !canvas.app?.stage) return;
    isInterceptingStage = true;
    capturedAAListener = null;
    originalAddListener = canvas.app.stage.addListener;
    originalOn = canvas.app.stage.on;

    const intercept = function(event, fn, context) {
        if ((event === "pointerdown") && (fn !== ownPointerDownHandler) && !capturedAAListener) {
            const drop = disarmAAListener;
            restoreStageInterception();
            if (drop) {
                debug("Dropped Automated Animations' teleport listener (BLFX session takes over).");
                return this;
            }
            capturedAAListener = fn;
            debug("Captured Autoanimations pointerdown listener on stage");
        }
        return originalAddListener.call(this, event, fn, context);
    };
    canvas.app.stage.addListener = intercept;
    canvas.app.stage.on = intercept;

    // Cleared when the interception ends sooner, so it can't end the interception of a later teleport
    interceptionTimer = setTimeout(restoreStageInterception, INTERCEPT_MS);
}

/** Put the stage's own listener functions back. */
function restoreStageInterception() {
    clearTimeout(interceptionTimer);
    interceptionTimer = null;
    if (!isInterceptingStage) return;
    disarmAAListener = false;
    isInterceptingStage = false;
    if (originalAddListener && canvas.app?.stage) canvas.app.stage.addListener = originalAddListener;
    if (originalOn && canvas.app?.stage) canvas.app.stage.on = originalOn;
}

/** Remove A-A's captured click listener, so its click does nothing. */
function removeCapturedListener() {
    if (!capturedAAListener || !canvas.app?.stage) return;
    try {
        canvas.app.stage.removeListener("pointerdown", capturedAAListener);
        debug("Removed Autoanimations listener from canvas stage");
    } catch (err) {
        console.warn(`Nik's Foundry Tweaks | Failed to remove A-A stage listener: ${err?.message || err}`);
    }
    capturedAAListener = null;
}

/** End A-A's range border effect. */
function endAABorder() {
    if ((typeof Sequencer === "undefined") || !Sequencer.EffectManager) return;
    try {
        Sequencer.EffectManager.endEffects({ name: AA_BORDER_EFFECT });
    } catch (err) {
        console.warn(`Nik's Foundry Tweaks | Failed to end Sequencer teleportation effects: ${err?.message || err}`);
    }
}

/**
 * Disarm A-A's teleport picker while a BLFX session runs for the same cast: remove its click listener (or drop it
 * when A-A adds it later) and end its range border (also when it only appears later).
 */
export function disarmAA() {
    if (capturedAAListener && canvas.app?.stage) {
        removeCapturedListener();
        debug("Removed Automated Animations' teleport listener (BLFX session takes over).");
    } else {
        const session = getActiveSession();
        if (session) {
            disarmAAListener = true;
            setupStageInterception(session.onPointerDownBound);
        }
    }
    suppressAABorderUntil = Date.now() + INTERCEPT_MS;
    endAABorder();
}

/**
 * Log that both modules teleport the same token on one cast.
 * @param {Token} sourceToken
 */
export function warnDoubleTeleport(sourceToken) {
    console.warn(`Nik's Foundry Tweaks | Teleport UI: Automated Animations and BLFX both teleport "${sourceToken.name}" on this cast; using BLFX's teleport. Turn one of them off for this item to avoid this.`);
}
