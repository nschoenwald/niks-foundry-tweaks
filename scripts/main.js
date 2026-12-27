/**
 * Nik's Foundry Tweaks: entry point.
 *
 * Registers the settings, the dashboard and the public API in `init`, starts the features in `setup` / `ready`,
 * and copies settings over from Nik's DnD5e Tweaks once (see migration.js).
 *
 * Feature files import their helpers from `context.js`, never from this file.
 *
 * @introduced v14.0.0
 * @updated v14.29.0 (settings registered from the schema; socket router; migration runs last in `ready`)
 * @updated v14.30.1 (docs links open the docs site)
 * @updated v14.41.0 (features that replace Monk's Little Details and Monk's Combat Details)
 * @updated v14.48.0 (Dice So Nice patch)
 */

// Interface
import { initSceneNavName } from "./features/ui-visuals/scene-nav-name.js";
import { enableSidebarNameWrap } from "./features/ui-visuals/sidebar-name-wrap.js";
import { updateClearSceneToggles } from "./features/ui-visuals/clear-scene-toggles.js";
import { initSheetPopoutButton } from "./features/ui-visuals/sheet-popout-button.js";
import { initActorDispositionColors } from "./features/ui-visuals/actor-disposition-colors.js";
import { initToolbarLimitation } from "./features/ui-visuals/toolbar-limitation.js";
import { initCarolingianHarmony } from "./features/ui-visuals/carolingian-harmony.js";
import { updateReadableTextSize } from "./features/ui-visuals/readable-text-size.js";
import { initCleanSheetTitles } from "./features/ui-visuals/clean-sheet-titles.js";
import { initContextMenuStyling } from "./features/ui-visuals/context-menu-styling.js";
import { initHidePrivateGMRolls } from "./features/ui-visuals/hide-private-gm-rolls.js";
import { initChatScrollFix } from "./features/ui-visuals/chat-scroll-fix.js";
import { initTypingIndicator } from "./features/ui-visuals/typing-indicator.js";
import { initUnreadTabMarks } from "./features/ui-visuals/unread-tab-marks.js";
import { initFullTimestamps } from "./features/ui-visuals/full-timestamps.js";
import { initFolderIndentation } from "./features/ui-visuals/folder-indentation.js";
import { initOwnershipMarkers } from "./features/ui-visuals/ownership-markers.js";
import { initSceneNavigationMarkers } from "./features/ui-visuals/scene-navigation-markers.js";
import { initOfflinePlayerColors } from "./features/ui-visuals/offline-player-colors.js";
import { initMenuClickOutside } from "./features/ui-visuals/main-menu-click-outside.js";
import { initPausedBorder } from "./features/ui-visuals/paused-border.js";
import { initImageColorPalette } from "./features/ui-visuals/image-color-palette.js";
import { initMacroEditor, SIZE_SETTING as MACRO_EDITOR_SIZE } from "./features/ui-visuals/macro-editor.js";
import { initRememberWindows, WINDOWS_SETTING } from "./features/ui-visuals/remember-windows.js";

