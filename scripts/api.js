/**
 * Public API of Nik's Foundry Tweaks
 * ----------------------------------
 * Available as `game.modules.get("niks-foundry-tweaks").api` from `init` on, and handed to listeners of the
 * `niksTweaks.register` hook, which core calls once during its own `init`.
 *
 * System add-ons register at the top level of their main script (top-level code of every module runs before any
 * `init` hook, whatever the load order):
 *
 * ```js
 * Hooks.once("niksTweaks.register", (api) => {
 *     api.registerModule({ id: MODULE_ID, title: "Nik's DnD5e Tweaks", badge: "5e", docsUrl: "https://…#" });
 *     api.registerUnavailableWith({ midi: { label: "midi-qol", isActive: () => … } });
 *     api.registerSettings(MODULE_ID, schema);
 *     api.extend("contextMenuStyling", { deleteLabels: ["DND5E.ContextMenuActionDelete"] });
 * });
 * ```
 *
 * Settings themselves are still registered by the module that owns them (`game.settings.register`); the schema
 * only tells the dashboard how to show them.
 *
 * Feature extensions read by core (see each feature's file header):
 * - `contextMenuStyling`: `{ deleteLabels?, duplicateLabels?, violetLabels?: string[] (i18n keys, matched exactly against
 *   the entry's `label`) }` (`backgroundVars` is ignored since 14.24.0: the colors adapt in CSS)
 * - `hidePrivateGMRolls`: `{ isRoll?: (message) => boolean }`
 * - `autoAddTokensToCombat`: `{ skipToken?: (tokenDocument) => boolean }`
 * - `carolingianHarmony`: `{ combatantClass?: (combatant) => string|null }`
 * - `multiTokenStatus`: `{ skipStatus?: (statusId, event) => boolean, applyStatus?: ({ actor, statusId, active, overlay,
 *   event }) => any }` (`applyStatus` returns null/undefined/false to leave the actor to core's `toggleStatusEffect`;
 *   anything else, awaited if a Promise, means the add-on applied it; since 14.27.0, no API_VERSION change)
 * - `teleportTargeting`: `{ getTeleportInfo?: ({ sourceToken, source }) => { range?: number|null, itemName?: string } | null }`
 *   (range in scene units for teleports whose module doesn't tell it, e.g. BLFX; API_VERSION 3)
 *
 * Setting entries of a schema can use `list: true` with `choicePicker: { getGroups, mode?, normalize?, noun?, resetTitle? }`
 * to pick entries from known options (API_VERSION 2, see `settings-choice-picker.js`).
 * List settings store a comma-separated string with `type: "String"`, or an array of strings with `type: "Array"`
 * (since 14.32.0; entries may then contain commas, and Foundry converts a comma-separated string stored earlier into
 * an array when it reads the setting). Choice and status pickers return arrays on Apply either way.
 *
 * The dashboard shows one row per feature: a top-level setting, with its `parentKey` children and the personal
 * (client) settings linked to it by `pairedWith` folded underneath. A personal setting with neither a world setting
 * nor a personal parent is a feature of its own; `homeTab: "<tab id>"` names the tab it is listed in (default: the
 * first tab) (API_VERSION 5).
 *
 * `teleportTargeting.isActive()` / `teleportTargeting.pickDestination({ sourceToken, itemName?, range?, checkCollision?,
 * customImg?, customImgScale?, canPlace? })`: the teleport HUD and ghost preview as a destination picker. Resolves
 * `{ x, y, rotation, distance, center }`, null when cancelled, or undefined when it couldn't start (API_VERSION 3;
 * `canPlace(topLeft, { center, distance })` → true or a reason since 13; see `autoanimations-teleport-ui.js`).
 *
 * `tokenPicking.start({ sourceToken?, title, img?, hint?, cursorHint?, count?, noun?, range?, distinct?, mode?,
 * measure?, canPick?, prefer?, minimize?, cue?, initialPicks?, onPick?, onSkip?, skipLabel?, skipIcon? })`: a canvas
 * mode in which the user clicks tokens one after another (one per ray or dart of a spell), with the teleport banner,
 * range border, a cursor label, a targeting arrow and the likely targets marked. Returns a handle (`finished`,
 * `markPip`, `setStatus`, `end`) or null (API_VERSION 9; `cursorHint`, `prefer`, `minimize`, `cue` since 10,
 * `initialPicks` since 11, `onSkip`, `skipLabel`, `skipIcon` since 12; see `token-picking.js`).
 *
 * `syncCheck.check()` compares this client with the server, posts or clears the chat message and resolves
 * `{ status: "ok"|"drift"|"error", differences }`. `syncCheck.checkUsers(userIds?)` (GM) asks connected users to do
 * the same and resolves their status by user id (API_VERSION 4, see `sync-check.js`).
 *
 * `hideNpcHpNumbers.shouldHide(tokenDocument, kind)`: whether this client should not show a damage or healing effect
 * (`kind`: "damage" | "healing") on that token, per Hide NPC Damage & Healing Numbers (false for GMs, player-owned
 * tokens, or with the feature off). For system effects that reveal the same information as the numbers, such as
 * dnd5e's token ring flash (API_VERSION 6, see `hide-npc-hp-numbers.js`).
 *
 * `patchDeletedTokenRegionExit(behaviorType)`: the fix of "Region Effects on Deleted Tokens" for a system's own copy of
 * core's Apply Active Effect region behavior: its token-exit handler is skipped for deleted unlinked tokens. Returns
 * whether the handler is patched (API_VERSION 7, see `fix-region-effect-deleted-token.js`).
 *
 * `thumbnails.isActive()` / `thumbnails.createObserver({ root?, rootMargin? })`: Image Thumbnails for an add-on's own
 * lists. The observer's `observe(images)` swaps each image for a cached thumbnail as it scrolls into view (call it before
 * the images are attached, or while they are lazy and off screen); `disconnect()` when the list is rendered again or
 * closed. `observe` does nothing while the feature is off (API_VERSION 8, see `file-picker-thumbnails.js`).
 *
 * `duplicateTokens.askAndCreate({ actors, create })`: the Duplicate Token Warning for a system's own way of placing tokens
 * by hand. Asks if one of the actors already has a token on the viewed scene, then runs `create` (async, returns the
 * created TokenDocuments) and removes the replaced tokens. Resolves what `create` returned, or [] when cancelled; just
 * runs `create` while the feature is off (API_VERSION 14, see `duplicate-token-warning.js`).
 *
 * Bump `API_VERSION` when something here changes in a way add-ons must know about.
 *
 * @introduced v14.0.0
 * @updated v14.7.0 (API_VERSION 2: `choicePicker` setting option)
 * @updated v14.9.0 (API_VERSION 3: `teleportTargeting` picker and extension)
 * @updated v14.17.0 (API_VERSION 4: `syncCheck`)
 * @updated v14.19.0 (API_VERSION 5: feature-first dashboard, `homeTab` setting option)
 * @updated v14.26.0 (API_VERSION 6: `hideNpcHpNumbers.shouldHide`)
 * @updated v14.29.0 (API_VERSION 7: `patchDeletedTokenRegionExit`)
 * @updated v14.31.0 (API_VERSION 8: `thumbnails`)
 * @updated v14.33.0 (API_VERSION 9: `tokenPicking`)
 * @updated v14.34.0 (API_VERSION 10: `tokenPicking.start` options `cursorHint`, `prefer`, `minimize`, `cue`)
 * @updated v14.35.0 (API_VERSION 11: `tokenPicking.start` option `initialPicks`)
 * @updated v14.36.0 (API_VERSION 12: `tokenPicking.start` options `onSkip`, `skipLabel`, `skipIcon`)
 * @updated v14.37.0 (API_VERSION 13: `teleportTargeting.pickDestination` option `canPlace`)
 * @updated v14.42.0 (API_VERSION 14: `duplicateTokens.askAndCreate`)
 */
