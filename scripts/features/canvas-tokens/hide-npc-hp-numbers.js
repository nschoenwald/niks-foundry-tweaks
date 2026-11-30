/**
 * Feature: Hide NPC Damage & Healing Numbers
 * Description: Players don't see the scrolling damage and healing numbers over tokens that no player owns. GMs still
 * see them.
 *
 * Three sources are covered:
 *   1. Core scrolling text (`InterfaceCanvasGroup#createScrollingText`), which systems such as dnd5e use for HP changes.
 *      Only signed numbers ("-5", "−5", "+3") over a token without a player owner are dropped; other text (status
 *      effects, region messages) is untouched.
 *   2. RPG Damage Numbers (`damage-numbers`), which draws its own numbers (`DamageNumber`, from its dnd5e
 *      `applyDamage` hook, or in place of core's scrolling text). Its class isn't global, so it is imported from the
 *      module's own file; the browser returns the instance that module already loaded.
 *   3. System effects with the same information, through `api.hideNpcHpNumbers.shouldHide(tokenDocument, kind)`
 *      (API_VERSION 6). Nik's DnD5e Tweaks uses it to stop the damage and healing flash of dynamic token rings.
 *
 * Based on the NPC scrolling text options of Cautious Gamemaster's Pack by Shoyu Vanilla and Alan Davies (MIT
 * license, https://github.com/cs96and/FoundryVTT-CGMP).
 *
 * @introduced v14.26.0
 */
import { getSetting, debug } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";
import { patchMethod } from "../../utils/patch-helper.js";

/** A signed whole number, as scrolling HP text shows it (dnd5e uses U+2212 MINUS SIGN). */
const SIGNED_NUMBER = /^([+\-−])\d+$/;

/** RPG Damage Numbers' color for healing (its `DamageNumbers.colors.healing`, not exported). */
const DAMAGE_NUMBERS_HEALING_COLOR = "0x09ff00";

/** Where RPG Damage Numbers defines its `DamageNumber` class. */
const DAMAGE_NUMBERS_FILE = "modules/damage-numbers/scripts/DamageNumbers.js";

/**
 * Whether players should not see a number of this kind over this token.
 * @param {TokenDocument} tokenDocument
 * @param {"damage"|"healing"} kind
 * @returns {boolean}
 */
export function shouldHideHpNumber(tokenDocument, kind) {
    if (!tokenDocument || game.user.isGM) return false;
    if (getUnavailableWith("cgmp")?.isActive()) return false;
    if (!getSetting("enableHideNpcHpNumbers")) return false;
    const mode = getSetting("hideNpcHpNumbersMode");
    if ((mode !== "both") && (mode !== kind)) return false;
    const owned = tokenDocument.actor ? tokenDocument.actor.hasPlayerOwner : tokenDocument.hasPlayerOwner;
    return !owned;
}

/**
 * The kind of a scrolling text, or null when it isn't a signed number.
 * @param {*} content
 * @returns {"damage"|"healing"|null}
 */
function classifyText(content) {
    const match = String(content ?? "").trim().match(SIGNED_NUMBER);
    if (!match) return null;
    return (match[1] === "+") ? "healing" : "damage";
}

/**
 * Core scrolling text: find the tokens centered on the text's origin, as systems place HP text at `token.center`.
 * @param {Point} origin
 * @param {string} content
 * @returns {boolean}
 */
function shouldHideScrollingText(origin, content) {
    if (game.user.isGM || !origin) return false;
    const kind = classifyText(content);
    if (!kind) return false;
    return canvas.tokens.placeables.some(t => {
        const center = t.center;
        return (center.x === origin.x) && (center.y === origin.y) && shouldHideHpNumber(t.document, kind);
    });
}

/**
 * RPG Damage Numbers: whether one of its numbers should be hidden.
 * @param {object} damageNumber  A `DamageNumber` instance (`token`, `text`, `color`).
 * @returns {boolean}
 */
function shouldHideDamageNumber(damageNumber) {
    if (game.user.isGM) return false;
    const tokenDocument = damageNumber.token?.document;
    if (!tokenDocument) return false;
    // Text numbers stand in for core scrolling text (signed); other text comes from its API (e.g. "Miss").
    const kind = (damageNumber.text != null)
        ? classifyText(damageNumber.text)
        : (String(damageNumber.color) === DAMAGE_NUMBERS_HEALING_COLOR ? "healing" : "damage");
    return Boolean(kind) && shouldHideHpNumber(tokenDocument, kind);
}

/**
 * Wrap `DamageNumber#animate` of RPG Damage Numbers. Its sprite is only added to the canvas in `animate`, so a
 * hidden number is destroyed there before it is drawn. Patched directly: the class has no global path for libWrapper.
 */
async function patchDamageNumbers() {
    if (!game.modules.get("damage-numbers")?.active) return;
    let DamageNumber;
    try {
        ({ DamageNumber } = await import(foundry.utils.getRoute(DAMAGE_NUMBERS_FILE)));
    } catch (err) {
        debug("Hide NPC HP Numbers: could not load RPG Damage Numbers", err);
        return;
    }
    const proto = DamageNumber?.prototype;
    if (typeof proto?.animate !== "function" || proto.animate._nftWrapped) return;

    const original = proto.animate;
    const animate = function (...args) {
        if (shouldHideDamageNumber(this)) {
            this.sprite?.destroy();
            return Promise.resolve();
        }
        return original.apply(this, args);
    };
    animate._nftWrapped = true;
    proto.animate = animate;
    debug("Hide NPC HP Numbers: patched RPG Damage Numbers");
}

/**
 * Patch core scrolling text, and RPG Damage Numbers once every module has loaded. The setting is read on each
 * number, so changes apply without a reload.
 */
export function initHideNpcHpNumbers() {
    patchMethod(
        "foundry.canvas.groups.InterfaceCanvasGroup.prototype.createScrollingText",
        function (wrapped, origin, content, ...args) {
            if (shouldHideScrollingText(origin, content)) return Promise.resolve(null);
            return wrapped(origin, content, ...args);
        },
        "MIXED"
    );
    Hooks.once("ready", () => patchDamageNumbers());
}
