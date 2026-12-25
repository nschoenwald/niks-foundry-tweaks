/**
 * Feature: Removing the Last Combatant of a Round Patch
 * Description: Fixes an upstream Foundry V14 core bug where removing the active combatant at the end of a round gives
 * the turn back to the previous combatant instead of starting the next round.
 *
 * @introduced v14.51.1
 */
import { MODULE_ID, log } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";

/**
 * Fix: Removing the Active Combatant Goes Back a Turn at the End of a Round
 * ---------------------------------------------------------------------------
 * When the active combatant is deleted, `Combatant._preDeleteOperation` looks for the next one that is left in the
 * round. Without one (it was the last, or only defeated ones follow and "Skip Defeated" is on) it falls back to the
 * previous one, with `turnEvents: false`, and the round never advances. The next "Next Turn" then runs that
 * combatant's end-of-turn events a second time.
 *
 *  1. `_preDeleteOperation` (deleting client): when core fell back, the operation gets the first turn of the next
 *     round instead, plus the round itself in an option of ours, which reaches every client. The `combatRound` hook
 *     runs here, as in `Combat#nextRound`, while the combat is still in the old round.
 *  2. `_onDeleteDescendantDocuments` (every client): sets the new round before core sorts the turns, so core sees one
 *     regular round change and runs the round and turn events once. As for any other removed combatant, its own
 *     end-of-turn events don't run.
 *  3. The server only stores `combatTurn` with a deletion, so the deleting client then saves the round, together with
 *     the world time. Clients already have these values, so no events run again.
 *
 * Steps in only when core fell back to an earlier combatant, so it turns itself off if core stops doing that.
 * https://github.com/foundryvtt/foundryvtt/issues/15141, not fixed upstream as of Foundry 14.371. Add a
 * FIXED_IN_VERSION gate once it is.
 */
const OPTION = "nftNextRound";

/**
 * The round change that should follow a deletion, or null when core's own handling is right.
 * @param {DatabaseDeleteOperation} operation  The operation after core's `_preDeleteOperation`.
 * @returns {{round: number, turn: number, delta: number}|null}
 */
function _getRoundChange({ parent: combat, ids, turnEvents }) {
    if ((turnEvents !== false) || !combat?.started || !ids.includes(combat.combatant?.id)) return null;
    const skipDefeated = combat.settings.skipDefeated;
    const canAct = c => !ids.includes(c.id) && !(skipDefeated && c.isDefeated);
    if (combat.turns.slice(combat.turn + 1).some(canAct)) return null;

    // The turn order without the removed combatants, simulated the same way as in core
    const simulated = combat.clone();
    for (const id of ids) simulated.combatants.delete(id);
    const turn = simulated.setupTurns().findIndex(canAct);
    if (turn < 0) return null;

    const round = combat.round + 1;
    return { round, turn, delta: combat.getTimeDelta(combat.round, combat.turn, round, turn) };
}

/** Wrapper for the static `Combatant._preDeleteOperation`. */
async function onPreDeleteOperation(wrapped, documents, operation, user) {
    const allowed = await wrapped(documents, operation, user);
    if (allowed === false) return allowed;
    try {
        const change = _getRoundChange(operation);
        if (!change) return allowed;
        const updateData = { round: change.round, turn: change.turn };
        const updateOptions = { direction: 1, worldTime: { delta: change.delta } };
        Hooks.callAll("combatRound", operation.parent, updateData, updateOptions);
        operation.combatTurn = updateData.turn;
        operation.turnEvents = true;
        operation[OPTION] = { updateData, updateOptions };
    } catch (err) {
        console.error(`${MODULE_ID} | Last combatant removal:`, err);
    }
    return allowed;
}

/** Wrapper for `Combat#_onDeleteDescendantDocuments`. */
function onDeleteDescendantDocuments(wrapped, parent, collection, documents, ids, options, userId) {
    const { updateData, updateOptions } = ((collection === "combatants") && options[OPTION]) || {};
    if (updateData) this.updateSource({ round: updateData.round, turn: updateData.turn });
    const result = wrapped(parent, collection, documents, ids, options, userId);
    if (updateData && (userId === game.user.id)) {
        // The local data already has the new round, so a diff would find nothing to save
        this.update(updateData, { ...updateOptions, diff: false }).catch(err => {
            console.error(`${MODULE_ID} | Last combatant removal: saving the new round failed:`, err);
        });
    }
    return result;
}

export function initFixLastCombatantRemoval() {
    patchMethod("CONFIG.Combatant.documentClass._preDeleteOperation", onPreDeleteOperation, "WRAPPER");
    patchMethod("CONFIG.Combat.documentClass.prototype._onDeleteDescendantDocuments", onDeleteDescendantDocuments, "WRAPPER");
    log("Fix: Last Combatant Removal | Removing the last active combatant of a round starts the next round.");
}
