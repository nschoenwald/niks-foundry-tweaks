/**
 * Feature: Duplicate Token Warning
 * Description: Asks before a player character, or an NPC whose token is linked to its actor, gets a second token on the
 * same scene: keep the new token (the existing one is removed), keep both, or cancel.
 *
 * Only tokens a user places by hand ask: an actor dropped on the canvas (`TokenLayer#_onDropActorData`) and pasted
 * tokens (`TokenLayer#pasteObjects`). Tokens created by code (summons, teleports, other modules, adventure imports) and
 * undoing a deletion create tokens directly and never ask. The question comes before Foundry's own method runs, not in
 * `preCreateToken`: hooks can't wait for an answer, and this way Cancel leaves nothing to clean up (a cut token stays
 * in the clipboard) and the creation data and options are Foundry's own.
 *
 * Keep New creates first and deletes afterwards, so a failed creation never costs the existing token. The deletion names
 * the new token as the replacement, which makes Foundry move the combatant over with its initiative.
 *
 * System add-ons can ask for their own ways of placing tokens by hand with `api.duplicateTokens.askAndCreate` (Nik's
 * DnD5e Tweaks: D&D 5e's Place Members button).
 *
 * @introduced v14.42.0
 */
import { MODULE_ID, debug, isFeatureActive } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";

/**
 * @typedef {object} Conflict
 * @property {string} actorId
 * @property {string} name             The actor's name
 * @property {TokenDocument[]} tokens  Its tokens on the scene that this user may know about
 */

/* -------------------------------------------- */
/*  Finding existing tokens                     */
/* -------------------------------------------- */

/**
 * Whether the actor is a player character: assigned to a player, or of the type "character", the name most systems use.
 * Such an actor counts even when its token isn't linked.
 * @param {Actor} actor
 * @returns {boolean}
 */
function isPlayerCharacter(actor) {
    return (actor.type === "character") || game.users.some(u => !u.isGM && (u.character?.id === actor.id));
}

/**
 * The tokens an actor already has on the scene, if a new one should ask.
 * @param {Scene} scene
 * @param {Actor|null} actor
 * @param {boolean} linked  Whether the new token is linked to the actor
 * @returns {Conflict|null}
 */
function findConflict(scene, actor, linked) {
    if (!actor) return null;
    const isCharacter = isPlayerCharacter(actor);
    if (!linked && !isCharacter) return null;
    const tokens = scene.tokens.filter(t => (t.actorId === actor.id)
        // An unlinked copy of an NPC is a creature of its own
        && (t.actorLink || isCharacter)
        // Players don't learn about tokens the GM has hidden
        && (game.user.isGM || !t.hidden));
    return tokens.length ? { actorId: actor.id, name: actor.name, tokens } : null;
}

/* -------------------------------------------- */
/*  Dialog                                      */
/* -------------------------------------------- */

/**
 * @param {Conflict[]} conflicts
 * @returns {Promise<"new"|"both"|null>}  Null for Cancel and for closing the dialog
 */
async function askWhatToKeep(conflicts) {
    const tokens = conflicts.flatMap(c => c.tokens);
    const canDelete = tokens.every(t => t.canUserModify(game.user, "delete"));
    const name = c => `<strong>${foundry.utils.escapeHTML(c.name)}</strong>`;

    const lines = [];
    if (conflicts.length > 1) {
        const names = conflicts.map(c => (c.tokens.length > 1) ? `${name(c)} (${c.tokens.length})` : name(c));
        const list = new Intl.ListFormat(game.i18n.lang, { type: "conjunction" }).format(names);
        lines.push(game.i18n.format("NFT.DuplicateToken.TextActors", { names: list }));
    } else {
        const key = (tokens.length > 1) ? "TextTokens" : "Text";
        lines.push(game.i18n.format(`NFT.DuplicateToken.${key}`, { name: name(conflicts[0]), count: tokens.length }));
    }
    if (!canDelete) lines.push(game.i18n.localize("NFT.DuplicateToken.NoPermission"));
    else {
        lines.push(game.i18n.localize(`NFT.DuplicateToken.${(tokens.length > 1) ? "HintTokens" : "Hint"}`));
        if (!game.user.isGM && tokens.some(isInCombat)) {
            lines.push(game.i18n.localize("NFT.DuplicateToken.LosesInitiative"));
        }
    }

    const choice = await foundry.applications.api.DialogV2.wait({
        window: { title: "NFT.DuplicateToken.Title", icon: "fa-solid fa-clone" },
        position: { width: 460 },
        modal: true,
        content: lines.map(line => `<p>${line}</p>`).join(""),
        buttons: [
            { action: "new", label: "NFT.DuplicateToken.KeepNew", icon: "fa-solid fa-arrows-rotate", disabled: !canDelete },
            { action: "both", label: "NFT.DuplicateToken.KeepBoth", icon: "fa-solid fa-clone" },
            { action: "cancel", label: "COMMON.Cancel", icon: "fa-solid fa-xmark", default: true }
        ]
    });
    return ["new", "both"].includes(choice) ? choice : null;
}

