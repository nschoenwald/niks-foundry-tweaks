/**
 * Feature: Scene Navigation Markers
 * Description: Marks the scenes in the sidebar that are always shown in the navigation bar with a small compass.
 *
 * Only the scene's own "navigation" value counts. A scene that is in the bar just because it is active isn't marked.
 * Core doesn't render the directory again when only that value changes, hence the `updateScene` hook.
 *
 * @introduced v14.52.0
 * @updated v14.52.1 (a click on the marker opens the scene, like the rest of the entry)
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
        if (!active || !scene?.navigation) marker?.remove();
        else if (!marker) li.append(createMarker());
    }
}

/** @returns {HTMLElement} */
function createMarker() {
    const marker = document.createElement("i");
    marker.className = `${MARKER_CLASS} fa-solid fa-compass`;
    marker.role = "img";
    // The marker covers part of the entry's link, so it needs core's click action itself
    marker.dataset.action = "activateEntry";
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
        if ("navigation" in changes) refreshSceneNavigationMarkers();
    });
}
