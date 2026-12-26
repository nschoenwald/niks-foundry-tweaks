/**
 * Feature: Generate Thumbnail for Every Scene
 * Description: Shows Foundry's "Generate Thumbnail Image" in the right-click menu of every scene. Core hides it for
 * scenes without a background image. Only the entry's visibility changes; what it does is core's.
 *
 * Scenes in compendiums keep core's condition.
 *
 * @introduced v14.52.0
 */

/**
 * @param {ApplicationV2} app  The scene directory, the navigation bar or a compendium
 * @param {ContextMenuEntry[]} menuItems
 */
function _showEntry(app, menuItems) {
    if (app.collection instanceof foundry.documents.collections.CompendiumCollection) return;
    const entry = menuItems.find(item => item.label === "SCENE.GenerateThumb");
    if (entry) entry.visible = () => game.user.isGM;
}

export function initGenerateThumbnailVisibility() {
    Hooks.on("getSceneContextOptions", _showEntry);
}
