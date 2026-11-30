/**
 * Feature: Hide Messages from Hidden Tokens
 * Description: Chat messages the GM creates for a hidden token (rolls, item and ability cards, plain chat) are
 * whispered to the GMs. In-character messages are turned into out-of-character messages of the GM instead, assuming the
 * GM forgot to deselect the token.
 *
 * Based on "Blind hidden tokens" of Cautious Gamemaster's Pack by Shoyu Vanilla and Alan Davies (MIT license,
 * https://github.com/cs96and/FoundryVTT-CGMP). Rewritten for this module: the token is looked up on the speaker's
 * scene (not the viewed canvas, so it works with the canvas disabled), and whisper recipients the GM already chose
 * are kept.
 *
 * @introduced v14.26.0
 */
import { getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

/**
 * The token document a message speaks for, if any.
 * @param {object} speaker
 * @returns {TokenDocument|null}
 */
function getSpeakerToken(speaker) {
    if (!speaker?.token) return null;
    const scene = game.scenes.get(speaker.scene) ?? canvas?.scene;
    return scene?.tokens.get(speaker.token) ?? null;
}

/**
 * `preCreateChatMessage`, on the creating client only.
 * @param {ChatMessage} message
 * @param {object} data
 * @param {object} options
 */
function onPreCreateChatMessage(message, data, options) {
    if (!game.user.isGM) return;
    if (!getSetting("enableHiddenTokenMessages")) return;
    if (getUnavailableWith("cgmp")?.isActive()) return;

    const token = getSpeakerToken(message.speaker);
    if (!token?.hidden) return;

    if (message.style === CONST.CHAT_MESSAGE_STYLES.IC) {
        message.updateSource({
            style: CONST.CHAT_MESSAGE_STYLES.OOC,
            speaker: { scene: message.speaker.scene, actor: null, token: null, alias: game.user.name }
        });
        options.chatBubble = false;
        return;
    }

    // Keep recipients the GM already chose (e.g. a whisper to one player).
    if (message.whisper.length) return;
    message.updateSource({ whisper: game.users.filter(u => u.isGM).map(u => u.id) });
}

/**
 * Register the hook. It checks the setting on each message, so changes apply without a reload.
 */
export function initHiddenTokenMessages() {
    Hooks.on("preCreateChatMessage", onPreCreateChatMessage);
}
