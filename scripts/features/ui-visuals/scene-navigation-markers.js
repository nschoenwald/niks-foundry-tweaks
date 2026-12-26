/**
 * Feature: Scene Navigation Markers
 * Description: Marks the scenes in the sidebar that are shown in the navigation bar with a small compass.
 *
 * The active scene is always in the navigation bar, whatever its own "navigation" value is, so it is marked too.
 * Core doesn't render the directory again when only that value changes, hence the `updateScene` hook.
 *
 * @introduced v14.52.0
 */
import { getSetting } from "../../context.js";

const MARKER_CLASS = "nft-scene-navigation";

/**
 * Add or remove the markers of a rendered scene directory.
 * @param {foundry.applications.sidebar.tabs.SceneDirectory} app
 * @param {HTMLElement} element
 */
function updateMarkers(app, element) {
    if (app.collection !== game.scenes) return;
    const active = game.user.isGM && getSetting("enableSceneNavigationMarkers");
    for (const li of element.querySelectorAll("li.directory-item[data-entry-id]")) {
        const scene = game.scenes.get(li.dataset.entryId);
        const marker = li.querySelector(`:scope > .${MARKER_CLASS}`);
        if (!active || !scene || !(scene.navigation || scene.active)) marker?.remove();
        else if (!marker) li.append(createMarker());
    }
}

/** @returns {HTMLElement} */
function createMarker() {
    const marker = document.createElement("i");
    marker.className = `${MARKER_CLASS} fa-solid fa-compass`;
    marker.role = "img";
    marker.ariaLabel = marker.dataset.tooltip = game.i18n.localize("NFT.SceneNavigation.Shown");
    return marker;
}

/** Update every open scene directory, the sidebar's and popped-out ones. */
export function refreshSceneNavigationMarkers() {
    const { SceneDirectory } = foundry.applications.sidebar.tabs;
    for (const app of foundry.applications.instances.values()) {
        if (app.rendered && (app instanceof SceneDirectory)) updateMarkers(app, app.element);
    }
}

export function initSceneNavigationMarkers() {
    if (!game.user.isGM) return;
    Hooks.on("renderSceneDirectory", (app, element) => updateMarkers(app, element));
    Hooks.on("updateScene", (_scene, changes) => {
        // Activating a scene also changes the one that was active before, so all entries are checked
        if (("navigation" in changes) || ("active" in changes)) refreshSceneNavigationMarkers();
    });
}
