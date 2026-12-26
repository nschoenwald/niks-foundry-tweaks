/**
 * Feature: Always Offer Generate Thumbnail
 * Description: Shows Foundry's "Generate Thumbnail Image" in the right-click menu of every scene. Core hides it for
 * scenes without a background image. Only the entry's visibility changes; what it does is core's.
 *
 * Scenes in compendiums keep core's condition.
 *
 * @introduced v14.52.0
 */
import { isFeatureActive } from "../../context.js";

/**
 * @param {ApplicationV2} app  The scene directory, the navigation bar or a compendium
 * @param {ContextMenuEntry[]} menuItems
 */
function _showEntry(app, menuItems) {
    if (app.collection instanceof foundry.documents.collections.CompendiumCollection) return;
    const entry = menuItems.find(item => item.label === "SCENE.GenerateThumb");
    if (!entry) return;
    // Checked each time the menu opens, so toggling the feature needs no reload
    const visible = entry.visible ?? true;
    entry.visible = li => (game.user.isGM && isFeatureActive("enableAlwaysGenerateThumbnail"))
        || (typeof visible === "function" ? visible.call(app, li) : visible);
}

export function initAlwaysGenerateThumbnail() {
    Hooks.on("getSceneContextOptions", _showEntry);
}
