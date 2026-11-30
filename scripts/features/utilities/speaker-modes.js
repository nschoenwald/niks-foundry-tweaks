/**
 * Feature: Chat Speaker Modes
 * Description: Controls who a typed chat message speaks as, separately for the GM and for players: Default, Disable GM
 * speaking as PC (GM only), Force in-character, Always out-of-character, Use assigned character when in-character.
 *
 * Based on the speaker modes of Cautious Gamemaster's Pack by Shoyu Vanilla and Alan Davies (MIT license,
 * https://github.com/cs96and/FoundryVTT-CGMP). Rewritten for this module: only messages typed into the chat input
 * are touched, never cards or rolls created by the system or other modules.
 *
 * @introduced v14.26.0
 */
import { MODULE_ID, getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

/** Setting values of `gmSpeakerMode` and `playerSpeakerMode`. */
export const SPEAKER_MODES = Object.freeze({
    DEFAULT: "default",
    DISABLE_GM_AS_PC: "disableGmAsPc",
    FORCE_IN_CHARACTER: "forceInCharacter",
    ALWAYS_OOC: "alwaysOoc",
    ASSIGNED_WHEN_IN_CHARACTER: "assignedWhenInCharacter"
});

/**
 * Core chat commands whose speaker this feature may change. Rolls keep their speaker (roll data comes from it),
 * macros create no message, and commands added by other modules are left alone.
 */
const SPEAKER_COMMANDS = new Set(["none", "ic", "ooc", "emote", "whisper", "gm", "reply", "players"]);

/** Transient flag on typed messages that Force in-character must turn in-character in `preCreateChatMessage`. */
const FORCE_IC_FLAG = "forceInCharacter";

/**
 * The speaker mode for the current user.
 * @returns {string}
 */
function currentMode() {
    if (getUnavailableWith("cgmp")?.isActive()) return SPEAKER_MODES.DEFAULT;
    try {
        const mode = getSetting(game.user.isGM ? "gmSpeakerMode" : "playerSpeakerMode");
        // "Disable GM speaking as PC" only applies to GMs.
        if (!game.user.isGM && (mode === SPEAKER_MODES.DISABLE_GM_AS_PC)) return SPEAKER_MODES.DEFAULT;
        return mode;
    } catch {
        return SPEAKER_MODES.DEFAULT;
    }
}

/**
 * Speaker data for the user themself, with no actor or token.
 * @returns {object}
 */
function userSpeaker() {
    return { scene: game.user.viewedScene ?? null, actor: null, token: null, alias: game.user.name };
}

/**
 * `chatMessage`: runs in `ChatLog#processMessage` before core parses the command, with the `chatData` object that
 * core later passes to `ChatMessage.create`. Changing `chatData.speaker` here makes core's own handling (emote text,
 * in-character mode, whispers) use the new speaker.
 * @param {ChatLog} chatLog
 * @param {string} message
 * @param {object} chatData
 */
function onChatMessage(chatLog, message, chatData) {
    const mode = currentMode();
    if (mode === SPEAKER_MODES.DEFAULT) return;

    let command;
    try {
        [command] = chatLog.constructor.parse(message);
    } catch {
        return;
    }
    if (!SPEAKER_COMMANDS.has(command)) return;

    switch (mode) {
        case SPEAKER_MODES.DISABLE_GM_AS_PC: {
            const actor = ChatMessage.implementation.getSpeakerActor(chatData.speaker);
            if (actor?.hasPlayerOwner) chatData.speaker = userSpeaker();
            break;
        }
        case SPEAKER_MODES.ALWAYS_OOC:
            chatData.speaker = userSpeaker();
            break;
        case SPEAKER_MODES.FORCE_IN_CHARACTER:
        case SPEAKER_MODES.ASSIGNED_WHEN_IN_CHARACTER: {
            const actor = game.user.character;
            if (!actor) return;
            chatData.speaker = ChatMessage.implementation.getSpeaker({ actor });
            if (mode === SPEAKER_MODES.FORCE_IN_CHARACTER) {
                foundry.utils.setProperty(chatData, `flags.${MODULE_ID}.${FORCE_IC_FLAG}`, true);
            }
            break;
        }
    }
}

/**
 * `preCreateChatMessage`: Force in-character turns typed out-of-character messages (and whispers) into
 * in-character messages of the assigned character. Core removes the speaker of out-of-character messages while
 * processing the command, so it is set again here. The transient flag is removed in every case.
 * @param {ChatMessage} message
 */
function onPreCreateChatMessage(message) {
    if (!message.flags?.[MODULE_ID]?.[FORCE_IC_FLAG]) return;
    const update = { flags: { [MODULE_ID]: { [FORCE_IC_FLAG]: _del } } };
    const actor = game.user.character;
    if (actor && (message.style === CONST.CHAT_MESSAGE_STYLES.OOC)) {
        update.style = CONST.CHAT_MESSAGE_STYLES.IC;
        update.speaker = ChatMessage.implementation.getSpeaker({ actor });
    }
    message.updateSource(update);
}

/**
 * Register the hooks. They check the settings on each message, so changes apply without a reload.
 */
export function initSpeakerModes() {
    Hooks.on("chatMessage", onChatMessage);
    Hooks.on("preCreateChatMessage", onPreCreateChatMessage);
}
