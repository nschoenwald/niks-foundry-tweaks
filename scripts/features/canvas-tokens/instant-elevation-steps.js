/**
 * Feature: Instant Elevation Steps
 * Description: A token whose elevation changes without moving across the map (Q / E, the Token HUD, an elevation-only
 * waypoint) jumps to the new elevation instead of gliding through every value in between (0 → 0.37 → … → 5 ft).
 *
 * @introduced v14.45.0
 *
 * Core animates elevation like any other movement field: `Token##getMovementAnimationDuration` turns the elevation
 * difference into a distance, so one grid step up takes as long as one square sideways, and the tooltip shows each
 * fractional frame. This wraps `Token#_getAnimationDuration` and returns 0 for an animation step that changes the
 * elevation and nothing else. `CanvasAnimation` then applies the end value on its first tick. Steps that also move,
 * resize or rotate the token keep core's duration.
 *
 * Pace while Q / E are held: core repeats keyboard movement every 100 ms and only waits for the token's animation in
 * between (`Token#_preventKeyboardMovement`), which no longer takes any time. A wrapper on `TokenLayer#moveMany` skips
 * elevation-only keyboard steps that come sooner than `STEPS_PER_SECOND` allows. The first step
 * of each key press always goes through: releasing the Ascend / Descend key resets the timer.
 */
import { isFeatureActive, log } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";

/**
 * Are two animation values equal? Plain values by identity, objects (e.g. `shape`) by content.
 * @param {*} a
 * @param {*} b
 * @returns {boolean}
 */
function sameValue(a, b) {
    if (a && b && (typeof a === "object") && (typeof b === "object")) return foundry.utils.objectsEqual(a, b);
    return a === b;
}

/**
 * Does this animation step change the elevation and nothing else?
 * @param {object} from  The animation data animated from.
 * @param {object} to    The (partial) animation data animated to.
 * @returns {boolean}
 */
function isElevationOnly(from, to) {
    if (!("elevation" in to) || (to.elevation === from.elevation)) return false;
    for (const [key, value] of Object.entries(to)) {
        if (key === "elevation") continue;
        if (!sameValue(value, from[key])) return false;
    }
    return true;
}

/** Time of the last elevation-only keyboard step, 0 after the key was released. */
let lastKeyboardStep = 0;

/** Pace of elevation steps while Q / E are held. */
const STEPS_PER_SECOND = 4;

/** Allowance for core's own 100 ms throttle, so 4 steps a second don't end up as 3. */
const THROTTLE_TOLERANCE_MS = 60;

/**
 * Is this key event one of the keys bound to core's Ascend or Descend action?
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
function isElevationKey(event) {
    for (const action of ["ascend", "descend"]) {
        const bindings = game.keybindings.get("core", action) ?? [];
        if (bindings.some(b => b.key === event.code)) return true;
    }
    return false;
}

export function initInstantElevationSteps() {
    patchMethod("CONFIG.Token.objectClass.prototype._getAnimationDuration", function instantElevationDuration(wrapped, from, to, options) {
        if (isElevationOnly(from, to)
            && isFeatureActive("enableInstantElevationSteps", "clientEnableInstantElevationSteps")) return 0;
        return wrapped(from, to, options);
    }, "MIXED");

    patchMethod("foundry.canvas.layers.TokenLayer.prototype.moveMany", function pacedElevationSteps(wrapped, options = {}) {
        const {dx = 0, dy = 0, dz = 0, rotate = false} = options;
        if (!dz || dx || dy || rotate
            || !isFeatureActive("enableInstantElevationSteps", "clientEnableInstantElevationSteps")) return wrapped(options);
        const now = Date.now();
        if (lastKeyboardStep && (now - lastKeyboardStep) < ((1000 / STEPS_PER_SECOND) - THROTTLE_TOLERANCE_MS)) {
            return Promise.resolve([]);
        }
        lastKeyboardStep = now;
        return wrapped(options);
    }, "MIXED");

    window.addEventListener("keyup", event => {
        if (lastKeyboardStep && isElevationKey(event)) lastKeyboardStep = 0;
    });
    window.addEventListener("blur", () => { lastKeyboardStep = 0; });

    log("Instant Elevation Steps: wrapped Token._getAnimationDuration and TokenLayer.moveMany");
}
