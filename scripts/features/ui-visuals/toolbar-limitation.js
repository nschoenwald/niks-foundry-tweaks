/**
 * Feature: Toolbar Limitation
 * Description: Scene controls toolbars that don't fit the screen's height become scrollable, with arrows at the
 * ends, instead of being cut off. The available height is used as it is: no fixed button count.
 *
 * @introduced v14.0.0 (moved from Nik's DnD5e Tweaks, added there in v14.15.0)
 * @updated niks-dnd5e-tweaks v14.49.0 (Capped layout retries and debounced resize handling)
 * @updated niks-dnd5e-tweaks v14.57.0 (One render hook instead of two, observer disconnected while disabled, dropped pre-V13 selectors)
 * @updated v14.16.1 (Render hook and observer share one queued pass instead of measuring the toolbars twice per render)
 * @updated v14.21.1 (Scroll arrows keep updating after a toolbar was reset and limited again)
 * @updated v14.22.0 (arrow tooltips are translated)
 * @updated v14.23.0 (dynamic: toolbars fit the available height, the button limit setting is gone)
 */
import { getSetting, debug } from "../../context.js";

/**
 * Toolbar Limitation
 *
 * In V14 both scene controls menus (`#scene-controls-layers`, `#scene-controls-tools`) are `height: 100%` of
 * `#scene-controls`, which takes the height of the left column above the Players list. Tools that don't fit wrap into
 * further columns, and `SceneControls#setPosition` widens the left column for them (`--control-columns` on
 * `#ui-left`), which also pushes the scene navigation to the right.
 *
 * The CSS (`body.nft-toolbar-limitation`, styles/style.css) keeps each menu in one column (and `--control-columns` at
 * 2), and a menu whose buttons don't fit gets `.nft-toolbar-overflow` and scrolls within that height. So the toolbar
 * uses exactly the space there is: on a tall screen nothing changes, on a small one (or with the Players list
 * expanded) it scrolls. Menus that fit keep their normal overflow, which Carolingian UI's layers menu relies on.
 * This file sets that class, adds the up/down arrows, shows them while the menu can scroll that way, and keeps the
 * selected control or tool in view after a render.
 */

const BODY_CLASS = "nft-toolbar-limitation";

/** The two scene controls menus. */
const MENU_SELECTOR = "#scene-controls-layers, #scene-controls-tools";

/** Pixels scrolled by one click on an arrow. */
const ARROW_STEP = 120;

/** @type {Map<string, number>} Scroll position by menu, kept across renders (a render replaces the menus) */
const scrollPositions = new Map();

/**
 * Key of a menu's scroll position: the tools menu shows another list for each control.
 * @param {HTMLElement} menu
 * @returns {string}
 */
function scrollKey(menu) {
    return (menu.id === "scene-controls-tools") ? `${menu.id}:${ui.controls?.control?.name ?? ""}` : menu.id;
}

/** Watches the menus' size (window resize, Players list expanded) to update the arrows. */
let resizeObserver = null;

let initialized = false;

/** @returns {boolean} */
function isEnabled() {
    try {
        return Boolean(getSetting("enableToolbarLimitation"));
    } catch {
        return false;
    }
}

/** @returns {HTMLElement[]} The scene controls menus currently in the document. */
function getMenus() {
    return Array.from(document.querySelectorAll(MENU_SELECTOR));
}

/**
 * Whether a menu's buttons are taller than the menu (measured the same with or without the scroll styles).
 * @param {HTMLElement} menu
 * @returns {boolean}
 */
function overflows(menu) {
    return menu.scrollHeight > menu.clientHeight + 1;
}

/**
 * The menu's arrows. They are children of `#scene-controls`, laid over the menu's top and bottom edge, so they take
 * no space in the menu (whose gap differs with Carolingian UI) and survive the menu being re-rendered.
 * @param {HTMLElement} menu
 * @param {boolean} [create=false]  Create them if missing
 * @returns {HTMLElement[]}  [up, down], or an empty array
 */
function getArrows(menu, create = false) {
    const root = menu.parentElement;
    if (!root) return [];
    const arrows = ["up", "down"].map(direction => {
        let arrow = root.querySelector(`:scope > .nft-toolbar-arrow-${direction}[data-menu="${menu.id}"]`);
        if (!arrow && create) {
            arrow = createArrow(menu.id, direction);
            root.append(arrow);
        }
        return arrow;
    });
    return arrows.every(Boolean) ? arrows : [];
}

/**
 * Mark a menu that doesn't fit, and place and show its arrows while it can scroll that way.
 * @param {HTMLElement} menu
 */
