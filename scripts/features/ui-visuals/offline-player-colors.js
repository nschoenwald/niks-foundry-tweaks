/**
 * Feature: Offline Player Colors
 * Description: Players who are offline keep their color in the player list, where Foundry shows them all in gray.
 *
 * @introduced v14.43.0
 */
import { getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

export function initOfflinePlayerColors() {
    Hooks.on("renderPlayers", (_app, element) => {
        if (!getSetting("enableOfflinePlayerColors") || getUnavailableWith("ownershipViewer")?.isActive()) return;
        for (const li of element.querySelectorAll("#players-inactive .player[data-user-id]")) {
            const user = game.users.get(li.dataset.userId);
            if (!user) continue;
            li.style.setProperty("--player-color", user.color.css);
            li.style.setProperty("--player-border", user.border.css);
        }
    });
}
