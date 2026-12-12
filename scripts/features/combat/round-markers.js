/**
 * Feature: Round Markers in Chat
 * Description: A slim divider in the chat log when a combat begins, when each round starts and when the combat ends.
 *
 * The active GM creates one message per event; its flag holds what happened, and every client writes the text in its own
 * language. Going back a round and forward again doesn't repeat a marker.
 *
 * @introduced v14.41.0
 */
import { MODULE_ID, debug, getSetting } from "../../context.js";
import { isMonksCombatActive, hasJustStarted } from "./combat-state.js";

const FLAG = "roundMarker";

/**
 * @param {{type: "start"|"round"|"end", round: number}} marker
 * @returns {string}
 */
function labelOf({ type, round }) {
    if (type === "start") return game.i18n.localize("NFT.RoundMarker.Start");
    if (type === "end") return game.i18n.format((round === 1) ? "NFT.RoundMarker.EndOne" : "NFT.RoundMarker.End", { round });
    return game.i18n.format("NFT.RoundMarker.Round", { round });
}

/**
 * @param {Combat} combat
 * @param {"start"|"round"|"end"} type
 */
async function post(combat, type) {
    const marker = { type, round: combat.round, combat: combat.id };
    const exists = game.messages.some(m => {
        const other = m.getFlag(MODULE_ID, FLAG);
        return other && (other.combat === marker.combat) && (other.type === type) && (other.round === marker.round);
    });
    if (exists) return;
    try {
        await getDocumentClass("ChatMessage").create({
            content: labelOf(marker),
            speaker: { alias: game.i18n.localize("COMBAT.SidebarTitle") },
            flags: { [MODULE_ID]: { [FLAG]: marker } }
        }, { messageMode: "public" });
    } catch (err) {
        console.error(`${MODULE_ID} | Round Markers in Chat: could not create the message`, err);
    }
}

/** @returns {boolean} */
function isResponsible() {
    return Boolean(game.users.activeGM?.isSelf) && getSetting("enableRoundMarkers");
}

export function initRoundMarkers() {
    // Markers that exist stay readable, whatever the settings are now
    Hooks.on("renderChatMessageHTML", (message, html) => {
        const marker = message.getFlag(MODULE_ID, FLAG);
        if (!marker) return;
        html.classList.add("nft-round-marker", `nft-round-marker-${marker.type}`);
        const content = html.querySelector(".message-content");
        if (content) content.textContent = labelOf(marker);
    });

    if (isMonksCombatActive()) return;
    Hooks.on("updateCombat", (combat, changes) => {
        if (!("round" in changes) || !isResponsible()) return;
        if (hasJustStarted(combat, changes)) post(combat, "start");
        else if (changes.round > (combat.previous?.round ?? Infinity)) post(combat, "round");
    });
    Hooks.on("deleteCombat", combat => {
        if (combat.started && isResponsible()) post(combat, "end");
    });
    debug("Round Markers in Chat | Initialized");
}
