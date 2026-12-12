/**
 * Feature: Paused Game Border
 * Description: A colored glow around the screen while the game is paused.
 *
 * @introduced v14.41.0
 */
import { getSetting, isFeatureActive } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

const ELEMENT_ID = "nft-paused-border";

/** Show or remove the border. Called on pause, and when one of the settings changes. */
export function updatePausedBorder() {
    const active = game.paused && isFeatureActive("enablePausedBorder", "clientEnablePausedBorder")
        && !getUnavailableWith("monksLittleDetails")?.isActive();
    let element = document.getElementById(ELEMENT_ID);
    if (!active) {
        element?.remove();
        return;
    }
    if (!element) {
        element = document.createElement("div");
        element.id = ELEMENT_ID;
        document.body.append(element);
    }
    element.style.setProperty("--nft-paused-border-color", getSetting("pausedBorderColor"));
}

/** Called in `ready`, when the pause state is known. */
export function initPausedBorder() {
    Hooks.on("pauseGame", updatePausedBorder);
    updatePausedBorder();
}
