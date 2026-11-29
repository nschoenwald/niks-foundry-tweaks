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
 *
 * @introduced v14.0.0 (moved from Nik's DnD5e Tweaks, added there in v14.39.0)
 * @updated niks-dnd5e-tweaks v14.41.1
 * @updated v14.21.1 (socket messages are checked against the sender id from the server)
 * @updated v14.24.1 (removed V13 array / jQuery handling)
 */
import { MODULE_ID, debug, log, isFeatureActive } from "../../context.js";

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

/**
 * Register the getSceneControlButtons hook for the Clear Targets button.
 * Called once during init from main.js.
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
 * Clear targets for the active user. If the user is a GM, clears targets for all users
 * locally and broadcasts a socket message to all connected clients.
 *
 * @param {object} [options]
 * @param {boolean} [options.broadcast=true] Whether to emit a socket message to other clients (GM only)
 */
export function clearTargets({ broadcast = true } = {}) {
    if (!canvas.ready || !canvas.tokens) return;

    if (game.user.isGM) {
        debug("Clear Targets | GM clearing all targets across all users");

        // 1. Clear GM's own targets via Foundry V14 TokenLayer API (broadcasts userActivity)
        canvas.tokens.setTargets([]);

        // 2. Clear all other users' targets on this client
        for (const user of game.users) {
            if (user === game.user) continue;
            user._onUpdateTokenTargets([]);
        }

        // 3. Ensure any lingering placeable target indicators are fully cleared and refreshed
        for (const token of canvas.tokens.placeables) {
            if (token.targeted?.size > 0) {
                token.targeted.clear();
                token.renderFlags.set({ refreshTarget: true });
                if (token.hasActiveHUD) token.layer.hud.render();
            }
        }

        // 4. Broadcast to connected player clients via module socket
        if (broadcast) {
            game.socket.emit(`module.${MODULE_ID}`, {
                action: "clearTargets",
                senderId: game.user.id
            });
        }
    } else {
        debug("Clear Targets | Player clearing own targets");
        // Clear own targets via Foundry V14 TokenLayer API (broadcasts userActivity to other clients)
        canvas.tokens.setTargets([]);
    }
}

/**
 * Handle incoming socket message for clearing targets across clients.
 *
 * @param {object} data
 * @param {string} senderId  The sender's id, passed by the server (a `senderId` in the payload could be anyone's).
 */
export function onClearTargetsSocket(data, senderId) {
    if (data?.action !== "clearTargets") return;

    // Security: Only accept clearTargets commands issued by a GM
    if (!game.users.get(senderId)?.isGM) {
        log(`Clear Targets | Ignored clearTargets socket message from non-GM user ${senderId}`);
        return;
    }

    debug("Clear Targets | Received clearTargets socket message from GM; clearing targets");

    if (!canvas.ready || !canvas.tokens) return;

    // Clear own targets via Foundry V14 TokenLayer API
    canvas.tokens.setTargets([]);

    // Clear all other users' targets locally on this client
    for (const user of game.users) {
        if (user === game.user) continue;
        user._onUpdateTokenTargets([]);
    }

    // Ensure placeables refresh target indicators
    for (const token of canvas.tokens.placeables) {
        if (token.targeted?.size > 0) {
            token.targeted.clear();
            token.renderFlags.set({ refreshTarget: true });
            if (token.hasActiveHUD) token.layer.hud.render();
        }
    }
}
