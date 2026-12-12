/**
 * Feature: Switch Sidebar Tab with Combat
 * Description: For GMs. The sidebar opens the Combat tab when an encounter is created and the Chat tab when the combat
 * starts. A collapsed sidebar stays collapsed, and nothing changes while the tracker is popped out.
 *
 * @introduced v14.41.0
 */
import { debug, getSetting } from "../../context.js";
import { isMonksCombatActive, hasJustStarted, isTrackedCombat } from "./combat-state.js";

/**
 * @param {string} key  The option's setting.
 * @param {Combat} combat
 * @returns {boolean}
 */
function shouldSwitch(key, combat) {
    return game.user.isGM && getSetting("enableCombatTabSwitch") && getSetting(key) && isTrackedCombat(combat);
}

export function initCombatTabSwitch() {
    if (isMonksCombatActive()) return;

    Hooks.on("createCombat", combat => {
        if (!shouldSwitch("combatTabSwitchCreated", combat) || ui.combat?.popout?.rendered) return;
        ui.sidebar?.changeTab("combat", "primary");
    });

    Hooks.on("updateCombat", (combat, changes) => {
        // Only away from the tracker: a GM who has another tab open keeps it
        if (!hasJustStarted(combat, changes) || !shouldSwitch("combatTabSwitchStarted", combat)) return;
        if (ui.combat?.active) ui.sidebar?.changeTab("chat", "primary");
    });

    debug("Switch Sidebar Tab with Combat | Initialized");
}