// Canvas and combat
import { initClearTargets } from "./features/canvas-tokens/clear-targets.js";
import { initDisableUndergroundTokenHiding } from "./features/canvas-tokens/disable-underground-token-hiding.js";
import { initAutoanimationsTeleportUI } from "./features/canvas-tokens/autoanimations-teleport-ui.js";
import { initTokenPicking } from "./features/canvas-tokens/token-picking.js";
import { initInstantElevationSteps } from "./features/canvas-tokens/instant-elevation-steps.js";
import { initTemplateFadeDuringAnimations } from "./features/canvas-tokens/template-fade-during-animations.js";
import { initShowRegionsWithoutAnimations } from "./features/canvas-tokens/show-regions-without-animations.js";
import { initSharedTemplatePreviews } from "./features/canvas-tokens/shared-template-previews.js";
import { initBlfxAnimationOpacity } from "./features/canvas-tokens/blfx-animation-opacity.js";
import { initHideNpcHpNumbers } from "./features/canvas-tokens/hide-npc-hp-numbers.js";
import { initMultiTokenHud } from "./features/canvas-tokens/multi-token-hud.js";
import { initDuplicateTokenWarning } from "./features/canvas-tokens/duplicate-token-warning.js";
import { initTokenHudSize } from "./features/canvas-tokens/token-hud-size.js";
import { initWildcardImagePicker } from "./features/canvas-tokens/wildcard-image-picker.js";
import { initMovementActionText } from "./features/canvas-tokens/movement-action-text.js";
import { initRevealObservableTokens } from "./features/canvas-tokens/reveal-observable-tokens.js";
import { initAutoAddTokensToCombat } from "./features/combat/auto-add-tokens-to-combat.js";
import { initStartCombatCheck } from "./features/combat/start-combat-check.js";
import { initConfirmCombatantRemoval } from "./features/combat/confirm-combatant-removal.js";
import { initTrackerOrder } from "./features/combat/tracker-order.js";
import { initCombatTabSwitch } from "./features/combat/combat-tab-switch.js";
import { initCombatPopout, POSITION_SETTING as COMBAT_POPOUT_POSITION } from "./features/combat/combat-popout.js";
import { initTurnTargets } from "./features/combat/turn-targets.js";
import { initTurnFocus } from "./features/combat/turn-focus.js";
import { initRoundMarkers } from "./features/combat/round-markers.js";
import { initHideEnemiesInTracker } from "./features/combat/hide-enemies-in-tracker.js";

// Utilities and patches
import { initAutoUnpauseOnLogin } from "./features/utilities/auto-unpause-on-login.js";
import { initSpeakerModes } from "./features/utilities/speaker-modes.js";
import { initHiddenTokenMessages } from "./features/utilities/hidden-token-messages.js";
import { initFolderCopyMove } from "./features/ui-visuals/folder-copy-move.js";
import { initSceneThumbnailEditor } from "./features/ui-visuals/scene-thumbnail-editor.js";
import { initExpandFoldersForPlayers } from "./features/ui-visuals/expand-folders-for-players.js";
import { initCompactFilePicker, STATE_SETTING as COMPACT_FILE_PICKER_STATE } from "./features/ui-visuals/compact-file-picker.js";
import { initFilePickerThumbnails } from "./features/ui-visuals/file-picker-thumbnails.js";
import { initDelayedDisconnectWarning } from "./features/utilities/delayed-disconnect-warning.js";
import { initSyncCheck, initSyncCheckHooks } from "./features/utilities/sync-check.js";
import { initFixPlaceablesSidebarTab } from "./features/patches/fix-placeables-sidebar-tab.js";
import { initFixFilePickerCurrentFile } from "./features/patches/fix-file-picker-current-file.js";
import { initFixRegionEffectDeletedToken } from "./features/patches/fix-region-effect-deleted-token.js";
import { initFixUnlinkedTokenDelta } from "./features/patches/fix-unlinked-token-delta.js";
import { initFixTurnMarkerLayering } from "./features/patches/fix-turn-marker-layering.js";
import { initFixLastCombatantRemoval } from "./features/patches/fix-last-combatant-removal.js";
import { initGenerateThumbnailVisibility } from "./features/patches/generate-thumbnail-visibility.js";
import { initDiceSoNiceFixes } from "./features/patches/dice-so-nice.js";

// Dashboard, API, migration
import { MODULE_ID, log } from "./context.js";
import { NiksTweaksSettingsApp, refreshSettingsMenuBadge } from "./settings-app.js";
import { registerModule, registerSettings, registerUnavailableWith } from "./settings-registry.js";
import { getSettingsSchema } from "./settings-schema.js";
import { registerSettings as registerAllSettings } from "./settings-registration.js";
import { createApi } from "./api.js";
import { initSocketRouter } from "./utils/socket-router.js";
import { SOURCE_MODULE_ID, migrateClientSettings, migrateWorldSettings } from "./migration.js";

export { MODULE_ID };

/** First Nik's DnD5e Tweaks version that leaves these features to this module. */
const ADDON_SPLIT_VERSION = "14.70.0";

/**
 * Whether an older Nik's DnD5e Tweaks is active that still runs these features itself. Core then stays out of the
 * way (no features, no migration) until it is updated, so nothing runs twice.
 * @returns {boolean}
 */
