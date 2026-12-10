/**
 * Feature: Enhanced Teleport Targeting UI
 * Description: A floating destination banner, a ghost token preview with distance and wall checks, and ESC
 * cancellation for Automated Animations teleport presets, Boss Loot FX (BLFX) teleports and add-ons (API).
 *
 * @introduced v14.0.0 (moved from Nik's DnD5e Tweaks, added there in v14.32.0)
 * @updated v14.6.1 (Range border shape follows the scene's grid: a square on square grids with 5/5/5 diagonals, a circle otherwise)
 * @updated v14.8.0 (BLFX: replaces BLFX's destination crosshair with the same HUD, ghost preview and ESC cancellation)
 * @updated v14.9.0 (Range and spell name for BLFX from the `teleportTargeting` extension; one session when A-A and BLFX
 *   both teleport on the same cast; `api.teleportTargeting.pickDestination` for add-ons)
 * @updated v14.9.1 (Range border for BLFX and API sessions, which have no A-A border: follows the grid's diagonal rule)
 * @updated v14.14.1 (Ghost preview is a clone of the token drawn by Foundry, so Dynamic Token Rings look right)
 * @updated v14.21.1 (A second teleport within 5 seconds keeps its click capture)
 * @updated v14.24.0 (split into `teleport-ui/`: session core, banner, ghost, range border, A-A and BLFX adapters)
 * @updated v14.37.0 (`pickDestination` option `canPlace`: the add-on refuses spots, with a reason; API_VERSION 13)
 *
 * Files (`teleport-ui/`):
 *   - `session.js`: the destination picking session (one at a time) and its modes ("aa", "blfx", "api").
 *   - `hud.js`, `ghost.js`, `range-border.js`: the banner, the ghost token preview, our range border.
 *   - `aa-adapter.js`: Automated Animations presets (captures A-A's anonymous stage click listener).
 *   - `blfx-adapter.js`: wraps `blfx.helpers.customCrosshair`.
 *
 * Extension `teleportTargeting` (read for BLFX sessions):
 *   `{ getTeleportInfo?: ({ sourceToken, source: "blfx" }) => { range?: number|null, itemName?: string } | null }`
 *   The first extension returning a finite `range` (in scene units) wins. Nik's DnD5e Tweaks reads it from the
 *   activity that was just used.
 */
import { debug, isFeatureActive } from "../../context.js";
import { cancelTeleport, cleanupSession, getActiveSession, startTeleportSession } from "./teleport-ui/session.js";
import { initAAAdapter } from "./teleport-ui/aa-adapter.js";
import { initBLFXAdapter } from "./teleport-ui/blfx-adapter.js";

export { cancelTeleport };

/**
 * Initialize the feature. Called once in `setup`.
 */
export function initAutoanimationsTeleportUI() {
    const hasAA = !!game.modules.get("autoanimations")?.active;
    const hasBLFX = initBLFXAdapter();
    if (hasAA) initAAAdapter();

    // A scene change or the caster's deletion ends the pick (also for API sessions)
    Hooks.on("canvasTearDown", () => {
        if (getActiveSession()) cleanupSession(true);
    });
    Hooks.on("deleteToken", tokenDoc => {
        if (getActiveSession()?.sourceToken?.id === tokenDoc.id) cleanupSession(true);
    });

    debug(`Initialized Teleport UI enhancement (Automated Animations: ${hasAA}, BLFX: ${hasBLFX}).`);
}

/**
 * Pick a teleport destination with the banner and ghost preview (public API: `api.teleportTargeting.pickDestination`).
 * Nik's DnD5e Tweaks uses it for dnd5e's Teleport activity.
 * @param {object} options
 * @param {Token} options.sourceToken            The token that teleports (must be on the viewed scene)
 * @param {string} [options.itemName="Teleport"] Banner title
 * @param {number|null} [options.range=null]     Maximum distance in scene units; null or Infinity for no limit
 * @param {boolean} [options.checkCollision=false] Mark spots behind walls as blocked
 * @param {string} [options.customImg]           Image shown as the preview instead of the token
 * @param {number} [options.customImgScale=1]
 * @param {Function} [options.canPlace]          `(topLeft, { center, distance }) => true | string`: a string refuses
 *   the spot and is shown on the banner (e.g. "Within 5 ft of a struck creature"). Since API_VERSION 13.
 * @returns {Promise<{x: number, y: number, rotation: number, distance: number, center: {x: number, y: number}}|null|undefined>}
 *   The destination (top-left `x`/`y` of the token), null when cancelled, undefined when the session couldn't start
 *   (feature off, token not on the viewed scene, or an error): fall back to your own placement then.
 */
export async function pickTeleportDestination({ sourceToken, itemName = "Teleport", range = null, checkCollision = false, customImg, customImgScale = 1, canPlace } = {}) {
    if (!isTeleportTargetingActive()) return undefined;
    if (!(sourceToken instanceof foundry.canvas.placeables.Token) || (sourceToken.scene?.id !== canvas.scene?.id)) return undefined;
    let resolveSession;
    const result = new Promise(resolve => { resolveSession = resolve; });
    const started = startTeleportSession({
        mode: "api",
        sourceToken,
        itemName,
        range: Number.isFinite(range) ? range : null,
        checkCollision,
        customImg,
        customImgScale,
        canPlace: (typeof canPlace === "function") ? canPlace : undefined,
        resolve: resolveSession
    });
    return started ? result : undefined;
}

/**
 * Whether the teleport UI is on for this user (public API: `api.teleportTargeting.isActive`).
 * @returns {boolean}
 */
export function isTeleportTargetingActive() {
    return isFeatureActive("enableAutoanimationsTeleportUI", "clientEnableAutoanimationsTeleportUI");
}
