/**
 * Feature: Folder Indentation & Colors
 * Description: Sets how far the contents of a folder are indented in the sidebar and in compendium windows, and closes
 * an open folder with a line in its color, so it's clear where it ends.
 *
 * Core draws the indentation as the left border of `.subdirectory` (6px, with the folder's color as an inline style).
 * The width is a CSS variable; the bottom border copies the inline color, which CSS alone can't read.
 *
 * @introduced v14.41.0
 */
import { getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

const BODY_CLASS = "nft-folder-indentation";

/** @param {HTMLElement} element */
function colorBottomBorders(element) {
    for (const list of element.querySelectorAll(".directory-item.folder > .subdirectory")) {
        list.style.borderBottomColor = list.style.borderLeftColor;
    }
}

/** Called when one of the settings changes. */
export function updateFolderIndentation() {
    const active = getSetting("enableFolderIndentation") && !getUnavailableWith("monksLittleDetails")?.isActive();
    document.body.classList.toggle(BODY_CLASS, active);
    if (active) document.body.style.setProperty("--nft-folder-indent", `${getSetting("folderIndentWidth")}px`);
    else document.body.style.removeProperty("--nft-folder-indent");
}

export function initFolderIndentation() {
    // Also runs for compendium windows, which extend DocumentDirectory. Harmless while the feature is off: core gives
    // the bottom border no width.
    Hooks.on("renderDocumentDirectory", (_app, element) => colorBottomBorders(element));
    Hooks.on("renderCompendiumDirectory", (_app, element) => colorBottomBorders(element));
    updateFolderIndentation();
}
