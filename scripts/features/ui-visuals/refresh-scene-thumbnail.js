/**
 * Feature: Refresh Scene Thumbnail
 * Description: Adds "Refresh Thumbnail" to the right-click menu of every scene in the sidebar.
 *
 * Core has "Generate Thumbnail Image", but only offers it for scenes with a background image. This entry takes its
 * place in the sidebar, so there aren't two that do the same. Scenes in compendiums and the navigation bar keep core's.
 *
 * @introduced v14.52.0
 */
import { MODULE_ID, isFeatureActive } from "../../context.js";

const CORE_LABEL = "SCENE.GenerateThumb";

/** Scenes whose thumbnail is being made right now. */
const _running = new Set();

/** @returns {boolean} */
function _active() {
    return game.user.isGM && isFeatureActive("enableRefreshSceneThumbnail");
}

/**
 * Make a scene's thumbnail again from its current background and tiles.
 * @param {Scene} scene
 */
async function _refreshThumbnail(scene) {
    if (_running.has(scene.id)) return;
    if (game.settings.get("core", "noCanvas")) {
        ui.notifications.warn("SCENE.GenerateThumbNoCanvas", { localize: true });
        return;
    }
    _running.add(scene.id);
    try {
        const { thumb } = await scene.createThumbnail();
        // The server saves the image as a file. diff: false, so it is also sent if it looks unchanged.
        await scene.update({ thumb }, { diff: false });
        ui.notifications.info(_loc("NFT.SceneThumbnail.Refreshed", { name: scene.name }));
    }
    catch (err) {
        console.error(`${MODULE_ID} | Could not refresh the thumbnail of scene "${scene.name}":`, err);
        ui.notifications.error(_loc("NFT.SceneThumbnail.Failed", { name: scene.name }));
    }
    finally {
        _running.delete(scene.id);
    }
}

/**
 * @param {ApplicationV2} app
 * @param {ContextMenuEntry[]} menuItems
 */
function _addEntry(app, menuItems) {
    // The hook also fires for the navigation bar and for compendiums
    if (!(app instanceof foundry.applications.sidebar.tabs.SceneDirectory) || (app.collection !== game.scenes)) return;
    const getScene = li => game.scenes.get(li.closest("[data-entry-id]")?.dataset.entryId);
    const entry = {
        label: "NFT.SceneThumbnail.Refresh",
        icon: "fa-solid fa-image",
        visible: li => _active() && !!getScene(li),
        onClick: (_event, li) => {
            const scene = getScene(li);
            if (scene) _refreshThumbnail(scene);
        }
    };

    const index = menuItems.findIndex(item => item.label === CORE_LABEL);
    if (index === -1) {
        menuItems.push(entry);
        return;
    }
    // Checked each time the menu opens, so core's entry is back as soon as the feature is turned off
    const core = menuItems[index];
    const coreVisible = core.visible ?? true;
    core.visible = li => !_active() && (typeof coreVisible === "function" ? coreVisible.call(app, li) : coreVisible);
    menuItems.splice(index, 0, entry);
}

export function initRefreshSceneThumbnail() {
    Hooks.on("getSceneContextOptions", _addEntry);
}
