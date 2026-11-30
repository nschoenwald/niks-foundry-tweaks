/**
 * Feature: Disable Token Ring Flashes
 * Description: Personal setting. Dynamic token rings no longer flash on your screen (damage, healing, targeting or any
 * other flash a system or module triggers). For a softer flash instead of none, Foundry's own Photosensitive Mode
 * (Configure Settings → Core) slows the flashes down.
 *
 * Based on "Disable flashing of Dynamic Token Rings" of Cautious Gamemaster's Pack by Shoyu Vanilla and Alan Davies
 * (MIT license, https://github.com/cs96and/FoundryVTT-CGMP). A personal setting here instead of a world setting.
 *
 * @introduced v14.26.0
 */
import { getSetting } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";

/**
 * Wrap `TokenRing#flashColor`. The setting is read on each flash, so changes apply without a reload.
 */
export function initDisableTokenRingFlash() {
    patchMethod(
        "foundry.canvas.placeables.tokens.TokenRing.prototype.flashColor",
        function (wrapped, ...args) {
            if (getSetting("clientDisableTokenRingFlash")) return Promise.resolve();
            return wrapped(...args);
        },
        "MIXED"
    );
}
