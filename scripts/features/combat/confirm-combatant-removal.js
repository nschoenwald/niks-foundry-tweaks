/**
 * Feature: Protect Running Combats
 * Description: The combat button of the Token HUD asks before it takes tokens out of a combat that has started. One
 * wrong click there removes a creature together with its initiative.
 *
 * Wraps `TokenDocument.deleteCombatants`, which only the Token HUD (and `TokenDocument#toggleCombatant`) uses. Removing
 * a combatant in the combat tracker, ending the combat and deleting a token are not affected.
 *
 * @introduced v14.41.0
 */
import { debug, getSetting } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";
import { isMonksCombatActive } from "./combat-state.js";

/** Wrapper for the static `TokenDocument.deleteCombatants`. */
async function onDeleteCombatants(wrapped, tokens, options = {}, ...args) {
    const combat = options.combat ?? game.combats.viewed;
    if (!combat?.started || !getSetting("enableConfirmCombatantRemoval")) return wrapped(tokens, options, ...args);

    const ids = new Set(Array.from(tokens, t => t.id));
    const names = combat.combatants.filter(c => ids.has(c.tokenId)).map(c => foundry.utils.escapeHTML(c.name));
    if (!names.length) return wrapped(tokens, options, ...args);

    const list = new Intl.ListFormat(game.i18n.lang, { type: "conjunction" }).format(names);
    const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: "NFT.ConfirmCombatantRemoval.Title", icon: "fa-solid fa-swords" },
        position: { width: 420 },
        content: `<p>${game.i18n.format("NFT.ConfirmCombatantRemoval.Text", { names: list })}</p>`,
        yes: { label: "NFT.ConfirmCombatantRemoval.Remove", icon: "fa-solid fa-user-minus" },
        no: { label: "COMMON.Cancel", default: true }
    });
    if (!confirmed || !game.combats.has(combat.id)) return [];
    return wrapped(tokens, { ...options, combat }, ...args);
}

export function initConfirmCombatantRemoval() {
    if (isMonksCombatActive()) return;
    patchMethod("CONFIG.Token.documentClass.deleteCombatants", onDeleteCombatants, "MIXED");
    debug("Protect Running Combats | Initialized");
}
