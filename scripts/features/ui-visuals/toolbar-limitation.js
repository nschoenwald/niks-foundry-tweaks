/**
 * Feature: Toolbar Limitation
 * Description: Limits the maximum visible button count in scene controls toolbars and makes them scrollable when exceeding the configured button threshold.
 *
 * @introduced v14.0.0 (moved from Nik's DnD5e Tweaks, added there in v14.15.0)
 * @updated niks-dnd5e-tweaks v14.49.0 (Capped layout retries and debounced resize handling)
 * @updated niks-dnd5e-tweaks v14.57.0 (One render hook instead of two, observer disconnected while disabled, dropped pre-V13 selectors)
 * @updated v14.16.1 (Render hook and observer share one queued pass instead of measuring the toolbars twice per render)
 * @updated v14.21.1 (Scroll arrows keep updating after a toolbar was reset and limited again)
 * @updated v14.22.0 (arrow tooltips are translated)
 */
import { getSetting, debug } from "../../context.js";

let observer = null;

/** Whether a toolbar pass is already queued for this microtask checkpoint. */
let applyQueued = false;

/**
 * Queue one toolbar pass. A Scene Controls render triggers both the render hook and the MutationObserver;
 * both land here, so the toolbars are measured once per render instead of twice. Runs as a microtask,
 * i.e. still before the next paint.
 */
function scheduleToolbarLimitation() {
    if (applyQueued) return;
    applyQueued = true;
    queueMicrotask(() => {
        applyQueued = false;
        applyToolbarLimitation();
    });
}

/** Maximum number of animation frames to wait for a toolbar to be laid out before giving up. */
const MAX_LAYOUT_RETRIES = 10;

/**
 * Checks whether an element is or is inside a macro toolbar / hotbar.
 * @param {HTMLElement} element
 * @returns {boolean}
 */
export function isMacroToolbar(element) {
    if (!element) return false;

    // Check against ui.hotbar element if available
    if (ui.hotbar?.element && (ui.hotbar.element === element || ui.hotbar.element.contains(element))) {
        return true;
    }

    const macroSelector = [
        "#hotbar",
        "#hotbar-directory",
        "#macro-list",
        "#macro-directory",
        "#macro-bar",
        "#action-bar",
        ".hotbar",
        ".macro-list",
        ".macro-bar",
        ".macro-toolbar",
        "[data-appid='hotbar']",
        "[id*='hotbar']",
        "[id*='macro-bar']",
        "[id*='macro-toolbar']",
        "[class*='hotbar']",
        "[class*='macro-bar']",
        "[class*='macro-toolbar']"
    ].join(", ");

    try {
        if (element.matches?.(macroSelector) || element.closest?.(macroSelector)) {
            return true;
        }
    } catch (e) {
        // Safe fallback
    }

    return false;
}

/**
 * Finds all toolbar list containers in scene controls.
 * @returns {HTMLElement[]} List of toolbar container elements
 */
function getToolbarContainers() {
    const selector = [
        "#scene-controls menu",
        "#scene-controls ol",
        "#scene-controls ul",
        "#scene-controls-layers",
        "#scene-controls-tools",
        ".scene-control-layers",
        ".scene-control-tools",
        ".main-controls",
        ".sub-controls",
        ".control-tools"
    ].join(", ");

    const elements = Array.from(document.querySelectorAll(selector)).filter(el => !isMacroToolbar(el));

    // Fallback: search within root controls element if selector returned nothing
    if (elements.length === 0) {
        const root = ui.controls?.element;
        if (root && !isMacroToolbar(root)) {
            return Array.from(root.children).filter(child => child.children.length > 0 && !isMacroToolbar(child));
        }
    }

    return elements;
}

/**
 * Recalculates and applies toolbar button limitation to all scene control toolbars.
 */
export function applyToolbarLimitation() {
    if (!getSetting("enableToolbarLimitation")) {
        resetToolbars();
        return;
    }

    // Ignore the style and arrow changes made below; setupObserver() watches again at the end
    observer?.disconnect();

    // Clean up any macro toolbars if they were previously targeted
    const macroElements = document.querySelectorAll(".nft-scrollable-toolbar, #hotbar, #macro-list, .hotbar, .macro-bar, .macro-toolbar");
    for (const el of macroElements) {
        if (isMacroToolbar(el)) {
            resetSingleToolbar(el);
        }
    }

    const limit = getSetting("toolbarButtonLimit") || 20;
    const toolbars = getToolbarContainers();

    for (const toolbar of toolbars) {
        if (isMacroToolbar(toolbar)) {
            resetSingleToolbar(toolbar);
            continue;
        }

        // Collect visible button items inside this toolbar container (excluding indicator arrows)
        const buttons = Array.from(toolbar.children).filter(child => {
            if (child.classList.contains("nft-toolbar-arrow")) return false;
            const style = window.getComputedStyle(child);
            return style.display !== "none" && style.visibility !== "hidden";
        });

        if (buttons.length > limit) {
            updateSingleToolbar(toolbar, buttons, limit);
        } else {
            resetSingleToolbar(toolbar);
        }
    }

    setupObserver();
}

