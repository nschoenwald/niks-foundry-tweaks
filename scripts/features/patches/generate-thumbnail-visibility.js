/**
 * Feature: Generate Thumbnail for Every Scene
 * Description: Shows Foundry's "Generate Thumbnail Image" in the right-click menu of every scene. Core hides it for
 * scenes without a background image. Only that condition is dropped: the entry stays hidden where core can't create a
 * thumbnail (canvas disabled, no permission to upload files). What the entry does is core's.
 *
 * Scenes in compendiums keep core's condition.
 *
 * @introduced v14.52.0
 * @updated v14.52.1 (hidden again with the canvas disabled or without upload permission)
 */

/**
 * @param {ApplicationV2} app  The scene directory, the navigation bar or a compendium
 * @param {ContextMenuEntry[]} menuItems
 */
function _showEntry(app, menuItems) {
    if (app.collection instanceof foundry.documents.collections.CompendiumCollection) return;
    const entry = menuItems.find(item => item.label === "SCENE.GenerateThumb");
    if (!entry) return;
    entry.visible = () => game.user.isGM && !game.settings.get("core", "noCanvas") && game.user.can("FILES_UPLOAD");
}

export function initGenerateThumbnailVisibility() {
    Hooks.on("getSceneContextOptions", _showEntry);
}
