/**
 * Feature: Unrolled Combatants First, and Hide Defeated Combatants
 * Description: Before a combat starts, your creatures that still need initiative are at the top of your tracker.
 * Defeated creatures can be left out of the tracker.
 *
 * Both only change what the tracker shows, in the render context of `CombatTracker#_prepareTrackerContext`. The combat's
 * own turn order stays the same on every client: sorting it differently per user would make them disagree on whose turn
 * it is, because only the index of the current turn is shared.
 *
 * @introduced v14.41.0
 */
import { debug, getSetting } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";
import { isMonksCombatActive, isPlayedByMe } from "./combat-state.js";

/** @type {WeakMap<object, number>} Tracker -> number of defeated combatants left out at the last render */
const _leftOut = new WeakMap();

/** @type {WeakSet<object>} Trackers in which the user chose to see the defeated ones */
const _showAll = new WeakSet();

/**
 * Whether the setting hides defeated combatants in this tracker.
 * @param {CombatTracker} app
 * @returns {boolean}
 */
function hidesDefeated(app) {
    switch (getSetting("hideDefeatedCombatants")) {
        case "players": return !game.user.isGM;
        case "popout": return !game.user.isGM || app.isPopout;
        case "everyone": return true;
        default: return false;
    }
}

/** Wrapper for `CombatTracker#_prepareTrackerContext`. */
async function onPrepareTrackerContext(wrapped, context, ...args) {
    const result = await wrapped(context, ...args);
    const combat = this.viewed;
    _leftOut.delete(this);
    if (!combat || !Array.isArray(context.turns)) return result;

    if (!combat.started && getSetting("enableUnrolledFirst")) {
        const first = turn => {
            const combatant = combat.combatants.get(turn.id);
            return (combatant?.initiative === null) && !combatant.isDefeated && isPlayedByMe(combatant);
        };
        // Array#sort is stable: everything else keeps its order
        context.turns.sort((a, b) => Number(first(b)) - Number(first(a)));
    }

    if (hidesDefeated(this)) {
        const isLeftOut = turn => {
            const combatant = combat.combatants.get(turn.id);
            if (!combatant || turn.active || !(turn.isDefeated || combatant.isDefeated)) return false;
            return !combatant.hasPlayerOwner; // characters may be brought back
        };
        const count = context.turns.filter(isLeftOut).length;
        if (count) {
            _leftOut.set(this, count);
            if (!_showAll.has(this)) context.turns = context.turns.filter(turn => !isLeftOut(turn));
        }
    }
    return result;
}

/**
 * "2 defeated" below the list, which shows them again when clicked.
 * @param {CombatTracker} app
 * @param {HTMLElement} element
 */
function addToggle(app, element) {
    element.querySelector(".nft-defeated-toggle")?.remove();
    const count = _leftOut.get(app);
    if (!count) return;
    const shown = _showAll.has(app);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "nft-defeated-toggle plain";
    button.ariaPressed = String(shown);
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-skull";
    icon.inert = true;
    const label = shown ? "NFT.HideDefeated.Hide" : "NFT.HideDefeated.Show";
    button.append(icon, ` ${game.i18n.format(label, { count })}`);
    button.addEventListener("click", event => {
        event.stopPropagation();
        if (shown) _showAll.delete(app);
        else _showAll.add(app);
        app.render({ parts: ["tracker"] });
    });
    element.querySelector(".combat-tracker")?.after(button);
}

/** Called when one of the settings changes. */
export function refreshTrackers() {
    ui.combat?.render();
}

export function initTrackerOrder() {
    if (isMonksCombatActive()) return;
    patchMethod("CONFIG.ui.combat.prototype._prepareTrackerContext", onPrepareTrackerContext, "WRAPPER");
    Hooks.on("renderCombatTracker", addToggle);
    debug("Unrolled Combatants First / Hide Defeated Combatants | Initialized");
}
