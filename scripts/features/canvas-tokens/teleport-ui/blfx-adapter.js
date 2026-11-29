/**
 * Enhanced Teleport Targeting UI: Boss Loot FX (BLFX, module "boss-loot-assets-premium").
 * Part of the feature in `../autoanimations-teleport-ui.js`.
 *
 * BLFX's teleport macros (Misty Step, Dimension Door, Void Blink, …) pick the destination with
 * `blfx.helpers.customCrosshair({ sourceToken, customImg, customImgScale, customCrosshairSquares })`, which resolves
 * `{ x, y, rotation, distance, center }` or `null` when cancelled. The wrapper runs our session instead and resolves the
 * same shape. BLFX has no range or wall check: the range comes from the `teleportTargeting` extension (or A-A's preset
 * on the same cast), otherwise the banner shows the distance only. Calls with `customCrosshairSquares` place an object
 * of a fixed size (Portal Daggers), not the caster: left to BLFX.
 *
 * A-A and BLFX on the same cast (e.g. A-A's "Misty Step" preset and BLFX's auto-rec both match): one session, BLFX's.
 *
 * @introduced v14.24.0 (split out of autoanimations-teleport-ui.js)
 */
import { debug, isFeatureActive } from "../../../context.js";
import { getExtensions } from "../../../settings-registry.js";
import { patchMethod } from "../../../utils/patch-helper.js";
import { getActiveSession, startTeleportSession } from "./session.js";
import { disarmAA, warnDoubleTeleport } from "./aa-adapter.js";

/**
 * Wrap BLFX's destination crosshair. BLFX's macros call `helpers.customCrosshair` on the same object it exposes as
 * `globalThis.blfx.helpers`, so wrapping the global property reaches every internal call.
 * @returns {boolean} Whether the wrapper was registered.
 */
export function initBLFXAdapter() {
    if (typeof globalThis.blfx?.helpers?.customCrosshair !== "function") {
        debug("BLFX crosshair helper not found, skipping BLFX Teleport UI support.");
        return false;
    }
    return patchMethod("blfx.helpers.customCrosshair", onBLFXCustomCrosshair, "MIXED");
}

/**
 * Range and name for a teleport whose module doesn't tell them, from the `teleportTargeting` extension. The first
 * extension returning a finite positive `range` wins.
 * @param {Token} sourceToken
 * @param {string} source  Which module asks ("blfx")
 * @returns {{range: number|null, itemName: string|null}}
 */
function getTeleportInfo(sourceToken, source) {
    const info = { range: null, itemName: null };
    for (const ext of getExtensions("teleportTargeting")) {
        try {
            const data = ext.getTeleportInfo?.({ sourceToken, source });
            if (!data) continue;
            if ((info.range == null) && Number.isFinite(data.range) && (data.range > 0)) info.range = data.range;
            if (!info.itemName && data.itemName) info.itemName = data.itemName;
        } catch (err) {
            console.warn(`Nik's Foundry Tweaks | teleportTargeting extension failed: ${err?.message || err}`);
        }
    }
    return info;
}

/**
 * Replacement for BLFX's `customCrosshair`. Falls back to BLFX's own crosshair when the feature is off, for fixed-size
 * object placements, or when the session can't start.
 * @param {Function} wrapped  BLFX's original helper
 * @param {object} [config]   BLFX's options ({ sourceToken, customImg, customImgScale, customCrosshairSquares })
 * @returns {Promise<{x: number, y: number, rotation: number, distance: number, center: {x: number, y: number}}|null>}
 */
async function onBLFXCustomCrosshair(wrapped, config, ...rest) {
    const { sourceToken, customImg, customImgScale = 1, customCrosshairSquares } = config ?? {};
    const canHandle = isFeatureActive("enableAutoanimationsTeleportUI", "clientEnableAutoanimationsTeleportUI")
        && (sourceToken instanceof foundry.canvas.placeables.Token)
        && (customCrosshairSquares === undefined)
        && (sourceToken.scene?.id === canvas.scene?.id)
        && (sourceToken.isOwner || game.user.isGM);
    if (!canHandle) return wrapped(config, ...rest);

    // A-A asked for a destination for the same token on this cast: BLFX takes over, A-A's range carries over
    const active = getActiveSession();
    const aaSession = ((active?.mode === "aa") && (active.sourceToken === sourceToken)) ? active : null;

    // BLFX doesn't pass the item to its crosshair: the system add-on tells range and name
    const info = getTeleportInfo(sourceToken, "blfx");
    const range = info.range ?? aaSession?.range ?? null;

    let resolveSession;
    const result = new Promise(resolve => { resolveSession = resolve; });
    const started = startTeleportSession({
        mode: "blfx",
        sourceToken,
        itemName: info.itemName || aaSession?.itemName || "Teleport",
        range,
        checkCollision: false,
        customImg,
        customImgScale,
        resolve: resolveSession
    });
    if (!started) return wrapped(config, ...rest);
    debug(`Started BLFX teleport destination session for "${sourceToken.name}" (range: ${range ?? "none"}).`);
    if (aaSession) {
        warnDoubleTeleport(sourceToken);
        disarmAA();
    }

    // Like BLFX: get the actor sheet out of the way while picking, and bring it back afterwards
    const sheet = sourceToken.actor?.sheet;
    const restoreSheet = !!(sheet?.rendered && !sheet.minimized);
    if (restoreSheet) await sheet.minimize?.();
    const placement = await result;
    if (restoreSheet) await sheet.maximize?.();
    return placement;
}
