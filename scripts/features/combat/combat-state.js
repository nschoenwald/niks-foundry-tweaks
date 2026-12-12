/**
 * Small checks shared by the combat features.
 *
 * @introduced v14.41.0
 */
import { getUnavailableWith } from "../../settings-registry.js";

/** @returns {boolean} Whether Monk's Combat Details is active, which does the same jobs. */
export function isMonksCombatActive() {
    return Boolean(getUnavailableWith("monksCombatDetails")?.isActive());
}

/**
 * Whether a combat belongs to the current scene (or to no scene), i.e. can be shown in the combat tracker.
 * @param {Combat} combat
 * @returns {boolean}
 */
export function isTrackedCombat(combat) {
    return game.combats.combats.includes(combat);
}

/**
 * For `updateCombat`: whether this update started the combat. Runs on every client, unlike the `combatStart` hook.
 * @param {Combat} combat
 * @param {object} changes
 * @returns {boolean}
 */
export function hasJustStarted(combat, changes) {
    return (changes.round > 0) && (combat.previous?.round === 0);
}

/**
 * Whether a combatant is an enemy of the player characters: an NPC token with Hostile or Secret disposition.
 * Combatants without a token (placeholders of other modules) never count.
 * @param {Combatant} combatant
 * @returns {boolean}
 */
export function isEnemy(combatant) {
    const token = combatant.token;
    if (!token || combatant.hasPlayerOwner) return false;
    const { HOSTILE, SECRET } = CONST.TOKEN_DISPOSITIONS;
    return [HOSTILE, SECRET].includes(token.disposition);
}

/**
 * Whether this user plays the combatant: players their own, GMs the ones no player owns.
 * @param {Combatant|null|undefined} combatant
 * @returns {boolean}
 */
export function isPlayedByMe(combatant) {
    if (!combatant) return false;
    return game.user.isGM ? !combatant.hasPlayerOwner : combatant.isOwner;
}