function isOutdatedAddonActive() {
    const addon = game.modules.get(SOURCE_MODULE_ID);
    return Boolean(addon?.active) && foundry.utils.isNewerVersion(ADDON_SPLIT_VERSION, addon.version);
}

Hooks.once("init", () => {

    // ==========================================
    // Settings Dashboard
    // ==========================================

    game.settings.registerMenu(MODULE_ID, "settingsDashboard", {
        name: "Nik's Tweaks Configuration",
        label: "Configure Module",
        hint: "Open the settings dashboard of Nik's Tweaks modules, with categorized tabs, search, and backup options.",
        icon: "fa-solid fa-sliders",
        type: NiksTweaksSettingsApp,
        restricted: false
    });

    // Settings: registered from the dashboard schema (settings-registration.js), plus the internal ones
    registerAllSettings(() => {
        // Dashboard view state: the version of each module this user last opened it in ("New" badges).
        game.settings.register(MODULE_ID, "dashboardLastSeen", { scope: "client", config: false, type: Object, default: {} });

        // Migration state (see migration.js)
        game.settings.register(MODULE_ID, "migrationVersion", { scope: "world", config: false, type: Number, default: 0 });
        game.settings.register(MODULE_ID, "clientMigrationVersion", { scope: "client", config: false, type: Number, default: 0 });

        // Size and display mode of the compact file picker, remembered between sessions
        game.settings.register(MODULE_ID, COMPACT_FILE_PICKER_STATE, { scope: "client", config: false, type: Object, default: {} });

        // Size of the macro editor, and position of the popped-out combat tracker
        game.settings.register(MODULE_ID, MACRO_EDITOR_SIZE, { scope: "client", config: false, type: Object, default: {} });
        game.settings.register(MODULE_ID, COMBAT_POPOUT_POSITION, { scope: "client", config: false, type: Object, default: {} });

        // Position and size of sheets and journals
        game.settings.register(MODULE_ID, WINDOWS_SETTING, { scope: "client", config: false, type: Object, default: {} });
    });

    // "N new" on the dashboard buttons in Configure Settings
    Hooks.on("renderSettingsConfig", (app, element) => refreshSettingsMenuBadge(element));

    // What the dashboard shows. Core registers first, so its tabs are the base add-ons merge into.
    registerModule({
        id: MODULE_ID,
        title: "Nik's Foundry Tweaks",
        docsUrl: "https://nschoenwald.github.io/tweaks/go/#"  // the docs site redirects a feature's anchor to its page
    });
    registerSettings(MODULE_ID, getSettingsSchema());

    // Cautious Gamemaster's Pack (and its fork) runs the same chat and token features itself.
    registerUnavailableWith({
        cgmp: {
            label: "Cautious Gamemaster's Pack",
            isActive: () => ["CautiousGamemastersPack", "cautious-gamemasters-pack-2"]
                .some(id => game.modules.get(id)?.active)
        },
        multistatus: {
            label: "Multi Token Status",
            isActive: () => Boolean(game.modules.get("multistatus")?.active)
        },
        "reveal-observable-tokens": {
            label: "Reveal Observable Tokens",
            isActive: () => Boolean(game.modules.get("reveal-observable-tokens")?.active)
        },
        // Kept the id of its former name, Permission Viewer
        ownershipViewer: {
            label: "Ownership Viewer",
            isActive: () => Boolean(game.modules.get("permission_viewer")?.active)
        },
        tokenHudWildcard: {
            label: "Token HUD Wildcard",
            isActive: () => Boolean(game.modules.get("token-hud-wildcard")?.active)
        },
        templatePreviewBroadcast: {
            label: "Template Preview Broadcast",
            isActive: () => Boolean(game.modules.get("template-preview-broadcaster")?.active)
        },
        // Monk's modules have the same features with their own settings
        monksLittleDetails: {
            label: "Monk's Little Details",
            isActive: () => Boolean(game.modules.get("monks-little-details")?.active)
        },
        monksCombatDetails: {
            label: "Monk's Combat Details",
            isActive: () => Boolean(game.modules.get("monks-combat-details")?.active)
        }
    });

    // Public API, then let add-ons register (their listeners were added at the top level of their scripts)
    const api = createApi();
    const moduleData = game.modules.get(MODULE_ID);
    if (moduleData) moduleData.api = api;
    Hooks.callAll("niksTweaks.register", api);

    if (isOutdatedAddonActive()) {
        log(`Nik's DnD5e Tweaks older than ${ADDON_SPLIT_VERSION} is active and still runs these features. Core features stay off until it is updated.`);
        return;
    }

    // Personal settings stored by Nik's DnD5e Tweaks, before any feature reads them
    migrateClientSettings();

    // Features that need to catch early hooks (scene controls, canvas object classes)
    initDisableUndergroundTokenHiding();
    initToolbarLimitation();
});