import { createContext } from "./utils/create-context.js";
import { attachHudPositioning } from "./utils/hud-position-helper.js";
import {
    extend, getAllSettings, getExtensions, getModule, getTabs, registerModule, registerSettings,
    registerUnavailableWith, resolveSettingId
} from "./settings-registry.js";
import { NiksTweaksSettingsApp } from "./settings-app.js";
import { isTeleportTargetingActive, pickTeleportDestination } from "./features/canvas-tokens/autoanimations-teleport-ui.js";
import { checkSync, requestSyncCheck } from "./features/utilities/sync-check.js";
import { shouldHideHpNumber } from "./features/canvas-tokens/hide-npc-hp-numbers.js";
import { patchDeletedTokenRegionExit } from "./features/patches/fix-region-effect-deleted-token.js";
import { createThumbnailObserver, isThumbnailsActive } from "./features/ui-visuals/file-picker-thumbnails.js";
import { startTokenPicking } from "./features/canvas-tokens/token-picking.js";
import { askAndCreateTokens } from "./features/canvas-tokens/duplicate-token-warning.js";

/** Version of the add-on contract. */
export const API_VERSION = 14;

/**
 * Build the API object.
 * @returns {object}
 */
export function createApi() {
    return {
        API_VERSION,
        // Dashboard
        registerModule,
        registerSettings,
        registerUnavailableWith,
        openSettings: (key) => NiksTweaksSettingsApp.open({ key }),
        // The dashboard class, for an add-on's own `registerMenu(…, { type: api.SettingsApp })` button
        SettingsApp: NiksTweaksSettingsApp,
        getModule,
        getTabs,
        getAllSettings,
        resolveSettingId,
        // Feature extensions
        extend,
        getExtensions,
        // Shared helpers
        createContext,
        attachHudPositioning,
        // Teleport destination picker (Enhanced Teleport Targeting UI)
        teleportTargeting: {
            isActive: isTeleportTargetingActive,
            pickDestination: pickTeleportDestination
        },
        // Click tokens one after another (Token Picking)
        tokenPicking: {
            start: (options) => startTokenPicking(options)
        },
        // Duplicate Token Warning, for a system's own way of placing tokens by hand
        duplicateTokens: {
            askAndCreate: (options) => askAndCreateTokens(options)
        },
        // Sync Check
        syncCheck: {
            check: () => checkSync(),
            checkUsers: (userIds) => requestSyncCheck(userIds)
        },
        // Hide NPC Damage & Healing Numbers
        hideNpcHpNumbers: {
            shouldHide: (tokenDocument, kind) => shouldHideHpNumber(tokenDocument, kind)
        },
        // Region Effects on Deleted Tokens, for a system's copy of the Apply Active Effect behavior
        patchDeletedTokenRegionExit,
        // Image Thumbnails, for an add-on's own image lists
        thumbnails: {
            isActive: isThumbnailsActive,
            createObserver: (options) => createThumbnailObserver(options)
        }
    };
}
