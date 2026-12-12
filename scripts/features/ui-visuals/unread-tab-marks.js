/**
 * Feature: Unread Marks on Sidebar Tabs
 * Description: The Chat tab stays marked until you look at the new messages, and the Combat tab until you look at a
 * new encounter. Core only flashes the chat pip for three seconds (`ChatLog.PIP_DURATION`).
 *
 * Nothing of core is patched: the tab button gets its own class, and style.css shows core's notification pip next to it
 * (or highlights the button). Core's own timer keeps toggling `active` on the pip, which doesn't matter here.
 *
 * @introduced v14.41.0
 */
import { MODULE_ID, debug, getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

const MARK_CLASS = "nft-unread";
const BUTTON_STYLE_CLASS = "nft-unread-button-style";

/** Feature setting and the module that already does the same job, by sidebar tab. */
const TABS = Object.freeze({
    chat: { key: "enableUnreadChatMark", unavailableWith: "monksLittleDetails" },
    combat: { key: "enableCombatTabMark", unavailableWith: "monksCombatDetails" }
});

/** @param {string} tab  @returns {boolean} */
function isActive(tab) {
    return getSetting(TABS[tab].key) && !getUnavailableWith(TABS[tab].unavailableWith)?.isActive();
}

/** @param {string} tab  @returns {HTMLElement|null} */
function tabButton(tab) {
    return document.querySelector(`#sidebar nav.tabs button[data-tab="${tab}"]`);
}

/**
 * Whether the user has a tab's content in view: open in the expanded sidebar, or popped out.
 * @param {string} tab
 * @returns {boolean}
 */
function isInView(tab) {
    const app = ui[tab];
    if (!app) return true;
    if (ui.sidebar?.expanded && app.active) return true;
    return Boolean(app.popout?.rendered && !app.popout.minimized);
}

/** @param {string} tab */
function mark(tab) {
    if (!isActive(tab) || isInView(tab)) return;
    tabButton(tab)?.classList.add(MARK_CLASS);
}

/** Remove the mark of every tab that is in view (or whose feature is off). */
function clearSeen() {
    for (const tab of Object.keys(TABS)) {
        if (!isActive(tab) || isInView(tab)) tabButton(tab)?.classList.remove(MARK_CLASS);
    }
}

/**
 * Own messages, messages this user can't read and round markers are nothing to catch up on.
 * @param {ChatMessage} message
 * @returns {boolean}
 */
function isWorthMarking(message) {
    if (message.isAuthor || !message.visible) return false;
    if ((message.blind || message.whisper.length) && !message.isContentVisible) return false;
    return !message.getFlag(MODULE_ID, "roundMarker");
}

/** Called when one of the settings changes. */
export function updateUnreadTabMarks() {
    document.body.classList.toggle(BUTTON_STYLE_CLASS, getSetting("unreadMarkStyle") === "button");
    clearSeen();
}

export function initUnreadTabMarks() {
    Hooks.on("createChatMessage", message => {
        if (isWorthMarking(message)) mark("chat");
    });
    Hooks.on("createCombat", (combat, _options, userId) => {
        if ((userId !== game.userId) && game.combats.combats.includes(combat)) mark("combat");
    });
    Hooks.on("deleteCombat", () => {
        if (!game.combats.combats.length) tabButton("combat")?.classList.remove(MARK_CLASS);
    });

    // Tab opened, sidebar expanded, tab popped out
    Hooks.on("changeSidebarTab", clearSeen);
    Hooks.on("collapseSidebar", clearSeen);
    Hooks.on("renderChatLog", clearSeen);
    Hooks.on("renderCombatTracker", clearSeen);

    updateUnreadTabMarks();
    debug("Unread Marks on Sidebar Tabs | Initialized");
}
