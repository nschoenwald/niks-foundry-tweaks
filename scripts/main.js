/**
 * Nik's Foundry Tweaks: entry point.
 *
 * Registers the settings, the dashboard and the public API in `init`, starts the features in `setup` / `ready`,
 * and copies settings over from Nik's DnD5e Tweaks once (see migration.js).
 *
 * Feature files import their helpers from `context.js`, never from this file.
 *
 * @introduced v14.0.0
 */

// Interface
import { initSceneNavName } from "./features/ui-visuals/scene-nav-name.js";
import { enableSidebarNameWrap, disableSidebarNameWrap } from "./features/ui-visuals/sidebar-name-wrap.js";
import { updateClearSceneToggles } from "./features/ui-visuals/clear-scene-toggles.js";
import { initSheetPopoutButton, disableSheetPopoutButton } from "./features/ui-visuals/sheet-popout-button.js";
import { initActorDispositionColors } from "./features/ui-visuals/actor-disposition-colors.js";
import { initToolbarLimitation, applyToolbarLimitation } from "./features/ui-visuals/toolbar-limitation.js";
import { initCarolingianHarmony, updateCarolingianThemeState } from "./features/ui-visuals/carolingian-harmony.js";
import { updateReadableTextSize } from "./features/ui-visuals/readable-text-size.js";
import { initCleanSheetTitles, refreshSheetTitles } from "./features/ui-visuals/clean-sheet-titles.js";
import { initContextMenuStyling } from "./features/ui-visuals/context-menu-styling.js";
import { initHidePrivateGMRolls } from "./features/ui-visuals/hide-private-gm-rolls.js";
import { initChatScrollFix, enableChatScrollFix, disableChatScrollFix } from "./features/ui-visuals/chat-scroll-fix.js";
import { initTypingIndicator, updateTypingIndicator, onTypingSocket } from "./features/ui-visuals/typing-indicator.js";

// Canvas and combat
import { initClearTargets, onClearTargetsSocket } from "./features/canvas-tokens/clear-targets.js";
import { initDisableUndergroundTokenHiding } from "./features/canvas-tokens/disable-underground-token-hiding.js";
import { initAutoanimationsTeleportUI } from "./features/canvas-tokens/autoanimations-teleport-ui.js";
import { initTemplateFadeDuringAnimations, updateTemplateFade } from "./features/canvas-tokens/template-fade-during-animations.js";
import { initBlfxAnimationOpacity } from "./features/canvas-tokens/blfx-animation-opacity.js";
import { initHideNpcHpNumbers } from "./features/canvas-tokens/hide-npc-hp-numbers.js";
import { initMultiTokenHud } from "./features/canvas-tokens/multi-token-hud.js";
import { initMovementActionText } from "./features/canvas-tokens/movement-action-text.js";
import { initRevealObservableTokens, refreshRevealObservableTokens } from "./features/canvas-tokens/reveal-observable-tokens.js";
import { initAutoAddTokensToCombat } from "./features/combat/auto-add-tokens-to-combat.js";

// Utilities and patches
import { initAutoUnpauseOnLogin } from "./features/utilities/auto-unpause-on-login.js";
import { initSpeakerModes, SPEAKER_MODES } from "./features/utilities/speaker-modes.js";
import { initHiddenTokenMessages } from "./features/utilities/hidden-token-messages.js";
import { initFolderCopyMove } from "./features/ui-visuals/folder-copy-move.js";
import { initExpandFoldersForPlayers, updateExpandFoldersForPlayers } from "./features/ui-visuals/expand-folders-for-players.js";
import { initCompactFilePicker, STATE_SETTING as COMPACT_FILE_PICKER_STATE } from "./features/ui-visuals/compact-file-picker.js";
import { initFilePickerThumbnails, prune as pruneFilePickerThumbnails, MAX_MB_SETTING as FILE_PICKER_THUMBNAILS_MAX_MB } from "./features/ui-visuals/file-picker-thumbnails.js";
import { initDelayedDisconnectWarning } from "./features/utilities/delayed-disconnect-warning.js";
import { initSyncCheck, initSyncCheckHooks, onSyncCheckSocket } from "./features/utilities/sync-check.js";
import { initFixTokenBarRefresh } from "./features/patches/fix-token-bar-refresh.js";
import { initFixPlaceablesSidebarTab } from "./features/patches/fix-placeables-sidebar-tab.js";
import { initFixFilePickerCurrentFile } from "./features/patches/fix-file-picker-current-file.js";
import { initFixMacBatchBuffer } from "./features/patches/fix-mac-batch-buffer.js";
import { initFixRegionEffectDeletedToken } from "./features/patches/fix-region-effect-deleted-token.js";
import { initFixUnlinkedTokenDelta } from "./features/patches/fix-unlinked-token-delta.js";

