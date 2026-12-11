/**
 * Feature: Typing Indicator
 * Description: Shows "X is typing…" above the chat input while other users write a chat message. Nothing is sent
 * while someone writes a whisper or a private (GM, self, blind) message.
 *
 * Based on the typing notification of Cautious Gamemaster's Pack by Shoyu Vanilla and Alan Davies (MIT license,
 * https://github.com/cs96and/FoundryVTT-CGMP). Rewritten for this module:
 *   - One packet when typing starts, a heartbeat every HEARTBEAT_MS while it goes on, and one when the message is
 *     sent or the input is emptied (CGMP sent one on every keystroke because its throttle never worked).
 *   - V14 has a single chat input element that core moves between the sidebar, the chat popout and the notification
 *     area (`ChatLog#_toggleNotifications`). The listener is bound to that element once, and the indicator follows it
 *     through the `renderChatInput` hook, so it also shows with the sidebar collapsed.
 *   - The indicator is positioned absolutely, so showing it never changes the height of the chat log.
 *   - Packets go through the module socket router, which passes the real sender id. When players may not see who is
 *     typing, they go to the GMs only.
 *
 * @introduced v14.26.0
 * @updated v14.29.0 (packets only go to users who may see them; socket router)
 * @updated v14.32.1 (sends through the socket router's emitSocket)
 * @updated v14.38.1 (the dots only animate while the indicator is shown)
 */
import { getSetting, isFeatureActive } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";
import { registerSocketHandlers, emitSocket } from "../../utils/socket-router.js";

/** While typing, send a heartbeat this often. */
const HEARTBEAT_MS = 2000;

/** Without input for this long, the next keystroke counts as a new start (sent right away). */
const IDLE_MS = 3000;

/** Receivers drop a user who sent nothing for this long (covers lost stop packets and disconnects). */
const REMOTE_TIMEOUT_MS = 4500;

/** Commands that are always private. */
const PRIVATE_COMMANDS = new Set(["whisper", "gm", "reply"]);

/** Message modes that are private. */
const PRIVATE_MODES = new Set(["gm", "blind", "self"]);

/** @type {HTMLElement|null} */
let _indicator = null;

/** @type {HTMLElement|null} */
let _label = null;

/** Chat input elements that already carry the listener. */
const _boundInputs = new WeakSet();

/** @type {Map<string, number>} User id -> expiry timeout of users typing right now. */
const _typingUsers = new Map();

/** Whether this client last told the others that it is typing. */
let _localTyping = false;
let _lastSent = 0;
let _idleTimer = null;

/**
 * @returns {boolean} Whether the feature is on for this user.
 */
function isActive() {
    if (getUnavailableWith("cgmp")?.isActive()) return false;
    return isFeatureActive("enableTypingIndicator", "clientEnableTypingIndicator");
}

/**
 * @returns {boolean} Whether this user may see other users typing.
 */
function canSeeOthers() {
    if (!isActive()) return false;
    return game.user.isGM || getSetting("typingIndicatorPlayersSee");
}

/* -------------------------------------------- */
/*  Sending                                     */
/* -------------------------------------------- */

/**
 * @param {boolean} typing
 */
function emit(typing) {
    const data = { action: "typing", typing };
    if (getSetting("typingIndicatorPlayersSee")) {
        emitSocket(data);
        return;
    }
    const recipients = game.users.filter(u => u.isGM && u.active && !u.isSelf).map(u => u.id);
    emitSocket(data, { to: recipients });
}

/**
 * Tell the others that this user stopped typing (if they were told it started).
 */
function stopLocal() {
    clearTimeout(_idleTimer);
    _idleTimer = null;
    if (_localTyping) emit(false);
    _localTyping = false;
}

/**
 * Whether the draft would become a whisper or a private message. Unknown commands (also commands still being typed,
 * such as "/w" before the space) count as private, so a whisper never flashes the indicator.
 * @param {string} html  The draft as the chat input serializes it.
 * @returns {boolean}
 */
function isPrivateDraft(html) {
    const ChatLog = foundry.applications.sidebar.tabs.ChatLog;
    let command;
    try {
        [command] = ChatLog.parse(html);
    } catch {
        return true;
    }
    if ((command === "invalid") || PRIVATE_COMMANDS.has(command)) return true;
    const config = ChatLog.CHAT_COMMANDS[command];
    // Plain messages and rolls without a fixed mode use the selected message mode; /ooc is always public.
    const usesSelectedMode = (command === "none") || (config?.isRoll && !config.mode);
    const mode = config?.mode ?? (usesSelectedMode ? getSetting("messageMode", "core") : "public");
    return PRIVATE_MODES.has(mode);
}

