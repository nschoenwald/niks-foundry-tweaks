/**
 * Feature: Clear Targets After Your Turn
 * Description: Your targets are cleared when the turn of a creature you play ends, so the next creature doesn't start
 * with them. For GMs every turn counts, since they also target for player characters. Optionally, the creature gets its
 * own targets back at the start of its next turn.
 *
 * Targets belong to the user, not to the creature: with several creatures (every GM), the targets at the end of each
 * creature's turn are remembered for that creature, in memory only.
 *
 * @introduced v14.41.0
 * @updated v14.42.1 (GMs: also after the turns of player characters and removed combatants)
 */
import { debug, getSetting } from "../../context.js";
import { isMonksCombatActive, isPlayedByMe } from "./combat-state.js";

/** @type {Map<string, {sceneId: string, tokenIds: string[]}>} Combatant id -> its targets at the end of its turn */
const _remembered = new Map();

/**
 * Whether this user's targets belong to the combatant's turn: a GM's always do, a player's only on their own turns, so
 * that players can pick targets ahead of their turn.
 * @param {Combatant|undefined} combatant
 * @returns {boolean}
 */
function isMyTurn(combatant) {
    return game.user.isGM || isPlayedByMe(combatant);
}

/**
 * @param {Combat} combat
 * @param {{combatantId: string|null}} prior
 * @param {{combatantId: string|null}} current
 */
function onTurnChange(combat, prior, current) {
    if (!combat.active || !canvas.ready || (prior?.combatantId === current?.combatantId)) return;
    if (!getSetting("enableClearTargetsOnTurnEnd")) return;

    // The combatant can be gone already, e.g. removed during its turn
    const ended = combat.combatants.get(prior?.combatantId);
    if (prior?.combatantId && isMyTurn(ended)) {
        const tokenIds = Array.from(game.user.targets, t => t.id);
        if (ended) _remembered.set(ended.id, { sceneId: canvas.scene.id, tokenIds });
        if (tokenIds.length) canvas.tokens.setTargets([]);
    }

    const started = combat.combatants.get(current?.combatantId);
    if (!getSetting("restoreTargetsOnTurnStart") || !started || !isMyTurn(started) || game.user.targets.size) return;
    const remembered = _remembered.get(started.id);
    if (!remembered || (remembered.sceneId !== canvas.scene.id)) return;
    const tokenIds = remembered.tokenIds.filter(id => isStillTargetable(combat, id));
    if (tokenIds.length) canvas.tokens.setTargets(tokenIds);
}

/**
 * A remembered target is only restored while the user sees it and it isn't defeated.
 * @param {Combat} combat
 * @param {string} tokenId
 * @returns {boolean}
 */
function isStillTargetable(combat, tokenId) {
    const token = canvas.tokens.get(tokenId);
    if (!token?.visible) return false;
    if (token.actor?.statuses.has(CONFIG.specialStatusEffects.DEFEATED)) return false;
    return !combat.getCombatantsByToken(tokenId).some(c => c.isDefeated);
}

export function initTurnTargets() {
    if (isMonksCombatActive()) return;
    Hooks.on("combatTurnChange", onTurnChange);
    Hooks.on("deleteCombat", combat => {
        for (const combatant of combat.combatants) _remembered.delete(combatant.id);
    });
    debug("Clear Targets After Your Turn | Initialized");
}
