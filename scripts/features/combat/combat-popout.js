/**
 * Feature: Pop Out Combat Tracker
 * Description: Opens the combat tracker in its own window when an encounter is created or starts, where it was last or
 * in a corner of the screen, and closes it when the last encounter ends.
 *
 * A tracker window the user opened or closed by hand is left alone. After a reload during a combat the window opens
 * again. The last position is kept in this browser.
 *
 * @introduced v14.41.0
 */
import { MODULE_ID, debug, getSetting } from "../../context.js";
import { isMonksCombatActive, hasJustStarted, isTrackedCombat } from "./combat-state.js";

/** Hidden client setting holding `{ left, top, width }`. */
export const POSITION_SETTING = "combatPopoutPosition";

/** Space between the window and the edges of the screen (or the sidebar). */
const MARGIN = 16;

/** Space kept above the bottom edge for the hotbar and the players list. */
const BOTTOM_MARGIN = 90;

/** @type {WeakSet<object>} Windows that were opened by this feature and weren't closed since */
const _autoOpened = new WeakSet();

/** @returns {boolean} Whether the GM's choice covers this user, and the user didn't opt out. */
function isActiveForMe() {
    const who = getSetting("combatPopoutFor");
    const included = (who === "everyone") || (who === (game.user.isGM ? "gm" : "players"));
    return included && getSetting("clientEnableCombatPopout");
}

/**
 * Whether there is a combat the window should be open for.
 * @param {Combat} combat
 * @returns {boolean}
 */
function isRelevant(combat) {
    return isTrackedCombat(combat) && (combat.started || (getSetting("combatPopoutWhen") === "created"));
}

/**
 * Move the window to the corner or position this user chose.
 * @param {CombatTracker} app
 */
function place(app) {
    const choice = getSetting("combatPopoutPlace");
    const saved = game.settings.get(MODULE_ID, POSITION_SETTING) ?? {};
    if ((choice === "last") && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        app.setPosition(saved);
        return;
    }
    const [vertical, horizontal] = ((choice === "last") ? "top-right" : choice).split("-");
    const { width, height } = app.element.getBoundingClientRect();
    const sidebar = document.getElementById("sidebar")?.getBoundingClientRect().left ?? window.innerWidth;
    const controls = document.getElementById("scene-controls")?.getBoundingClientRect().right ?? 0;
    app.setPosition({
        left: (horizontal === "left") ? controls + MARGIN : Math.max(sidebar - width - MARGIN, 0),
        top: (vertical === "top") ? MARGIN : Math.max(window.innerHeight - height - BOTTOM_MARGIN, 0)
    });
}

/**
 * Remember where the user leaves the window, whoever opened it.
 * @param {CombatTracker} app
 */
function savePosition(app) {
    if (app.window?.windowId || app.minimized) return; // in its own browser window
    const { left, top, width } = app.position;
    if (!Number.isFinite(left) || !Number.isFinite(top)) return;
    const position = { left: Math.round(left), top: Math.round(top) };
    if (Number.isFinite(width)) position.width = Math.round(width);
    if (foundry.utils.equals(position, game.settings.get(MODULE_ID, POSITION_SETTING) ?? {})) return;
    game.settings.set(MODULE_ID, POSITION_SETTING, position);
}

/** @type {WeakSet<HTMLElement>} Watched window elements: core reuses the app, but each opening creates a new element */
const _watched = new WeakSet();

/** @param {CombatTracker} app */
function watchPosition(app) {
    if (_watched.has(app.element)) return;
    _watched.add(app.element);
    const onPointerDown = event => {
        if (!event.target.closest(".window-header, .window-resize-handle")) return;
        event.view.addEventListener("pointerup", () => setTimeout(() => {
            if (app.rendered) savePosition(app);
        }), { once: true, capture: true });
    };
    app.element.addEventListener("pointerdown", onPointerDown, { capture: true });
}

/** Open the window, unless it is open already. */
async function open() {
    if (!ui.combat || ui.combat.popout?.rendered) return;
    const app = await ui.combat.renderPopout();
    if (!app?.rendered) return;
    _autoOpened.add(app);
    place(app);
}

/** Close the window this feature opened, once no encounter is left. */
function closeWhenDone() {
    const app = ui.combat?.popout;
    if (!app?.rendered || !_autoOpened.has(app) || !getSetting("combatPopoutClose")) return;
    if (!game.combats.combats.length) app.close();
}

const run = promise => promise.catch(err => console.error(`${MODULE_ID} | Pop Out Combat Tracker failed`, err));

/** Called in `ready`. */
export function initCombatPopout() {
    if (isMonksCombatActive()) return;

    Hooks.on("createCombat", combat => {
        if (isActiveForMe() && isRelevant(combat)) run(open());
    });
    Hooks.on("updateCombat", (combat, changes) => {
        if (hasJustStarted(combat, changes) && isActiveForMe() && isRelevant(combat)) run(open());
    });
    Hooks.on("deleteCombat", closeWhenDone);
    Hooks.on("renderCombatTracker", app => {
        if (app.isPopout) watchPosition(app);
    });
    Hooks.on("closeCombatTracker", app => {
        if (app.isPopout) _autoOpened.delete(app);
    });

    // Reloaded during a combat
    if (isActiveForMe() && game.combats.combats.some(isRelevant)) run(open());
    debug("Pop Out Combat Tracker | Initialized");
}