/**
 * `input` on the chat input: covers typing, pasting, cutting and deleting.
 * @param {InputEvent} event
 */
function onInput(event) {
    if (!isActive()) return stopLocal();
    const input = event.currentTarget;
    const text = input.querySelector(".ProseMirror")?.textContent ?? "";
    if (!text.trim() || isPrivateDraft(input.value ?? "")) return stopLocal();

    const now = Date.now();
    if (!_localTyping || ((now - _lastSent) >= HEARTBEAT_MS)) {
        emit(true);
        _localTyping = true;
        _lastSent = now;
    }
    clearTimeout(_idleTimer);
    _idleTimer = setTimeout(() => {
        _localTyping = false;
        _idleTimer = null;
    }, IDLE_MS);
}

/* -------------------------------------------- */
/*  Receiving                                   */
/* -------------------------------------------- */

/**
 * Socket handler, called by the module socket router.
 * @param {{typing: boolean}} data
 * @param {string} senderId  The real sender, passed by the server.
 */
function onTypingSocket(data, senderId) {
    if (!senderId || (senderId === game.user.id)) return;
    if (!data?.typing) return removeUser(senderId);
    if (!canSeeOthers()) return;

    const isNew = !_typingUsers.has(senderId);
    clearTimeout(_typingUsers.get(senderId));
    _typingUsers.set(senderId, setTimeout(() => removeUser(senderId), REMOTE_TIMEOUT_MS));
    if (isNew) render();
}

/**
 * @param {string} userId
 */
function removeUser(userId) {
    if (!_typingUsers.has(userId)) return;
    clearTimeout(_typingUsers.get(userId));
    _typingUsers.delete(userId);
    render();
}

/* -------------------------------------------- */
/*  Display                                     */
/* -------------------------------------------- */

/**
 * @returns {HTMLElement}
 */
function getIndicator() {
    if (_indicator) return _indicator;
    _indicator = document.createElement("div");
    _indicator.className = "nft-typing-indicator";
    _indicator.setAttribute("aria-live", "polite");
    const dots = document.createElement("span");
    dots.className = "nft-typing-dots";
    dots.setAttribute("aria-hidden", "true");
    dots.append(...[1, 2, 3].map(() => document.createElement("span")));
    _label = document.createElement("span");
    _label.className = "nft-typing-label";
    _indicator.append(dots, _label);
    return _indicator;
}

/**
 * Show or hide the indicator and update its text.
 */
function render() {
    if (!_indicator) return;
    const names = canSeeOthers()
        ? [..._typingUsers.keys()].map(id => game.users.get(id)?.name).filter(Boolean)
        : [];
    _indicator.classList.toggle("active", names.length > 0);
    if (!names.length) return;

    let text;
    if (names.length === 1) text = game.i18n.format("NFT.TypingIndicator.One", { user: names[0] });
    else if (names.length === 2) text = game.i18n.format("NFT.TypingIndicator.Two", { user1: names[0], user2: names[1] });
    else text = game.i18n.format("NFT.TypingIndicator.Many", { user1: names[0], user2: names[1], count: names.length - 2 });
    _label.textContent = text;
}

/**
 * Bind the listener to the chat input once, and move the indicator next to wherever core put the input.
 * @param {HTMLElement} [input]
 */
function attach(input) {
    if (!(input instanceof HTMLElement)) return;
    if (!_boundInputs.has(input)) {
        _boundInputs.add(input);
        input.addEventListener("input", onInput);
    }
    input.parentElement?.append(getIndicator());
    render();
}

/**
 * Re-evaluate after a setting change.
 */
export function updateTypingIndicator() {
    if (!isActive()) stopLocal();
    if (!canSeeOthers()) {
        for (const timeout of _typingUsers.values()) clearTimeout(timeout);
        _typingUsers.clear();
    }
    render();
}

/**
 * Register the hooks. Runs before the UI renders; the input is also picked up if it already exists.
 */
export function initTypingIndicator() {
    Hooks.on("renderChatInput", (app, elements) => attach(elements?.["#chat-message"]));
    // A message is being sent: core empties the input without an `input` event.
    Hooks.on("chatMessage", () => stopLocal());
    Hooks.on("userConnected", (user, connected) => {
        if (!connected) removeUser(user.id);
    });
    const input = document.getElementById("chat-message");
    if (input) attach(input);
}

registerSocketHandlers("Typing Indicator", ["typing"], onTypingSocket);
