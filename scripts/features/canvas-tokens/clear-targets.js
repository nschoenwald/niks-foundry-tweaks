/**
 * Feature: Clear Targets Token Control Button
 * Description: Adds a button to the Token Controls toolbar that removes all targets.
 *              For players, it removes only their own targets; for GMs, it removes targets for both themselves and all connected players.
 *
 * Direct reference to Foundry V14 and DnD5e v6:
 * - Foundry V14 TokenLayer manages targets via canvas.tokens.setTargets(targetIds, {mode}).
 * - canvas.tokens.setTargets([]) clears the user's active targets, broadcasts {targets: []} via userActivity,
 *   and updates tokens via User#_onUpdateTokenTargets([]).
 * - Token#_updateTarget(false, user) updates token.targeted, user.targets (UserTargets Set),
 *   sets refreshTarget render flags, and dispatches Hooks.callAll("targetToken", user, token, false).
 * - In DnD5e v6, Token5e.onTargetToken responds to targetToken hooks (e.g. dynamic token rings).
 * - For GMs, cross-client clearing is synchronized via the module's central socket dispatcher.
 * - Smart Target (`smarttarget`) adds its own `clearTargets` tool in its `init`. This hook is registered in `setup`
 *   (`initClearTargets`), so it runs after Smart Target's and removes that tool while this button is shown. Smart
 *   Target's Alt+C keybinding stays.
 *
 * @introduced v14.0.0 (moved from Nik's DnD5e Tweaks, added there in v14.39.0)
 * @updated niks-dnd5e-tweaks v14.41.1
 * @updated v14.21.1 (socket messages are checked against the sender id from the server)
 * @updated v14.24.1 (removed V13 array / jQuery handling)
 * @updated v14.29.0 (socket router, one clearing routine)
 * @updated v14.32.1 (sends through the socket router's emitSocket)
 * @updated v14.40.0 (hides Smart Target's Clear Targets button while this one is shown)
 */
import { debug, log, isFeatureActive } from "../../context.js";
import { registerSocketHandlers, emitSocket } from "../../utils/socket-router.js";

/**
 * Helper to identify core target selection tool ("target" / "CONTROLS.TargetSelect").
 *
 * @param {object} tool
 * @param {string} [key]
 * @returns {boolean}
 */
function isTargetTool(tool, key) {
    return key === "target" || tool?.name === "target" || tool?.title === "CONTROLS.TargetSelect";
}

/**
 * Helper to identify any clear target tool (this module's or auxiliary tools).
 *
 * @param {object} tool
 * @param {string} [key]
 * @param {string} [targetName="clear-targets"]
 * @returns {boolean}
 */
function isClearTargetTool(tool, key, targetName = "clear-targets") {
    if (key === targetName || tool?.name === targetName) return true;
    const name = (tool?.name || key || "").toLowerCase();
    const title = (tool?.title || "").toLowerCase();
    return (name.includes("clear") && name.includes("target")) ||
           (title.includes("clear") && title.includes("target"));
}

/** Smart Target's module id and the key of its Clear Targets tool. */
const SMART_TARGET_ID = "smarttarget";
const SMART_TARGET_TOOL = "clearTargets";

/**
 * Register the getSceneControlButtons hook for the Clear Targets button.
 * Called once during setup from main.js: after every module's `init`, so other modules' tools are already there.
 */