// Dashboard, API, migration
import { MODULE_ID, log, isFeatureActive } from "./context.js";
import { NiksTweaksSettingsApp, refreshSettingsMenuBadge } from "./settings-app.js";
import { registerModule, registerSettings, registerUnavailableWith } from "./settings-registry.js";
import { getSettingsSchema } from "./settings-schema.js";
import { createApi } from "./api.js";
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

    // Dashboard view state: the version of each module this user last opened it in ("New" badges).
    game.settings.register(MODULE_ID, "dashboardLastSeen", {
        scope: "client",
        config: false,
        type: Object,
        default: {}
    });

    // Migration state (see migration.js)
    game.settings.register(MODULE_ID, "migrationVersion", {
        scope: "world",
        config: false,
        type: Number,
        default: 0
    });

    game.settings.register(MODULE_ID, "clientMigrationVersion", {
        scope: "client",
        config: false,
        type: Number,
        default: 0
    });

    // "N new" on the dashboard buttons in Configure Settings
    Hooks.on("renderSettingsConfig", (app, element) => refreshSettingsMenuBadge(element));

    // ==========================================
    // Personal (client) settings
    // ==========================================

    game.settings.register(MODULE_ID, "clientEnableSceneNavName", {
        name: "Sync Browser Tab Title (Personal)",
        hint: "Syncs your browser tab title with the viewed scene name (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => {
            Hooks.callAll("nft.updateTabTitle");
        }
    });

    game.settings.register(MODULE_ID, "clientEnableSheetPopoutButton", {
        name: "Sheet Pop-out Button (Personal)",
        hint: "Shows the ↗ pop-out button on character and item sheet headers (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: (value) => {
            if (value && game.settings.get(MODULE_ID, "enableSheetPopoutButton")) initSheetPopoutButton();
            else disableSheetPopoutButton();
        }
    });

    game.settings.register(MODULE_ID, "clientEnableContextMenuStyling", {
        name: "Context Menu Styling (Personal)",
        hint: "Color-codes destructive (Delete in red), additive (Duplicate in green), and privacy actions (Make Private / Reveal in violet) in right-click context menus (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true
    });

    game.settings.register(MODULE_ID, "clientEnableClearSceneToggles", {
        name: "Clearer Scene Control Toggles (Personal)",
        hint: "Makes on/off toggles and the selected tool in the left scene controls toolbar easy to spot on your screen (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => updateClearSceneToggles()
    });

    game.settings.register(MODULE_ID, "clientEnableFilePickerThumbnails", {
        name: "File Picker Thumbnails (Personal)",
        hint: "Shows small cached thumbnails in the file picker (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => initFilePickerThumbnails()
    });

    game.settings.register(MODULE_ID, FILE_PICKER_THUMBNAILS_MAX_MB, {
        name: "↳ Thumbnail Storage Limit (MB)",
        hint: "How much space file picker thumbnails may take in this browser. The least recently used are deleted beyond it.",
        scope: "client",
        config: false,
        type: Number,
        default: 1024,
        onChange: () => pruneFilePickerThumbnails()
    });

    // Size and display mode of the compact file picker, remembered between sessions
    game.settings.register(MODULE_ID, COMPACT_FILE_PICKER_STATE, {
        scope: "client",
        config: false,
        type: Object,
        default: {}
    });

    game.settings.register(MODULE_ID, "clientEnableExpandFoldersForPlayers", {
        name: "Expand Sidebar Folders (Personal)",
        hint: "Starts with all folders in the sidebar open (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => updateExpandFoldersForPlayers()
    });

    game.settings.register(MODULE_ID, "clientEnableAutoanimationsTeleportUI", {
        name: "Enhanced Teleport Targeting UI (Personal)",
        hint: "Enables the floating destination HUD, ghost token preview, and ESC cancellation for Automated Animations and BLFX teleports (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true
    });

    game.settings.register(MODULE_ID, "clientEnableTemplateFadeDuringAnimations", {
        name: "Fade Templates During Animations (Personal)",
        hint: "Draws a template's colored fill fainter on your screen while an animation plays on it (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => updateTemplateFade()
    });

    game.settings.register(MODULE_ID, "clientEnableClearTargetsButton", {
        name: "Clear Targets Token Control Button (Personal)",
        hint: "Shows the Clear Targets button in your Token Controls toolbar (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => {
            if (ui.controls) {
                if (typeof ui.controls.initialize === "function") ui.controls.initialize();
                else ui.controls.render({ reset: true });
            }
        }
    });

    game.settings.register(MODULE_ID, "clientEnableTypingIndicator", {
        name: "Typing Indicator (Personal)",
        hint: "Shows who is typing a chat message, and tells the others when you type (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => updateTypingIndicator()
    });

    game.settings.register(MODULE_ID, "clientEnableMovementActionText", {
        name: "Movement Action Text (Personal)",
        hint: "Shows the name of a token's new movement action floating up from it (if enabled by the GM).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true
    });

    game.settings.register(MODULE_ID, "clientReadableTextSize", {
        name: "Readable Text Size (Personal)",
        hint: "Overrides the GM's Readable Text Size on your screen.",
        scope: "client",
        config: false,
        type: String,
        default: "world",
        choices: {
            world: "Use World Setting",
            off: "Off (System Default)",
            comfortable: "Comfortable",
            large: "Large"
        },
        onChange: () => updateReadableTextSize()
    });

    game.settings.register(MODULE_ID, "clientReadableTextSizeChat", {
        name: "Readable Text Size in Chat Cards (Personal)",
        hint: "Overrides the GM's choice for enlarging descriptions in chat cards on your screen.",
        scope: "client",
        config: false,
        type: String,
        default: "world",
        choices: {
            world: "Use World Setting",
            on: "On",
            off: "Off"
        },
        onChange: () => updateReadableTextSize()
    });

    game.settings.register(MODULE_ID, "clientEnableCarolingianTheme", {
        name: "Carolingian UI Theme Harmony (Personal)",
        hint: "Adopts Carolingian UI's active color theme and styling on your client (if enabled by the GM and Carolingian UI is active).",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => updateCarolingianThemeState()
    });

    // ==========================================
    // World settings
    // ==========================================

    game.settings.register(MODULE_ID, "enableCarolingianTheme", {
        name: "Carolingian UI Theme Harmony",
        hint: "Harmonizes Nik's Tweaks styling with Carolingian UI, automatically adopting its active color theme (Carolingian Teal, Royal Blood, Dark Sorcery, etc.) across the settings dashboard, floating HUD banners, damage prompts, and toggles, while adjusting HUD banner positioning for top scene navigation.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => updateCarolingianThemeState()
    });

    game.settings.register(MODULE_ID, "enableContextMenuStyling", {
        name: "Context Menu Styling",
        hint: "Color-codes destructive (Delete in red), additive (Duplicate in green), and privacy actions (Make Private / Reveal in violet) across right-click context menus in sheets, sidebars, and chat cards, with full light and dark mode support.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableSceneNavName", {
        name: "Sync Browser Tab Title",
        hint: "Keeps the browser tab title dynamically in sync with the name of the scene the client is currently viewing.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        // The feature sets the scene name, or restores the title it found at startup
        onChange: () => Hooks.callAll("nft.updateTabTitle")
    });

    game.settings.register(MODULE_ID, "enableChatScrollFix", {
        name: "Reliable Chat Log Auto-Scroll",
        hint: "Keeps the chat log pinned to the bottom during asynchronous target list resolution, CSS transitions, collapsible tray toggles, and card updates.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: (value) => {
            if (value) enableChatScrollFix();
            else disableChatScrollFix();
        }
    });

    game.settings.register(MODULE_ID, "enableHidePrivateGMRolls", {
        name: "Hide Private GM Rolls from Players",
        hint: "Completely hides whispered, private, and blind rolls made by the GM from players in the chat log, rather than displaying an empty placeholder card with hidden contents.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => {
            ui.chat?.render(true);
            if (ui.chat?.popout?.rendered) ui.chat.popout.render(true);
        }
    });

    game.settings.register(MODULE_ID, "gmSpeakerMode", {
        name: "GM Speaker Mode",
        scope: "world",
        config: false,
        type: String,
        default: SPEAKER_MODES.DISABLE_GM_AS_PC,
        choices: Object.fromEntries(Object.values(SPEAKER_MODES).map(v => [v, v])),
        restricted: true
    });

    game.settings.register(MODULE_ID, "playerSpeakerMode", {
        name: "Player Speaker Mode",
        scope: "world",
        config: false,
        type: String,
        default: SPEAKER_MODES.DEFAULT,
        choices: Object.fromEntries(Object.values(SPEAKER_MODES)
            .filter(v => v !== SPEAKER_MODES.DISABLE_GM_AS_PC).map(v => [v, v])),
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableHiddenTokenMessages", {
        name: "Hide Messages from Hidden Tokens",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableTypingIndicator", {
        name: "Typing Indicator",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => updateTypingIndicator()
    });

    game.settings.register(MODULE_ID, "typingIndicatorPlayersSee", {
        name: "Players See Who Is Typing",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => updateTypingIndicator()
    });

    game.settings.register(MODULE_ID, "enableHideNpcHpNumbers", {
        name: "Hide NPC Damage & Healing Numbers",
        scope: "world",
        config: false,
        type: Boolean,
        default: false,
        restricted: true
    });

    game.settings.register(MODULE_ID, "hideNpcHpNumbersMode", {
        name: "Numbers to Hide",
        scope: "world",
        config: false,
        type: String,
        default: "both",
        choices: { both: "both", damage: "damage", healing: "healing" },
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableMultiTokenHud", {
        name: "Multi-Token Status & Movement",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableMovementActionText", {
        name: "Movement Action Text",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableRevealObservableTokens", {
        name: "Reveal Observable Tokens",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => refreshRevealObservableTokens()
    });

    game.settings.register(MODULE_ID, "revealObservableTokensLevel", {
        name: "Reveal Observable Tokens: Permission",
        scope: "world",
        config: false,
        type: String,
        default: "OBSERVER",
        choices: { OBSERVER: "OBSERVER", OWNER: "OWNER" },
        restricted: true,
        onChange: () => refreshRevealObservableTokens()
    });

    game.settings.register(MODULE_ID, "enableActorDispositionColors", {
        name: "Actor Directory Disposition Dots",
        hint: "Adds a colored dot next to each actor name in the Actors sidebar to indicate their default token disposition (Friendly, Neutral, Hostile, or Secret).",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => {
            ui.actors.render();
        }
    });

    game.settings.register(MODULE_ID, "readableTextSize", {
        name: "Readable Text Size",
        hint: "Default size for the body text of item descriptions, biographies, journal pages, expanded items on sheets and item tooltips, with more space between lines. The rest of the interface keeps its size. Players can override it under Personal Preferences.",
        scope: "world",
        config: false,
        type: String,
        default: "comfortable",
        choices: {
            off: "Off (System Default)",
            comfortable: "Comfortable",
            large: "Large"
        },
        restricted: true,
        onChange: () => updateReadableTextSize()
    });

    game.settings.register(MODULE_ID, "readableTextSizeChat", {
        name: "Readable Text Size in Chat Cards",
        hint: "Also enlarges item and spell descriptions inside chat cards. Cards become taller. Players can override it under Personal Preferences.",
        scope: "world",
        config: false,
        type: Boolean,
        default: false,
        restricted: true,
        onChange: () => updateReadableTextSize()
    });

    game.settings.register(MODULE_ID, "enableSidebarNameWrap", {
        name: "Sidebar Multi-line Names",
        hint: "Allows long document names in the right sidebar (Actors, Items, Scenes, etc.) to wrap onto multiple lines instead of being cut off.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: (value) => {
            if (value) enableSidebarNameWrap();
            else disableSidebarNameWrap();
        }
    });

    game.settings.register(MODULE_ID, "enableClearSceneToggles", {
        name: "Clearer Scene Control Toggles",
        hint: "Makes on/off toggles in the left scene controls toolbar easy to tell apart: off toggles and unselected tools are dimmed, on toggles get a colored ring and dot, the selected tool a colored ring. Adapts to Carolingian UI.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => updateClearSceneToggles()
    });

    game.settings.register(MODULE_ID, "enableFilePickerThumbnails", {
        name: "File Picker Thumbnails",
        hint: "Shows small cached thumbnails instead of full-size images in the file picker's tile and thumbnail views.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => initFilePickerThumbnails()
    });

    game.settings.register(MODULE_ID, "enableCompactFilePicker", {
        name: "Compact File Picker",
        hint: "Makes the file picker resizable and less tall, and adds a small tiles view.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => initCompactFilePicker()
    });

    game.settings.register(MODULE_ID, "enableFolderCopyMove", {
        name: "Copy & Move to Folder",
        hint: "Adds Copy to Folder and Move to Folder to the right-click menu of documents in the sidebar directories and unlocked compendiums.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableExpandFoldersForPlayers", {
        name: "Expand Sidebar Folders for Players",
        hint: "Players start with all folders in the sidebar directories and the Compendium tab open.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => updateExpandFoldersForPlayers()
    });

    game.settings.register(MODULE_ID, "enableCleanSheetTitles", {
        name: "Clean Sheet Window Titles",
        hint: "Removes the verbose type prefix (e.g. \"Non Player Character:\") from document sheet window titles, showing just the document name. Especially useful when detaching windows in V14, where the prefix otherwise consumes all visible space in the taskbar.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => refreshSheetTitles()
    });

    game.settings.register(MODULE_ID, "cleanSheetTitles_format", {
        name: "↳ Sheet Title Format",
        hint: "How to display document sheet window titles. \"Name Only\" shows just the name (e.g. \"Goblin\"). \"Type: Name\" adds a prefix (e.g. \"Non Player Character: Goblin\"). \"Name (Type)\" adds a suffix (e.g. \"Goblin (Non Player Character)\").",
        scope: "world",
        config: false,
        type: String,
        default: "name",
        choices: {
            name: "Name Only",
            prefix: "Type: Name",
            suffix: "Name (Type)"
        },
        restricted: true,
        onChange: () => refreshSheetTitles()
    });

    game.settings.register(MODULE_ID, "enableSheetPopoutButton", {
        name: "Sheet Pop-out Button",
        hint: "Adds a one-click pop-out button (↗) to the header of Actor and Item sheets, allowing you to detach the window into a separate browser window using Foundry's native pop-out functionality — without going through the three-dot menu. When the sheet is already detached, the button flips to an attach-back icon (↙) to return it to the main workspace.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: (value) => {
            if (isFeatureActive("enableSheetPopoutButton", "clientEnableSheetPopoutButton")) initSheetPopoutButton();
            else disableSheetPopoutButton();
        }
    });

    game.settings.register(MODULE_ID, "enableToolbarLimitation", {
        name: "Toolbar Limitation",
        hint: "Scene controls toolbars that don't fit the screen's height become scrollable, with arrows at the ends, instead of being cut off.",
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => applyToolbarLimitation()
    });

    game.settings.register(MODULE_ID, "disableUndergroundTokenHiding", {
        name: "Disable Underground Token Hiding",
        hint: "Prevents tokens with negative elevation from disappearing behind the scene background. By default, Foundry renders tokens below elevation 0 behind the background layer, making them invisible. This tweak keeps them visible while preserving the actual elevation value. Requires a reload to take effect.",
        scope: "world",
        config: false,
        type: Boolean,
        default: false,
        restricted: true,
        requiresReload: true
    });

    game.settings.register(MODULE_ID, "enableAutoanimationsTeleportUI", {
        name: "Enhanced Teleport Targeting UI (Autoanimations, BLFX)",
        hint: "When picking a teleport destination with an Automated Animations teleport preset or a Boss Loot FX (BLFX) teleport (e.g. Misty Step, Dimension Door), adds a floating screen banner with live range/distance readout, a ghost token preview under the cursor showing valid/invalid placement, and allows pressing ESC to cancel.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableTemplateFadeDuringAnimations", {
        name: "Fade Templates During Animations",
        hint: "While a Sequencer animation (Automated Animations, Boss Loot FX and others) plays on a template, its colored fill is drawn fainter so the animation isn't hidden behind it. The fill comes back when the animation ends.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => updateTemplateFade()
    });

    game.settings.register(MODULE_ID, "templateFadeOpacity", {
        name: "↳ Fill Opacity During Animations (%)",
        hint: "How visible the template's fill stays while an animation plays on it, as a percentage of its normal opacity (0 to 100). 0 hides it.",
        scope: "world",
        config: false,
        type: Number,
        default: 25,
        restricted: true,
        onChange: () => updateTemplateFade()
    });

    game.settings.register(MODULE_ID, "enableBlfxAnimationOpacity", {
        name: "Boss Loot FX Animation Opacity",
        hint: "Plays Boss Loot FX (BLFX) animations at a set percentage of their normal opacity, so tokens and the map stay visible underneath. Applies to animations started after the change.",
        scope: "world",
        config: false,
        type: Boolean,
        default: false,
        restricted: true
    });

    game.settings.register(MODULE_ID, "blfxAnimationOpacity", {
        name: "↳ Opacity (%)",
        hint: "Opacity of Boss Loot FX animations as a percentage of their normal opacity (0 to 100).",
        scope: "world",
        config: false,
        type: Number,
        default: 75,
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableClearTargetsButton", {
        name: "Clear Targets Token Control Button",
        hint: "Adds a button to the Token Controls toolbar that removes targets. For players, it removes their own targets; for GMs, it removes targets for both themselves and all connected players.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true,
        onChange: () => {
            if (ui.controls) {
                if (typeof ui.controls.initialize === "function") ui.controls.initialize();
                else ui.controls.render({ reset: true });
            }
        }
    });

    game.settings.register(MODULE_ID, "enableAutoAddTokensToCombat", {
        name: "Auto-Add Tokens to Combat",
        hint: "Automatically adds new tokens to the active combat encounter when created or dragged to the canvas during combat.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "autoUnpauseOnLogin", {
        name: "Auto-Unpause When Logging In",
        hint: "When you (the GM) log into a world that is paused, automatically unpause. \"Always\" unpauses regardless of connected players. \"When no players are connected\" only unpauses if no non-GM players are already in the session. \"Never\" disables this feature. Per-GM-user setting — each GM account configures this independently.",
        scope: "user",
        config: false,
        type: String,
        default: "never",
        choices: {
            always: "Always",
            noPlayers: "When no players are connected",
            never: "Never"
        }
    });

    game.settings.register(MODULE_ID, "enableDelayedDisconnectWarning", {
        name: "Delayed Disconnect Warning",
        hint: "Only shows the lost connection warning when the connection stays lost for a few seconds (5 by default). Short drops that reconnect right away show no messages.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "disconnectWarningDelay", {
        name: "↳ Disconnect Warning Delay (Seconds)",
        hint: "How many seconds the connection has to stay lost before the warning is shown (0 to 60).",
        scope: "world",
        config: false,
        type: Number,
        default: 5,
        restricted: true
    });

    game.settings.register(MODULE_ID, "enableReconnectResync", {
        name: "Sync Check",
        hint: "Compares each user's game with the server after a short disconnect, after a long time in the background, or when a GM asks. If something differs, the user and the GMs get a whispered chat message, with a button for the user to reload.",
        scope: "world",
        config: false,
        type: Boolean,
        default: true,
        restricted: true
    });

    game.settings.register(MODULE_ID, "debugMode", {
        name: "Debug Mode",
        hint: "Enables verbose debug logging in the browser console for all module features. Useful for troubleshooting issues.",
        scope: "world",
        config: false,
        type: Boolean,
        default: false,
        restricted: true,
        onChange: (value) => {
            log(`Debug mode ${value ? "enabled" : "disabled"}`);
        }
    });

    // What the dashboard shows. Core registers first, so its tabs are the base add-ons merge into.
    registerModule({
        id: MODULE_ID,
        title: "Nik's Foundry Tweaks",
        docsUrl: "https://github.com/nschoenwald/niks-foundry-tweaks#"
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

    // Canvas and combat
    initAutoAddTokensToCombat();
    initAutoanimationsTeleportUI();
    initTemplateFadeDuringAnimations();
    initBlfxAnimationOpacity();
    initClearTargets();
    initHideNpcHpNumbers();
    initMultiTokenHud();
    initMovementActionText();
    initRevealObservableTokens();

    // Utilities and fixes
    initAutoUnpauseOnLogin();
    initSpeakerModes();
    initHiddenTokenMessages();
    initDelayedDisconnectWarning();
    initSyncCheckHooks();
    initFolderCopyMove();
    initExpandFoldersForPlayers();
    initCompactFilePicker();
    initFilePickerThumbnails();
    initFixTokenBarRefresh();
    initFixPlaceablesSidebarTab();
    initFixFilePickerCurrentFile();
    initFixMacBatchBuffer();
    initFixRegionEffectDeletedToken();
    initFixUnlinkedTokenDelta();
});

Hooks.once("ready", async () => {
    if (isOutdatedAddonActive()) {
        if (game.user.isGM) {
            ui.notifications.warn(`Nik's Foundry Tweaks: please update Nik's DnD5e Tweaks to ${ADDON_SPLIT_VERSION} or later. Until then, its features stay in Nik's DnD5e Tweaks and Nik's Foundry Tweaks does nothing.`, { permanent: true });
        }
        return;
    }

    // World settings stored by Nik's DnD5e Tweaks (active GM only, so two connected GMs never run it at once)
    if (game.user.isActiveGM) await migrateWorldSettings();

    if (game.settings.get(MODULE_ID, "enableSidebarNameWrap")) enableSidebarNameWrap();
    updateReadableTextSize();
    updateClearSceneToggles();

    // One socket listener for the whole module, routing by action
    game.socket.on(`module.${MODULE_ID}`, (data, senderId) => {
        if (data?.action === "clearTargets") onClearTargetsSocket(data, senderId);
        else if (data?.action?.startsWith?.("syncCheck")) onSyncCheckSocket(data, senderId);
        else if (data?.action === "typing") onTypingSocket(data, senderId);
    });

    // Watches the connection once the world is ready
    initSyncCheck();
});
