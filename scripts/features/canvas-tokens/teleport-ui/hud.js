/**
 * Enhanced Teleport Targeting UI: the floating banner (spell name, range, live distance, ESC / Cancel).
 * Part of the feature in `../autoanimations-teleport-ui.js`.
 *
 * @introduced v14.24.0 (split out of autoanimations-teleport-ui.js)
 * @updated v14.29.0 (Range badge text is translatable)
 */

/**
 * The scene's distance unit.
 * @returns {string}
 */
export function sceneUnit() {
    return canvas.scene?.grid?.units || "ft";
}

/**
 * The distance readout: "15 / 30 ft" with a range, "15 ft" without.
 * @param {number} distance
 * @param {number|null} range
 * @param {string} unit
 * @returns {string}
 */
export function formatDistance(distance, range, unit) {
    return (range == null) ? `${distance} ${unit}` : `${distance} / ${range} ${unit}`;
}

/**
 * The banner's subtitle.
 * @param {number|null} range
 * @returns {string}
 */
function subtitle(range) {
    return (range == null) ? "Choose destination" : `Choose destination (Max: ${range} ${sceneUnit()})`;
}

/**
 * Create the banner element.
 * @param {object} options
 * @param {string} options.itemName
 * @param {number|null} options.range
 * @param {() => void} options.onCancel  Called by the Cancel button
 * @returns {HTMLElement}
 */
export function createTeleportHud({ itemName, range, onCancel }) {
    const escape = foundry.utils.escapeHTML;
    const hud = document.createElement("div");
    hud.id = "nft-teleport-hud";
    hud.className = "nft-teleport-hud";

    hud.innerHTML = `
        <div class="nft-teleport-hud-content">
            <div class="nft-teleport-badge-icon" aria-hidden="true">
                <i class="fa-solid fa-person-walking-dashed-line-arrow-right"></i>
            </div>
            <div class="nft-teleport-info">
                <span class="nft-teleport-title">${escape(itemName ?? "")}</span>
                <span class="nft-teleport-subtitle">${escape(subtitle(range))}</span>
            </div>
            <div class="nft-teleport-divider" aria-hidden="true"></div>
            <div class="nft-teleport-status-badge in-range" id="nft-teleport-distance-badge">
                <i class="fa-solid fa-location-dot"></i>
                <span>${escape(formatDistance(0, range, sceneUnit()))}</span>
            </div>
            <div class="nft-teleport-divider" aria-hidden="true"></div>
            <div class="nft-teleport-actions">
                <kbd class="nft-teleport-kbd" title="Press Escape to cancel">ESC</kbd>
                <button type="button" class="nft-teleport-cancel-btn" title="Cancel Teleport">
                    <i class="fa-solid fa-xmark"></i>
                    <span>Cancel</span>
                </button>
            </div>
        </div>
    `;

    // Clicks on the banner never reach the canvas
    hud.addEventListener("pointerdown", event => event.stopPropagation());
    hud.querySelector(".nft-teleport-cancel-btn")?.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        onCancel?.();
    });
    return hud;
}

/**
 * Show a new range on the banner.
 * @param {HTMLElement} hud
 * @param {number|null} range
 */
export function setHudRange(hud, range) {
    const element = hud?.querySelector(".nft-teleport-subtitle");
    if (element) element.textContent = subtitle(range);
}

/**
 * Update the distance badge.
 * @param {HTMLElement} hud
 * @param {object} state
 * @param {number} state.distance
 * @param {number|null} state.range
 * @param {boolean} state.isValid
 * @param {boolean} state.inRange
 * @param {boolean} state.isBlocked
 * @param {string|null} [state.refusal]  Why an add-on's `canPlace` refused the spot (shown instead of "Path blocked")
 */
export function updateHudVisuals(hud, { distance, range, isValid, inRange, isBlocked, refusal = null }) {
    const badge = hud?.querySelector("#nft-teleport-distance-badge");
    if (!badge) return;
    const text = foundry.utils.escapeHTML(formatDistance(distance, range, sceneUnit()));
    if (isValid) {
        badge.className = "nft-teleport-status-badge in-range";
        badge.innerHTML = `<i class="fa-solid fa-location-dot"></i><span>${text}</span>`;
    } else if (!inRange) {
        badge.className = "nft-teleport-status-badge out-of-range";
        badge.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i><span>${game.i18n.format("NFT.Teleport.OutOfRange", { distance: text })}</span>`;
    } else if (isBlocked) {
        badge.className = "nft-teleport-status-badge blocked";
        const label = refusal ? foundry.utils.escapeHTML(refusal) : game.i18n.localize("NFT.Teleport.PathBlocked");
        badge.innerHTML = `<i class="fa-solid fa-ban"></i><span>${label}</span>`;
    }
}

/**
 * Fade the banner out and remove it.
 * @param {HTMLElement} hud
 */
export function removeHud(hud) {
    if (!hud?.parentNode) return;
    hud.classList.add("nft-teleport-fade-out");
    setTimeout(() => hud.remove(), 220);
}