export function initClearTargets() {
    Hooks.on("getSceneControlButtons", (controls) => {
        if (!isFeatureActive("enableClearTargetsButton", "clientEnableClearTargetsButton")) return;

        const tools = controls.tokens?.tools;
        if (!tools) return;

        const toolName = "clear-targets";
        const toolTitle = game.user.isGM ? "NFT.ClearTargets.ButtonTitleGM" : "NFT.ClearTargets.ButtonTitlePlayer";

        // Core sorts tools by `order`, so the button goes right after the core target tool
        const targetTool = tools.target ?? Object.entries(tools).find(([key, tool]) => isTargetTool(tool, key))?.[1];
        const targetOrder = Number.isFinite(targetTool?.order) ? targetTool.order : 2;

        // One Clear Targets button is enough: this one also clears the players' targets for a GM
        if (game.modules.get(SMART_TARGET_ID)?.active && tools[SMART_TARGET_TOOL]) delete tools[SMART_TARGET_TOOL];

        tools[toolName] = {
            name: toolName,
            title: toolTitle,
            icon: "fa-solid fa-crosshairs",
            button: true,
            order: targetOrder,
            onChange: () => clearTargets()
        };

        // Line up this and any other modules' clear-target tools directly after the target tool
        const clearTools = [tools[toolName]];
        for (const [key, tool] of Object.entries(tools)) {
            if ((key !== toolName) && isClearTargetTool(tool, key, toolName)) clearTools.push(tool);
        }
        clearTools.forEach((tool, idx) => {
            tool.order = targetOrder + (0.05 * (idx + 1));
        });
    });

    // Safety net: keep the clear-target buttons below the target tool if another module reorders tools later
    Hooks.on("renderSceneControls", (_app, element) => {
        if (!isFeatureActive("enableClearTargetsButton", "clientEnableClearTargetsButton")) return;

        const targetLi = element.querySelector('button.tool[data-tool="target"]')?.closest("li");
        if (!targetLi) return;

        const clearButtons = element.querySelectorAll('button.tool[data-tool="clear-targets"], button.tool[data-tool*="clear"][data-tool*="target"]');
        let insertAfter = targetLi;
        for (const btn of clearButtons) {
            const li = btn.closest("li");
            if (!li || li === insertAfter) continue;
            if (insertAfter.nextElementSibling !== li) insertAfter.after(li);
            insertAfter = li;
        }
    });

    log("Clear Targets button initialized");
}

/**
 * Clear the targets of every user on this client: this user's through the TokenLayer API (which broadcasts the
 * user activity), the others' locally, then refresh any target indicator that is left.
 */
function _clearAllTargetsLocally() {
    canvas.tokens.setTargets([]);
    for (const user of game.users) {
        if (user !== game.user) user._onUpdateTokenTargets([]);
    }
    for (const token of canvas.tokens.placeables) {
        if (!(token.targeted?.size > 0)) continue;
        token.targeted.clear();
        token.renderFlags.set({ refreshTarget: true });
        if (token.hasActiveHUD) token.layer.hud.render();
    }
}

/**
 * Clear targets for the active user. If the user is a GM, clears targets for all users
 * locally and broadcasts a socket message to all connected clients.
 *
 * @param {object} [options]
 * @param {boolean} [options.broadcast=true] Whether to emit a socket message to other clients (GM only)
 */
export function clearTargets({ broadcast = true } = {}) {
    if (!canvas.ready || !canvas.tokens) return;

    if (!game.user.isGM) {
        debug("Clear Targets | Player clearing own targets");
        // Broadcasts the user activity to the other clients
        canvas.tokens.setTargets([]);
        return;
    }

    debug("Clear Targets | GM clearing all targets across all users");
    _clearAllTargetsLocally();
    if (broadcast) emitSocket({ action: "clearTargets" });
}

/**
 * Handle incoming socket message for clearing targets across clients.
 *
 * @param {object} data
 * @param {string} senderId  The sender's id, passed by the server (a `senderId` in the payload could be anyone's).
 */
function _onClearTargetsSocket(data, senderId) {
    // Only a GM may clear everyone's targets
    if (!game.users.get(senderId)?.isGM) {
        log(`Clear Targets | Ignored clearTargets socket message from non-GM user ${senderId}`);
        return;
    }
    debug("Clear Targets | Received clearTargets socket message from GM; clearing targets");
    if (!canvas.ready || !canvas.tokens) return;
    _clearAllTargetsLocally();
}

registerSocketHandlers("Clear Targets", ["clearTargets"], _onClearTargetsSocket);