/* -------------------------------------------- */
/*  Placing and replacing                       */
/* -------------------------------------------- */

/**
 * Ask, then run Foundry's own creation and remove the replaced tokens.
 * @template T
 * @param {Scene} scene
 * @param {Conflict[]} conflicts
 * @param {() => Promise<T>} create  Foundry's method with its arguments
 * @param {T} cancelled              What to return when no token is placed
 * @returns {Promise<T>}
 */
async function askAndCreate(scene, conflicts, create, cancelled) {
    const level = canvas.level?.id;
    const choice = await askWhatToKeep(conflicts);
    if (!choice) return cancelled;

    // The GM can pull this user to another scene while the dialog is open. The position belongs to the old one.
    if ((canvas.scene !== scene) || (canvas.level?.id !== level)) {
        ui.notifications.warn("NFT.DuplicateToken.SceneChanged", { localize: true });
        return cancelled;
    }
    if (choice === "both") return create();

    // Tell Auto-Add Tokens to Combat (on the active GM's client) which tokens are about to hand over their combatant
    const markReplaced = (tokenDoc, data, options) => {
        const conflict = conflicts.find(c => c.actorId === tokenDoc.actorId);
        if (!conflict || (tokenDoc.parent !== scene)) return;
        const replaced = options[MODULE_ID]?.replacedTokens ?? [];
        options[MODULE_ID] = { ...options[MODULE_ID], replacedTokens: [...replaced, ...conflict.tokens.map(t => t.id)] };
    };
    const hookId = game.user.isGM ? Hooks.on("preCreateToken", markReplaced) : null;
    let result;
    try {
        result = await create();
    } finally {
        if (hookId !== null) Hooks.off("preCreateToken", hookId);
    }
    await removeReplaced(scene, conflicts, [result].flat());
    return result;
}

/**
 * Remove the existing tokens of every actor that really got a new one.
 * @param {Scene} scene
 * @param {Conflict[]} conflicts
 * @param {Array<TokenDocument|*>} created  What Foundry's method returned
 */
async function removeReplaced(scene, conflicts, created) {
    const ids = [];
    const replacements = {};
    for (const { actorId, tokens } of conflicts) {
        const newToken = created.find(t => (t?.actorId === actorId) && scene.tokens.has(t.id));
        if (!newToken) continue; // not created, e.g. prevented by another module: the existing token stays
        const remaining = tokens.filter(t => scene.tokens.has(t.id));
        ids.push(...remaining.map(t => t.id));
        for (const id of findCombatHandovers(scene, remaining, newToken)) replacements[id] = newToken.uuid;
    }
    if (!ids.length) return;
    debug("Duplicate Token Warning | Removing replaced tokens", ids, replacements);
    try {
        await scene.deleteEmbeddedDocuments("Token", ids, { replacements });
    } catch (err) {
        console.error(`${MODULE_ID} | Duplicate Token Warning: could not remove the existing token:`, err);
        ui.notifications.error("NFT.DuplicateToken.RemoveFailed", { localize: true });
    }
}

/**
 * Whether a token is in any combat.
 * @param {TokenDocument} token
 * @returns {boolean}
 */
function isInCombat(token) {
    return game.combats.some(combat => isCombatantToken(combat, token));
}

/** Whether the combat has a combatant of this token. */
function isCombatantToken(combat, token) {
    return combat.combatants.some(c => (c.tokenId === token.id) && (c.sceneId === token.parent.id));
}

/**
 * Which of the removed tokens pass their combatant on to the new token. Not more than one per combat, or the actor would
 * be in it twice. Foundry removes the combatants of the others. Only GMs may change a combatant's token.
 * @param {Scene} scene
 * @param {TokenDocument[]} tokens
 * @param {TokenDocument} newToken
 * @returns {string[]}  Token ids
 */
