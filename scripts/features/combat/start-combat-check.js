/**
 * Feature: Initiative Check on Combat Start
 * Description: Starting a combat while creatures still have no initiative asks first, lists them, and offers to roll
 * for them.
 *
 * Wraps `Combat#startCombat`, so it also covers modules and macros that start a combat.
 *
 * @introduced v14.41.0
 */
import { debug, getSetting } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";
import { isMonksCombatActive } from "./combat-state.js";

/** Names listed before the rest is only counted. */
const MAX_NAMES = 12;

/**
 * Combatants without initiative. Defeated ones don't need any.
 * @param {Combat} combat
 * @returns {Combatant[]}
 */
function getUnrolled(combat) {
    return combat.combatants.filter(c => (c.initiative === null) && !c.isDefeated);
}

/**
 * @param {Combatant[]} unrolled
 * @returns {string} HTML
 */
function describe(unrolled) {
    const sorted = [...unrolled].sort((a, b) => Number(a.isNPC) - Number(b.isNPC));
    const items = sorted.slice(0, MAX_NAMES).map(c => {
        const players = c.players.map(u => u.name).join(", ");
        const name = foundry.utils.escapeHTML(c.name);
        return `<li>${name}${players ? ` <span class="hint">(${foundry.utils.escapeHTML(players)})</span>` : ""}</li>`;
    });
    if (sorted.length > MAX_NAMES) {
        items.push(`<li>${game.i18n.format("NFT.StartCombatCheck.More", { count: sorted.length - MAX_NAMES })}</li>`);
    }
    return `<p>${game.i18n.localize("NFT.StartCombatCheck.Text")}</p><ul>${items.join("")}</ul>`;
}

/** Wrapper for `Combat#startCombat`. */
async function onStartCombat(wrapped, ...args) {
    if (this.started || !game.user.isGM || !getSetting("enableStartCombatCheck")) return wrapped(...args);
    const unrolled = getUnrolled(this);
    if (!unrolled.length) return wrapped(...args);

    const choice = await foundry.applications.api.DialogV2.wait({
        window: { title: "NFT.StartCombatCheck.Title", icon: "fa-solid fa-dice-d20" },
        position: { width: 440 },
        content: describe(unrolled),
        buttons: [
            { action: "roll", label: "NFT.StartCombatCheck.Roll", icon: "fa-solid fa-dice-d20", default: true },
            { action: "start", label: "NFT.StartCombatCheck.Start", icon: "fa-solid fa-swords" },
            { action: "cancel", label: "COMMON.Cancel", icon: "fa-solid fa-xmark" }
        ]
    });
    if (!game.combats.has(this.id) || this.started) return this; // deleted or started by someone else meanwhile
    // Same as the tracker's Roll All button: only combatants that still have no initiative
    if (choice === "roll") await this.rollAll();
    else if (choice !== "start") return this;
    return wrapped(...args);
}

export function initStartCombatCheck() {
    if (isMonksCombatActive()) return;
    patchMethod("CONFIG.Combat.documentClass.prototype.startCombat", onStartCombat, "MIXED");
    debug("Initiative Check on Combat Start | Initialized");
}