/**
 * Updates a single toolbar container to cap its height to `limit` buttons (with a partial 50% peek on the last item)
 * and enables scrolling with directional arrow indicators.
 */
function updateSingleToolbar(toolbar, buttons, limit, retries = 0) {
    // A re-render may have replaced this toolbar while a deferred retry was pending
    if (!toolbar?.isConnected) return;
    if (isMacroToolbar(toolbar) || !buttons || buttons.length <= limit) {
        resetSingleToolbar(toolbar);
        return;
    }

    const firstBtn = buttons[0];
    const prevBtn = limit >= 2 ? buttons[limit - 2] : buttons[0];
    const peekBtn = buttons[limit - 1]; // The limit-th button (index limit - 1)

    const firstRect = firstBtn.getBoundingClientRect();
    const prevRect = prevBtn.getBoundingClientRect();
    const peekRect = peekBtn.getBoundingClientRect();

    // Defer calculation if elements are not yet positioned in DOM layout.
    // Retries are capped so a hidden toolbar does not keep a per-frame loop alive;
    // the MutationObserver / render hooks re-apply the limitation once it is shown.
    if (firstRect.height === 0 || peekRect.height === 0) {
        if (retries < MAX_LAYOUT_RETRIES) {
            requestAnimationFrame(() => updateSingleToolbar(toolbar, buttons, limit, retries + 1));
        }
        return;
    }

    const computed = window.getComputedStyle(toolbar);
    const isHorizontal = computed.flexDirection === "row" || computed.flexDirection === "row-reverse";

    toolbar.classList.add("nft-scrollable-toolbar");

    if (isHorizontal) {
        const fullWidth = limit >= 2 ? Math.abs(prevRect.right - firstRect.left) : 0;
        const peekWidth = peekRect.width * 0.5;
        const paddingLeft = parseFloat(computed.paddingLeft) || 0;
        const paddingRight = parseFloat(computed.paddingRight) || 0;
        const maxW = Math.ceil(fullWidth + peekWidth + paddingLeft + paddingRight);

        toolbar.style.setProperty("max-width", `${maxW}px`, "important");
        toolbar.style.setProperty("overflow-x", "auto", "important");
        toolbar.style.setProperty("overflow-y", "hidden", "important");
        toolbar.style.setProperty("flex-wrap", "nowrap", "important");
        toolbar.style.removeProperty("max-height");
        toolbar.style.removeProperty("flex-direction");
    } else {
        // Calculate height up to previous button + 50% peek of the limit-th button
        const fullHeight = limit >= 2 ? Math.abs(prevRect.bottom - firstRect.top) : 0;
        const peekHeight = peekRect.height * 0.5;
        const paddingTop = parseFloat(computed.paddingTop) || 0;
        const paddingBottom = parseFloat(computed.paddingBottom) || 0;
        const maxH = Math.ceil(fullHeight + peekHeight + paddingTop + paddingBottom);

        toolbar.style.setProperty("max-height", `${maxH}px`, "important");
        toolbar.style.setProperty("overflow-y", "auto", "important");
        toolbar.style.setProperty("overflow-x", "hidden", "important");
        toolbar.style.setProperty("flex-direction", "column", "important");
        toolbar.style.setProperty("flex-wrap", "nowrap", "important");
        toolbar.style.removeProperty("max-width");
    }

    // Attach mini directional arrow indicators (top/bottom chevrons)
    attachArrowIndicators(toolbar);

    // Scroll active control or tool button into view if hidden
    const activeBtn = buttons.find(b => b.classList.contains("active") || b.getAttribute("aria-pressed") === "true" || b.classList.contains("selected"));
    if (activeBtn) {
        activeBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    debug(`Toolbar limited to ${limit} buttons with partial peek and arrows (Total: ${buttons.length})`);
}

/**
 * Show each scroll arrow only while the toolbar can scroll that way. Looks the arrows up each time: a reset
 * removes them and a later pass adds new ones, while the scroll listener stays bound to the toolbar.
 * @param {HTMLElement} toolbar
 */
function updateArrowStates(toolbar) {
    const topArrow = toolbar.querySelector(".nft-toolbar-arrow-up");
    const bottomArrow = toolbar.querySelector(".nft-toolbar-arrow-down");
    if (!topArrow || !bottomArrow) return;
    const canScrollUp = toolbar.scrollTop > 4;
    const canScrollDown = toolbar.scrollTop + toolbar.clientHeight < toolbar.scrollHeight - 4;

    topArrow.style.opacity = canScrollUp ? "1" : "0";
    topArrow.style.pointerEvents = canScrollUp ? "auto" : "none";

    bottomArrow.style.opacity = canScrollDown ? "1" : "0";
    bottomArrow.style.pointerEvents = canScrollDown ? "auto" : "none";
}

/**
 * Attaches or updates sticky directional arrow indicators (up/down chevrons) on a scrollable toolbar.
 */
function attachArrowIndicators(toolbar) {
    let topArrow = toolbar.querySelector(".nft-toolbar-arrow-up");
    let bottomArrow = toolbar.querySelector(".nft-toolbar-arrow-down");

    if (!topArrow) {
        topArrow = document.createElement("div");
        topArrow.className = "nft-toolbar-arrow nft-toolbar-arrow-up";
        topArrow.innerHTML = '<i class="fas fa-chevron-up"></i>';
        topArrow.dataset.tooltip = game.i18n.localize("NFT.ToolbarLimitation.ScrollUp");
        topArrow.addEventListener("click", (e) => {
            e.stopPropagation();
            toolbar.scrollBy({ top: -120, behavior: "smooth" });
        });
        toolbar.prepend(topArrow);
    }

    if (!bottomArrow) {
        bottomArrow = document.createElement("div");
        bottomArrow.className = "nft-toolbar-arrow nft-toolbar-arrow-down";
        bottomArrow.innerHTML = '<i class="fas fa-chevron-down"></i>';
        bottomArrow.dataset.tooltip = game.i18n.localize("NFT.ToolbarLimitation.ScrollDown");
        bottomArrow.addEventListener("click", (e) => {
            e.stopPropagation();
            toolbar.scrollBy({ top: 120, behavior: "smooth" });
        });
        toolbar.append(bottomArrow);
    }

    if (!toolbar.dataset.scrollBound) {
        toolbar.dataset.scrollBound = "true";
        toolbar.addEventListener("scroll", () => updateArrowStates(toolbar));
    }

    updateArrowStates(toolbar);
}

/**
 * Resets a single toolbar container to default unconstrained size and removes indicator arrows.
 */
function resetSingleToolbar(toolbar) {
    if (!toolbar) return;
    toolbar.style.removeProperty("max-height");
    toolbar.style.removeProperty("max-width");
    toolbar.style.removeProperty("overflow-y");
    toolbar.style.removeProperty("overflow-x");
    toolbar.style.removeProperty("flex-direction");
    toolbar.style.removeProperty("flex-wrap");
    toolbar.classList.remove("nft-scrollable-toolbar");

    const topArrow = toolbar.querySelector(".nft-toolbar-arrow-up");
    const bottomArrow = toolbar.querySelector(".nft-toolbar-arrow-down");
    if (topArrow) topArrow.remove();
    if (bottomArrow) bottomArrow.remove();
}

/**
 * Resets all toolbars in scene controls to default.
 */
export function resetToolbars() {
    // Nothing to watch while the feature is off; applyToolbarLimitation sets the observer up again
    observer?.disconnect();
    observer = null;
    const toolbars = getToolbarContainers();
    for (const toolbar of toolbars) {
        resetSingleToolbar(toolbar);
    }
    const macroElements = document.querySelectorAll(".nft-scrollable-toolbar, #hotbar, #macro-list, .hotbar, .macro-bar, .macro-toolbar");
    for (const el of macroElements) {
        if (isMacroToolbar(el)) {
            resetSingleToolbar(el);
        }
    }
}

/**
 * Watch the scene controls root container (again) to recalculate whenever sub-tools or active control layers
 * change dynamically. Called at the end of every pass, after the pass's own DOM changes.
 */
function setupObserver() {
    const root = ui.controls?.element;
    if (!root) return;
    observer ??= new MutationObserver(() => scheduleToolbarLimitation());
    observer.observe(root, { childList: true, subtree: true });
}

let initialized = false;

/**
 * Initializes the Toolbar Limitation feature hooks and listeners.
 */
export function initToolbarLimitation() {
    if (initialized) return;
    initialized = true;

    // Recalculate on Scene Controls render
    Hooks.on("renderSceneControls", () => scheduleToolbarLimitation());

    // Initial check when canvas/UI is ready
    Hooks.on("canvasReady", () => scheduleToolbarLimitation());

    // Recalculate layout on window resize, debounced so dragging the window edge
    // does not force a layout measurement on every resize event
    const onResize = foundry.utils.debounce(() => {
        if (getSetting("enableToolbarLimitation")) {
            applyToolbarLimitation();
        }
    }, 150);
    window.addEventListener("resize", onResize, { passive: true });
}
