/**
 * Feature: Hide Enemies in the Combat Tracker, and Reveal Combatants with Their Tokens
 * Description: Enemies that join a combat are hidden from players in the tracker until the combat starts, or until each
 * one's first turn. Separately, revealing a hidden token also reveals its combatant.
 *
 * Uses the combatant's own `hidden` state instead of changing what players may see: the GM sees which rows are hidden
 * and can reveal one early with the tracker's button, initiative rolls of hidden combatants are whispered by core, and
 * every other module respects it. The `autoHidden` flag marks combatants this feature hid. As soon as anything else
 * changes `hidden`, the flag is dropped and the GM's decision stays.
 *
 * @introduced v14.41.0
 */
import { MODULE_ID, debug, getSetting } from "../../context.js";
import { isMonksCombatActive, isEnemy } from "./combat-state.js";

const FLAG = "autoHidden";

/** Option on this feature's own updates, so `preUpdateCombatant` can tell them from the GM's. */
const OWN_UPDATE = "nftAutoHidden";

/**
 * Whether a combatant has had its first turn (or has it now).
 * @param {Combat} combat
 * @param {Combatant} combatant
 * @returns {boolean}
 */
function hadTurn(combat, combatant) {
    if (!combat.started) return false;
    const index = combat.turns.findIndex(c => c.id === combatant.id);
    if ((combat.turn !== null) && (index >= 0) && (index <= combat.turn)) return true;
    return combat.round > Math.max(combatant.roundJoined ?? 1, 1);
}

/**
 * Whether the setting hides an enemy at this point of the combat.
 * @param {Combat} combat
 * @param {Combatant} combatant
 * @returns {boolean}
 */
function shouldHide(combat, combatant) {
    switch (getSetting("hideEnemiesInTracker")) {
        case "start": return !combat.started;
        case "turn": return !hadTurn(combat, combatant);
        default: return false;
    }
}

/**
 * Reveal the combatants this feature hid whose time has come. The active GM only.
 * @param {Combat} combat
 */
async function revealDue(combat) {
    if (!game.users.activeGM?.isSelf || !game.combats.has(combat.id)) return;
    const updates = combat.combatants
        // A hidden token stays a secret until the GM reveals it
        .filter(c => c.hidden && c.getFlag(MODULE_ID, FLAG) && !c.token?.hidden && !shouldHide(combat, c))
        .map(c => ({ _id: c.id, hidden: false, flags: { [MODULE_ID]: { [FLAG]: false } } }));
    await update(combat, updates);
}

/**
 * @param {Combat} combat
 * @param {object[]} updates
 */
async function update(combat, updates) {
    if (!updates.length) return;
    try {
        await combat.updateEmbeddedDocuments("Combatant", updates, { turnEvents: false, [OWN_UPDATE]: true });
    } catch (err) {
        console.error(`${MODULE_ID} | Hide Enemies in the Combat Tracker: update failed`, err);
    }
}

/** Called when the setting changes, and in `ready`: reveals what no longer has to be hidden. */
export function updateHiddenEnemies() {
    if (isMonksCombatActive()) return;
    for (const combat of game.combats) revealDue(combat);
}

/**
 * Hide an enemy that joins.
 * @param {Combatant} combatant
 */
function onPreCreate(combatant) {
    const combat = combatant.parent;
    if (!combat || combatant.hidden || !isEnemy(combatant)) return;
    const mode = getSetting("hideEnemiesInTracker");
    if ((mode === "turn") || ((mode === "start") && !combat.started)) {
        combatant.updateSource({ hidden: true, flags: { [MODULE_ID]: { [FLAG]: true } } });
    }
}

/**
 * A token was revealed: reveal its combatants, unless the setting above still hides them.
 * @param {TokenDocument} token
 */
async function onTokenRevealed(token) {
    for (const combat of game.combats) {
        const updates = combat.combatants
            .filter(c => c.hidden && (c.tokenId === token.id) && (c.token === token))
            .map(c => {
                const keepHidden = isEnemy(c) && shouldHide(combat, c);
                return { _id: c.id, hidden: keepHidden, flags: { [MODULE_ID]: { [FLAG]: keepHidden } } };
            });
        await update(combat, updates);
    }
}

export function initHideEnemiesInTracker() {
    if (isMonksCombatActive()) return;

    Hooks.on("preCreateCombatant", onPreCreate);
    Hooks.on("preUpdateCombatant", (combatant, changes, options) => {
        if (options[OWN_UPDATE] || !("hidden" in changes) || !combatant.getFlag(MODULE_ID, FLAG)) return;
        foundry.utils.setProperty(changes, `flags.${MODULE_ID}.${FLAG}`, false);
    });
    Hooks.on("updateCombat", (combat, changes) => {
        if (("round" in changes) || ("turn" in changes)) revealDue(combat);
    });
    Hooks.on("updateToken", (token, changes) => {
        if ((changes.hidden !== false) || !game.users.activeGM?.isSelf) return;
        if (getSetting("enableRevealCombatantWithToken")) onTokenRevealed(token);
        else for (const combat of game.combats) revealDue(combat);
    });
    Hooks.once("ready", updateHiddenEnemies);
    debug("Hide Enemies in the Combat Tracker | Initialized");
}