function updateArrowStates(menu) {
    const scrollable = overflows(menu);
    menu.classList.toggle("nft-toolbar-overflow", scrollable);
    const [up, down] = getArrows(menu);
    if (!up) return;
    for (const arrow of [up, down]) {
        arrow.style.left = `${menu.offsetLeft}px`;
        arrow.style.width = `${menu.offsetWidth}px`;
    }
    up.style.top = `${menu.offsetTop}px`;
    down.style.top = `${menu.offsetTop + menu.offsetHeight - down.offsetHeight}px`;
    up.classList.toggle("visible", scrollable && (menu.scrollTop > 4));
    down.classList.toggle("visible", scrollable && (menu.scrollTop + menu.clientHeight < menu.scrollHeight - 4));
}

/**
 * Create one arrow. It looks its menu up on click, since a render replaces the menu element.
 * @param {string} menuId
 * @param {"up"|"down"} direction
 * @returns {HTMLElement}
 */
function createArrow(menuId, direction) {
    const arrow = document.createElement("div");
    arrow.className = `nft-toolbar-arrow nft-toolbar-arrow-${direction}`;
    arrow.dataset.menu = menuId;
    arrow.innerHTML = `<i class="fa-solid fa-chevron-${direction}" inert></i>`;
    arrow.dataset.tooltip = game.i18n.localize(direction === "up" ? "NFT.ToolbarLimitation.ScrollUp" : "NFT.ToolbarLimitation.ScrollDown");
    arrow.addEventListener("click", event => {
        event.stopPropagation();
        document.getElementById(menuId)?.scrollBy({ top: direction === "up" ? -ARROW_STEP : ARROW_STEP, behavior: "smooth" });
    });
    return arrow;
}

/**
 * Set up a menu after a render: arrows, scroll position, and the selected button in view.
 * @param {HTMLElement} menu
 */
function prepareMenu(menu) {
    getArrows(menu, true);
    if (!menu.dataset.nftScrollBound) {
        menu.dataset.nftScrollBound = "true";
        menu.addEventListener("scroll", () => {
            scrollPositions.set(scrollKey(menu), menu.scrollTop);
            updateArrowStates(menu);
        }, { passive: true });
        // A fresh menu (each render replaces it): back to where the user had scrolled, once it can scroll
        updateArrowStates(menu);
        menu.scrollTop = scrollPositions.get(scrollKey(menu)) ?? 0;
    }

    updateArrowStates(menu);
    // The selected control or tool stays visible (toggles that are on don't count: they would pull the view around)
    const selected = menu.querySelector("button[aria-pressed=true]:not(.toggle)");
    if (selected && overflows(menu)) selected.scrollIntoView({ block: "nearest", inline: "nearest" });

    resizeObserver ??= new ResizeObserver(entries => {
        for (const entry of entries) updateArrowStates(entry.target);
    });
    resizeObserver.observe(menu);
}

/**
 * Remove a menu's arrows and scroll styles.
 * @param {HTMLElement} menu
 */
function resetMenu(menu) {
    for (const arrow of getArrows(menu)) arrow.remove();
    menu.classList.remove("nft-toolbar-overflow");
    menu.scrollTop = 0;
}

/**
 * Apply the setting: turn the scrollable layout on and add the arrows, or undo both.
 * Called on every Scene Controls render and when the setting changes.
 */
export function applyToolbarLimitation() {
    if (!isEnabled()) {
        resetToolbars();
        return;
    }
    document.body.classList.add(BODY_CLASS);
    // A render replaces the menu elements: watch only the current ones
    resizeObserver?.disconnect();
    const menus = getMenus();
    for (const menu of menus) prepareMenu(menu);
    debug(`Toolbar Limitation: ${menus.length} scene controls menu(s) fit to the available height`);
}

/** Turn the feature off for the current view. */
function resetToolbars() {
    const wasActive = document.body.classList.contains(BODY_CLASS);
    document.body.classList.remove(BODY_CLASS);
    resizeObserver?.disconnect();
    resizeObserver = null;
    scrollPositions.clear();
    for (const menu of getMenus()) resetMenu(menu);
    // Let core work out its columns again
    if (wasActive && ui.controls?.rendered) ui.controls.setPosition();
}

/** Register the render hook. Called once during `init`. */
export function initToolbarLimitation() {
    if (initialized) return;
    initialized = true;
    // Core replaces the menus' contents on each render, so the arrows are added again afterwards.
    Hooks.on("renderSceneControls", () => applyToolbarLimitation());
}
