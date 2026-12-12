/**
 * Feature: Full Date on Chat Timestamps
 * Description: Hovering a chat message's "5m ago" shows the full date and time.
 *
 * @introduced v14.41.0
 */
import { getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

/** @type {Intl.DateTimeFormat|null} */
let _format = null;

/** @returns {Intl.DateTimeFormat} Date and time in Foundry's language, in the computer's time zone. */
function formatter() {
    if (_format) return _format;
    const options = { dateStyle: "full", timeStyle: "medium" };
    try {
        _format = new Intl.DateTimeFormat(game.i18n.lang, options);
    } catch {
        _format = new Intl.DateTimeFormat(undefined, options); // a language code Intl doesn't accept
    }
    return _format;
}

/**
 * @param {ChatMessage|undefined} message
 * @param {HTMLElement} html
 */
function apply(message, html) {
    const stamp = html.querySelector(".message-timestamp");
    if (!stamp || !message?.timestamp) return;
    if (getSetting("enableFullTimestamps") && !getUnavailableWith("monksLittleDetails")?.isActive()) {
        stamp.dataset.tooltipText = formatter().format(message.timestamp);
    }
    else delete stamp.dataset.tooltipText;
}

/** Called when the setting changes: messages already in the log. */
export function updateFullTimestamps() {
    for (const li of document.querySelectorAll(".chat-message[data-message-id]")) {
        apply(game.messages.get(li.dataset.messageId), li);
    }
}

export function initFullTimestamps() {
    Hooks.on("renderChatMessageHTML", apply);
}
