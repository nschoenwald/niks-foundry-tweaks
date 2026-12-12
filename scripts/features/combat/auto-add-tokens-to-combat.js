/**
 * Feature: Auto-Add Tokens to Combat
 * Description: Automatically adds new tokens created or dragged to the canvas during an ongoing combat encounter into the active combat.
 *
 * @introduced v14.0.0 (moved from Nik's DnD5e Tweaks, added there in v14.16.0)
 * Extension `autoAddTokensToCombat` (system add-ons, see api.js): `skipToken(tokenDocument)` leaves a token out.
 *
 * @updated niks-dnd5e-tweaks v14.57.0 (Active GM check uses the V14 API)
 * @updated v14.0.0 (the summon check moved to Nik's DnD5e Tweaks as an extension)
 * @updated v14.21.1 (uses the combat of the token's own scene, not the one the GM is viewing)
 * @updated v14.22.0 (tokens placed together are added in one request per combat)
 * @updated v14.42.0 (a token that replaces another one takes over its combatant instead of getting a new one)
 */
import { MODULE_ID, getSetting, debug } from "../../context.js";
import { getExtensions } from "../../settings-registry.js";

/**
 * Auto-Add Tokens to Combat
 *
 * Adds tokens to the running combat of their scene when they are created or dragged to the canvas. Initiative is
 * not rolled: the new combatants wait for the GM like any other added combatant.
 *
 * Tokens created in one operation (a multi-token drop, a pasted group) fire `createToken` one by one in the same
 * task, so they are collected per combat and added with one `createEmbeddedDocuments` call.
 */

/** @type {Map<Combat, object[]>} Combatant data waiting to be added, per combat */
const _queued = new Map();

export function initAutoAddTokensToCombat() {
    Hooks.on("createToken", _onCreateToken);
    debug("Auto-Add Tokens to Combat | Initialized");
}

/**
 * Handler for createToken hook.
 * @param {TokenDocument} tokenDocument
 * @param {object} options
 * @param {string} userId
 */
function _onCreateToken(tokenDocument, options, userId) {
    try {
        if (!getSetting("enableAutoAddTokensToCombat")) return;

        // Primary GM check to ensure single client execution
        const activeGM = game.users.activeGM;
        if (!activeGM?.isSelf) return;

        // The combat of the scene the token was created on. `game.combat` is the combat of the scene this GM
        // views, which may be another one; a combat not linked to any scene takes tokens from every scene.
        const tokenScene = tokenDocument.parent;
        const combats = game.combats?.contents ?? [];
        const onScene = c => c.scene && tokenScene && (c.scene.id === tokenScene.id);
        const combat = combats.find(c => c.active && onScene(c))
            ?? combats.find(c => c.started && onScene(c))
            ?? ((game.combat && !game.combat.scene) ? game.combat : null);
        if (!combat) return;

        // Prevent duplicate combatants if token is already in combat
        const existingCombatant = combat.combatants.some(c => c.tokenId === tokenDocument.id);
        if (existingCombatant) return;

        // Duplicate Token Warning, "Keep New": the combatant of the replaced token moves to this one
        const replaced = options[MODULE_ID]?.replacedTokens;
        if (replaced?.length && combat.combatants.some(c => replaced.includes(c.tokenId))) return;

        // Skip tokens an add-on handles itself (e.g. dnd5e summons)
        if (_isSkippedToken(tokenDocument)) {
            debug(`Auto-Add Tokens to Combat | Skipping token "${tokenDocument.name}" (${tokenDocument.id}), left out by an add-on.`);
            return;
        }

        debug(`Auto-adding token "${tokenDocument.name}" (${tokenDocument.id}) to combat ${combat.id}.`);

        _queueCombatant(combat, {
            tokenId: tokenDocument.id,
            sceneId: tokenScene?.id,
            actorId: tokenDocument.actorId,
            hidden: tokenDocument.hidden
        });
    } catch (err) {
        console.error(`${MODULE_ID} | Error in createToken hook for Auto-Add Tokens to Combat:`, err);
    }
}

/**
 * Add a combatant with the others created in this task.
 * @param {Combat} combat
 * @param {object} data  Combatant data
 */
function _queueCombatant(combat, data) {
    let list = _queued.get(combat);
    if (!list) {
        _queued.set(combat, list = []);
        queueMicrotask(() => _flush(combat));
    }
    list.push(data);
}

/**
 * Create the queued combatants of one combat in one request.
 * @param {Combat} combat
 */
async function _flush(combat) {
    const list = _queued.get(combat) ?? [];
    _queued.delete(combat);
    const data = list.filter(d => !combat.combatants.some(c => c.tokenId === d.tokenId));
    if (!data.length || !game.combats.has(combat.id)) return;
    try {
        await combat.createEmbeddedDocuments("Combatant", data);
    } catch (err) {
        console.error(`${MODULE_ID} | Failed to auto-add tokens to combat:`, err);
    }
}

/**
 * Whether an add-on wants this token left out (e.g. dnd5e summons, which get their own handling).
 * @param {TokenDocument} tokenDocument
 * @returns {boolean}
 */
function _isSkippedToken(tokenDocument) {
    return getExtensions("autoAddTokensToCombat").some(ext => {
        try {
            return (typeof ext.skipToken === "function") && Boolean(ext.skipToken(tokenDocument));
        } catch (err) {
            debug("Auto-Add Tokens to Combat: extension skipToken failed", err);
            return false;
        }
    });
}

