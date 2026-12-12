/**
 * Feature: Select & Show the Current Combatant
 * Description: When a turn starts, its token is selected for whoever plays it, and (optionally) the view moves to it.
 *
 * Both only act on the scene the user is viewing and on tokens the user can see, so the view never gives away where a
 * hidden creature is. Nothing is selected while another layer than the token layer is active (e.g. drawing walls).
 *
 * @introduced v14.41.0
 */
import { debug, getSetting } from "../../context.js";
import { isMonksCombatActive, isPlayedByMe } from "./combat-state.js";

/** Part of the view around its center in which a token needs no panning. */
const CENTRAL_AREA = 0.5;

/**
 * Whether a token is already in the middle of the view.
 * @param {Token} token
 * @returns {boolean}
 */
function isCentral(token) {
    const { x, y, scale } = canvas.scene._viewPosition;
    const { width, height } = canvas.app.screen;
    return (Math.abs(token.center.x - x) <= (width / scale / 2) * CENTRAL_AREA)
        && (Math.abs(token.center.y - y) <= (height / scale / 2) * CENTRAL_AREA);
}

/**
 * @param {Combat} combat
 * @param {{combatantId: string|null}} prior
 * @param {{combatantId: string|null}} current
 */
function onTurnChange(combat, prior, current) {
    if (!combat.active || !canvas.ready || (prior?.combatantId === current?.combatantId)) return;
    const combatant = combat.combatants.get(current?.combatantId);
    const token = combatant?.token?.object;
    if (!token?.visible) return;

    if (getSetting("enableSelectTokenOnTurn") && canvas.tokens.active) {
        const mine = isPlayedByMe(combatant) || (game.user.isGM && getSetting("selectTokenOnTurnPCs"));
        if (mine && !token.controlled) token.control({ releaseOthers: true });
    }
    if (getSetting("enablePanToTokenOnTurn") && !isCentral(token)) {
        canvas.animatePan({ x: token.center.x, y: token.center.y, duration: 500 });
    }
}

export function initTurnFocus() {
    if (isMonksCombatActive()) return;
    Hooks.on("combatTurnChange", onTurnChange);
    debug("Select & Show the Current Combatant | Initialized");
}
