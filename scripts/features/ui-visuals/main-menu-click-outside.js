/**
 * Feature: Close Main Menu by Clicking Outside
 * Description: A click anywhere outside the main menu (the one Escape opens) closes it.
 *
 * The menu is a modal `<dialog>`: clicks on the dimmed page around it (its backdrop) arrive at the dialog element
 * itself, so a click outside is one on the dialog with coordinates outside its box.
 *
 * @introduced v14.41.0
 */
import { getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

/** @type {WeakSet<HTMLElement>} Menu elements that already listen */
const _bound = new WeakSet();

/** @param {PointerEvent} event */
function onClick(event) {
    const menu = event.currentTarget;
    if ((event.target !== menu) || !menu.classList.contains("active")) return;
    const { left, right, top, bottom } = menu.getBoundingClientRect();
    if ((event.clientX >= left) && (event.clientX <= right) && (event.clientY >= top) && (event.clientY <= bottom)) return;
    if (!getSetting("enableMenuClickOutside") || getUnavailableWith("monksLittleDetails")?.isActive()) return;
    ui.menu.toggle();
}

export function initMenuClickOutside() {
    Hooks.on("renderMainMenu", (_app, element) => {
        if (_bound.has(element)) return;
        _bound.add(element);
        element.addEventListener("click", onClick);
    });
}