Hooks.once("setup", () => {
    if (isOutdatedAddonActive()) return;

    // Interface
    initSceneNavName();
    initActorDispositionColors();
    initCleanSheetTitles();
    initSheetPopoutButton();
    initContextMenuStyling();
    initCarolingianHarmony();
    initChatScrollFix();
    initHidePrivateGMRolls();
    initTypingIndicator();
    initUnreadTabMarks();
    initFullTimestamps();
    initFolderIndentation();
    initOwnershipMarkers();
    initSceneNavigationMarkers();
    initOfflinePlayerColors();
    initMenuClickOutside();
    initImageColorPalette();
    initMacroEditor();
    initRememberWindows();

    // Canvas and combat
    initAutoAddTokensToCombat();
    initStartCombatCheck();
    initConfirmCombatantRemoval();
    initTrackerOrder();
    initCombatTabSwitch();
    initTurnTargets();
    initTurnFocus();
    initRoundMarkers();
    initHideEnemiesInTracker();
    initAutoanimationsTeleportUI();
    initTokenPicking();
    initInstantElevationSteps();
    initTemplateFadeDuringAnimations();
    initShowRegionsWithoutAnimations();
    initSharedTemplatePreviews();
    initBlfxAnimationOpacity();
    initClearTargets();
    initHideNpcHpNumbers();
    initMultiTokenHud();
    initDuplicateTokenWarning();
    initTokenHudSize();
    initWildcardImagePicker();
    initMovementActionText();
    initRevealObservableTokens();

    // Utilities and fixes
    initAutoUnpauseOnLogin();
    initSpeakerModes();
    initHiddenTokenMessages();
    initDelayedDisconnectWarning();
    initSyncCheckHooks();
    initFolderCopyMove();
    initSceneThumbnailEditor();
    initExpandFoldersForPlayers();
    initCompactFilePicker();
    initFilePickerThumbnails();
    initFixPlaceablesSidebarTab();
    initFixFilePickerCurrentFile();
    initFixRegionEffectDeletedToken();
    initFixUnlinkedTokenDelta();
    initFixTurnMarkerLayering();
    initFixLastCombatantRemoval();
    initGenerateThumbnailVisibility();
    initDiceSoNiceFixes();
});

Hooks.once("ready", async () => {
    if (isOutdatedAddonActive()) {
        if (game.user.isGM) {
            ui.notifications.warn(`Nik's Foundry Tweaks: please update Nik's DnD5e Tweaks to ${ADDON_SPLIT_VERSION} or later. Until then, its features stay in Nik's DnD5e Tweaks and Nik's Foundry Tweaks does nothing.`, { permanent: true });
        }
        return;
    }

    // Socket router first: features register the messages they handle themselves (utils/socket-router.js), and
    // nothing below may keep it from listening
    initSocketRouter();

    if (game.settings.get(MODULE_ID, "enableSidebarNameWrap")) enableSidebarNameWrap();
    updateReadableTextSize();
    updateClearSceneToggles();
    initPausedBorder();
    initCombatPopout();

    // Watches the connection once the world is ready
    initSyncCheck();

    // World settings stored by Nik's DnD5e Tweaks (active GM only, so two connected GMs never run it at once).
    // Last, so a failure can't keep the features above from starting; migrateWorldSettings reports its own errors.
    if (game.user.isActiveGM) await migrateWorldSettings();
});
