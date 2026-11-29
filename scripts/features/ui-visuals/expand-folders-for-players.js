/**
 * Feature: Expand Sidebar Folders for Players
 * Description: Players start with every folder in the sidebar directories (and the Compendium tab) open, since they
 * usually see only a few documents. GMs are not affected. Folders a player closes stay closed until the next reload.
 *
 * Foundry keeps the open folders in memory only (`game.folders._expanded`, keyed by folder UUID, read by
 * `Folder#expanded` and the directory templates), so every reload starts collapsed. This fills that map in `setup`,
 * after the documents exist and before the sidebar renders for the first time.
 *
 * @introduced v14.25.0
 */
import { log, isFeatureActive } from "../../context.js";

const WORLD_KEY = "enableExpandFoldersForPlayers";
const CLIENT_KEY = "clientEnableExpandFoldersForPlayers";

/** @returns {boolean} Whether this client should start with all folders open. */
function isActive() {
    return !game.user.isGM && isFeatureActive(WORLD_KEY, CLIENT_KEY);
}

/**
 * Mark every world folder as expanded.
 * @returns {number} The number of folders marked.
 */
function expandAll() {
    const expanded = game.folders?._expanded;
    if (!expanded) return 0;
    for (const folder of game.folders) expanded[folder.uuid] = true;
    return game.folders.size;
}

/** Re-render the sidebar directories (and their pop-outs) so they show the new folder state. */
function renderDirectories() {
    const { DocumentDirectory } = foundry.applications.sidebar;
    const { CompendiumDirectory } = foundry.applications.sidebar.tabs;
    for (const app of foundry.applications.instances.values()) {
        if ((app instanceof DocumentDirectory) || (app instanceof CompendiumDirectory)) {
            if (app.rendered) app.render();
        }
    }
}

/** Called in `setup`, before the sidebar's first render. */
export function initExpandFoldersForPlayers() {
    // Folders created later in the session start open too
    Hooks.on("createFolder", (folder) => {
        if (isActive() && game.folders?._expanded) game.folders._expanded[folder.uuid] = true;
    });

    if (!isActive()) return;
    log(`Expand Sidebar Folders for Players: ${expandAll()} folders expanded`);
}

/** Called when the world or the personal setting changes: opens all folders right away when it was turned on. */
export function updateExpandFoldersForPlayers() {
    if (!isActive()) return;
    expandAll();
    renderDirectories();
}