function findCombatHandovers(scene, tokens, newToken) {
    if (!game.user.isGM) return [];
    const ids = [];
    const covered = new Set(game.combats.filter(combat => isCombatantToken(combat, newToken)));
    for (const token of tokens) {
        const combats = game.combats.filter(combat => isCombatantToken(combat, token));
        if (!combats.length || combats.some(combat => covered.has(combat))) continue;
        ids.push(token.id);
        combats.forEach(combat => covered.add(combat));
    }
    return ids;
}

/* -------------------------------------------- */
/*  API for system add-ons                      */
/* -------------------------------------------- */

/**
 * Place tokens of these actors on the viewed scene, asking first if one of them already has a token there. Without such
 * an actor, or with the feature off, `create` runs right away.
 * @param {object} options
 * @param {Actor[]} options.actors                             World actors about to get a token
 * @param {() => Promise<TokenDocument[]>} options.create      Places the tokens and returns the ones created. May let
 *                                                             the user leave some out: their existing tokens stay.
 * @returns {Promise<TokenDocument[]>}                         Empty when cancelled
 */
export async function askAndCreateTokens({ actors, create }) {
    const scene = canvas.scene;
    if (!scene || !isFeatureActive("enableDuplicateTokenWarning", "clientEnableDuplicateTokenWarning")) return create();
    const conflicts = Array.from(new Set(actors), actor => findConflict(scene, actor, actor?.prototypeToken.actorLink))
        .filter(conflict => conflict);
    return conflicts.length ? askAndCreate(scene, conflicts, create, []) : create();
}

/* -------------------------------------------- */
/*  Patches                                     */
/* -------------------------------------------- */

/** Wrapper for `TokenLayer#_onDropActorData`. */
async function onDropActorData(wrapped, event, data, ...args) {
    const proceed = () => wrapped(event, data, ...args);
    if (!isFeatureActive("enableDuplicateTokenWarning", "clientEnableDuplicateTokenWarning")) return proceed();

    // Foundry refuses these drops itself
    const scene = canvas.scene;
    if (!game.user.can("TOKEN_CREATE") || !canvas.dimensions.rect.contains(data.x, data.y)) return proceed();

    // Actors from a compendium are imported as new actors, which have no tokens yet
    const actor = (data.data || !data.uuid) ? null : foundry.utils.fromUuidSync(data.uuid, { strict: false });
    if (!(actor instanceof Actor) || actor.inCompendium || !actor.isOwner) return proceed();

    const conflict = findConflict(scene, actor, actor.prototypeToken.actorLink);
    return conflict ? askAndCreate(scene, [conflict], proceed, false) : proceed();
}

/** Wrapper for `TokenLayer#pasteObjects`. */
async function onPasteObjects(wrapped, position, ...args) {
    const proceed = () => wrapped(position, ...args);
    if (!isFeatureActive("enableDuplicateTokenWarning", "clientEnableDuplicateTokenWarning")) return proceed();

    // Nothing to paste, or Foundry refuses itself
    const { objects, cut } = this.clipboard;
    if (!objects.length || (game.paused && !game.user.isGM)) return proceed();
    if (cut && objects.some(o => o.document.locked)) return proceed();

    // Cut and paste on the same scene only moves the tokens
    const scene = canvas.scene;
    if (cut && (objects[0].document.parent === scene)) return proceed();

    const conflicts = new Map();
    for (const { document } of objects) {
        if (conflicts.has(document.actorId)) continue;
        const conflict = findConflict(scene, game.actors.get(document.actorId), document.actorLink);
        if (conflict) conflicts.set(conflict.actorId, conflict);
    }
    if (!conflicts.size) return proceed();

    // `canvas.mousePosition` is one live point, which follows the mouse to the dialog
    const target = { x: position.x, y: position.y };
    return askAndCreate(scene, [...conflicts.values()], () => wrapped(target, ...args), []);
}

export function initDuplicateTokenWarning() {
    patchMethod("foundry.canvas.layers.TokenLayer.prototype._onDropActorData", onDropActorData, "MIXED");
    patchMethod("foundry.canvas.layers.TokenLayer.prototype.pasteObjects", onPasteObjects, "MIXED");
    debug("Duplicate Token Warning | Initialized");
}
