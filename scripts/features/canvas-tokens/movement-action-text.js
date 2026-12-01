/**
 * Feature: Movement Action Text
 * Description: When a token's movement action changes (Walk, Fly, Swim, Burrow…), its name floats up from the token,
 * colored and moving in the action's direction.
 *
 * Based on Multi Token Status by Alan Davies (MIT license, https://github.com/cs96and/FoundryVTT-multistatus).
 * Rewritten for this module: only for tokens this user can see on the viewed scene (Multi Token Status showed it
 * over hidden tokens and threw for tokens on other scenes), and the text follows core's "Scrolling Status Text"
 * setting (checked by `createScrollingText` itself).
 *
 * @introduced v14.27.0
 */
import { isFeatureActive } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

/** Text style of core's movement actions; others use the default (white, to the right). */
const ACTION_STYLES = Object.freeze({
    blink: { direction: "CENTER" },
    burrow: { direction: "BOTTOM", fill: "#994c00" },
    climb: { direction: "TOP" },
    jump: { direction: "TOP" },
    crawl: { direction: "BOTTOM" },
    fly: { direction: "TOP", fill: "#00ddff" },
    swim: { fill: "#0055ff" }
});

/**
 * `updateToken`, on every client.
 * @param {TokenDocument} tokenDocument
 * @param {object} changes
 */
function onUpdateToken(tokenDocument, changes) {
    if (!("movementAction" in changes)) return;
    if (getUnavailableWith("multistatus")?.isActive()) return;
    if (!isFeatureActive("enableMovementActionText", "clientEnableMovementActionText")) return;
    if (!canvas.ready || (tokenDocument.parent !== canvas.scene)) return;
    const token = tokenDocument.object;
    if (!token?.visible) return;

    const action = tokenDocument.movementAction ?? CONFIG.Token.movement.defaultAction;
    const label = game.i18n.localize(CONFIG.Token.movement.actions[action]?.label ?? action);
    const style = ACTION_STYLES[action] ?? {};
    canvas.interface.createScrollingText(token.center, label, {
        direction: CONST.TEXT_ANCHOR_POINTS[style.direction ?? "RIGHT"],
        fill: style.fill ?? "#ffffff",
        stroke: "#000000",
        strokeThickness: 4
    });
}

/**
 * Register the hook. It checks the settings on each change, so they apply without a reload.
 */
export function initMovementActionText() {
    Hooks.on("updateToken", onUpdateToken);
}
