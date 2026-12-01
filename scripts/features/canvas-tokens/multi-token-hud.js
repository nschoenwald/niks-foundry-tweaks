/**
 * Feature: Multi-Token Status & Movement
 * Description: With several tokens selected, a status effect or movement action picked in the Token HUD applies to all
 * of them, like core already does for the combat toggle and the level.
 *
 * Based on Multi Token Status by Alan Davies (MIT license, https://github.com/cs96and/FoundryVTT-multistatus).
 * Rewritten for this module:
 *   - The HUD's own `effect` and `movementAction` action handlers are wrapped when the HUD is created
 *     (`CONFIG.Token.hudClass#_initializeApplicationOptions`; core creates the HUD in `Canvas#initialize`, after
 *     `setup`). Multi Token Status set a flag on any click in the status palette and acted on the next ActiveEffect
 *     created or deleted anywhere. A click that created or deleted nothing (an overlay change, an exhaustion level,
 *     empty space, a dialog that was cancelled) left the flag set, and an unrelated effect later (a spell, a
 *     concentration check) was copied to every selected token. Movement had the same problem.
 *   - The new state comes from the clicked icon before the click (on → off, off → on; right-click adds as an overlay),
 *     and every other selected token is set to that state instead of toggling its own, so tokens that started out
 *     different end up the same.
 *   - Only when the HUD's token is itself selected; tokens of the same actor are changed once.
 *   - Movement: one batched update for all selected tokens, skipping tokens that can't use the action.
 *
 * Extension `multiTokenStatus` (system add-ons, see api.js):
 *   - `skipStatus(statusId, event)` → true leaves the other tokens alone for this status (dnd5e: concentration).
 *   - `applyStatus({ actor, statusId, active, overlay, event })` → anything but null/undefined (a Promise is awaited)
 *     when the add-on applied the status to that actor itself (dnd5e: exhaustion levels follow the click, +1 / −1).
 *
 * @introduced v14.27.0
 */
import { getSetting, debug } from "../../context.js";
import { getExtensions, getUnavailableWith } from "../../settings-registry.js";
import { patchMethod } from "../../utils/patch-helper.js";

/** Marks handlers that are already wrapped. */
const WRAPPED = Symbol("nftMultiTokenHud");

/**
 * @returns {boolean} Whether the feature is on for this user.
 */
function isActive() {
    if (getUnavailableWith("multistatus")?.isActive()) return false;
    return Boolean(getSetting("enableMultiTokenHud"));
}

/**
 * The other selected tokens, when the HUD's token is selected.
 * @param {TokenHUD} hud
 * @returns {Token[]}
 */
function otherControlledTokens(hud) {
    const token = hud.object;
    if (!token?.controlled) return [];
    return canvas.tokens.controlled.filter(t => (t !== token) && (t.document.parent === token.document.parent));
}

/**
 * Call each add-on extension method until one returns a value.
 * @param {string} method
 * @param {...any} args
 * @returns {any}
 */
function callExtensions(method, ...args) {
    for (const ext of getExtensions("multiTokenStatus")) {
        if (typeof ext[method] !== "function") continue;
        try {
            const result = ext[method](...args);
            if ((result !== undefined) && (result !== null) && (result !== false)) return result;
        } catch (err) {
            debug(`Multi-Token Status: extension ${method} failed`, err);
        }
    }
    return null;
}

/**
 * Apply a status to the actors of the other selected tokens.
 * @param {TokenHUD} hud
 * @param {string} statusId
 * @param {{active: boolean, overlay: boolean, event: PointerEvent}} state
 */
async function applyToOthers(hud, statusId, { active, overlay, event }) {
    const done = new Set([hud.actor?.uuid]);
    const jobs = [];
    for (const token of otherControlledTokens(hud)) {
        const actor = token.actor;
        if (!actor || done.has(actor.uuid)) continue;
        done.add(actor.uuid);
        const handled = callExtensions("applyStatus", { actor, statusId, active, overlay, event });
        jobs.push(handled ?? actor.toggleStatusEffect(statusId, { active, overlay }));
    }
    const results = await Promise.allSettled(jobs);
    for (const result of results) {
        if (result.status === "rejected") console.error("Nik's Foundry Tweaks | Multi-Token Status:", result.reason);
    }
}

/**
 * Wrap the HUD's `effect` action.
 * @param {Function} original
 * @returns {Function}
 */
function wrapEffectHandler(original) {
    const handler = async function (event, target) {
        const statusId = target?.dataset?.statusId;
        if (!statusId || !this.actor || !isActive() || !otherControlledTokens(this).length
            || callExtensions("skipStatus", statusId, event)) {
            return original.call(this, event, target);
        }
        const wasActive = target.classList.contains("active");
        const state = { active: !wasActive, overlay: (event.button === 2) && !wasActive, event };
        await original.call(this, event, target);
        await applyToOthers(this, statusId, state);
    };
    handler[WRAPPED] = true;
    return handler;
}

/**
 * Whether a token can use a movement action.
 * @param {TokenDocument} tokenDocument
 * @param {string|null} action
 * @returns {boolean}
 */
function canSelectAction(tokenDocument, action) {
    if (action === null) return true;
    const canSelect = CONFIG.Token.movement.actions[action]?.canSelect;
    if (typeof canSelect === "function") return Boolean(canSelect(tokenDocument));
    return canSelect !== false;
}

/**
 * Wrap the HUD's `movementAction` action.
 * @param {Function} original
 * @returns {Function}
 */
function wrapMovementHandler(original) {
    const handler = async function (event, target) {
        const others = isActive() ? otherControlledTokens(this) : [];
        if (!others.length) return original.call(this, event, target);

        const action = target?.dataset?.movementAction || null;
        const updates = [this.object, ...others]
            .filter(t => (t === this.object) || canSelectAction(t.document, action))
            .filter(t => t.document._source.movementAction !== action)
            .map(t => ({ _id: t.id, movementAction: action }));
        if (updates.length) await this.document.parent.updateEmbeddedDocuments("Token", updates);
    };
    handler[WRAPPED] = true;
    return handler;
}

/**
 * Replace an action entry (a function or `{ handler, buttons }`) with a wrapped copy.
 * @param {object} actions
 * @param {string} name
 * @param {(original: Function) => Function} wrap
 */
function wrapAction(actions, name, wrap) {
    const entry = actions?.[name];
    if (!entry) return;
    if (typeof entry === "function") {
        if (!entry[WRAPPED]) actions[name] = wrap(entry);
    } else if (typeof entry.handler === "function" && !entry.handler[WRAPPED]) {
        actions[name] = { ...entry, handler: wrap(entry.handler) };
    }
}

/**
 * Wrap the action handlers of the Token HUD class the system configured (core's TokenHUD or a subclass such as
 * dnd5e's TokenHUD5e). Runs in `setup`, before the canvas creates the HUD. The setting is read on each click.
 */
export function initMultiTokenHud() {
    patchMethod(
        "CONFIG.Token.hudClass.prototype._initializeApplicationOptions",
        function (wrapped, ...args) {
            const options = wrapped(...args);
            wrapAction(options.actions, "effect", wrapEffectHandler);
            wrapAction(options.actions, "movementAction", wrapMovementHandler);
            return options;
        },
        "WRAPPER"
    );
}
