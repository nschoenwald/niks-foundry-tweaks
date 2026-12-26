/**
 * What happens when a setting changes: the `onChange` handlers of the settings registered from the dashboard schema
 * (`settings-registration.js`), by setting key. Settings without an entry need no handler (features read them when
 * they run) or reload the page (`requiresReload` in the schema).
 *
 * @introduced v14.29.0 (moved out of main.js)
 */
import { log, isFeatureActive } from "./context.js";
import { initSheetPopoutButton, disableSheetPopoutButton } from "./features/ui-visuals/sheet-popout-button.js";
import { enableSidebarNameWrap, disableSidebarNameWrap } from "./features/ui-visuals/sidebar-name-wrap.js";
import { updateClearSceneToggles } from "./features/ui-visuals/clear-scene-toggles.js";
import { applyToolbarLimitation } from "./features/ui-visuals/toolbar-limitation.js";
import { updateCarolingianThemeState } from "./features/ui-visuals/carolingian-harmony.js";
import { updateReadableTextSize } from "./features/ui-visuals/readable-text-size.js";
import { refreshSheetTitles } from "./features/ui-visuals/clean-sheet-titles.js";
import { enableChatScrollFix, disableChatScrollFix } from "./features/ui-visuals/chat-scroll-fix.js";
import { updateTypingIndicator } from "./features/ui-visuals/typing-indicator.js";
import { updateUnreadTabMarks } from "./features/ui-visuals/unread-tab-marks.js";
import { updateFullTimestamps } from "./features/ui-visuals/full-timestamps.js";
import { updateFolderIndentation } from "./features/ui-visuals/folder-indentation.js";
import { refreshOwnershipMarkers } from "./features/ui-visuals/ownership-markers.js";
import { refreshSceneNavigationMarkers } from "./features/ui-visuals/scene-navigation-markers.js";
import { updatePausedBorder } from "./features/ui-visuals/paused-border.js";
import { refreshTrackers } from "./features/combat/tracker-order.js";
import { updateHiddenEnemies } from "./features/combat/hide-enemies-in-tracker.js";
import { updateTemplateFade } from "./features/canvas-tokens/template-fade-during-animations.js";
import { refreshShowRegionsWithoutAnimations } from "./features/canvas-tokens/show-regions-without-animations.js";
import { updateSharedTemplatePreviews } from "./features/canvas-tokens/shared-template-previews.js";
import { refreshTokenHudSize } from "./features/canvas-tokens/token-hud-size.js";
import { refreshWildcardImagePicker } from "./features/canvas-tokens/wildcard-image-picker.js";
import { refreshRevealObservableTokens } from "./features/canvas-tokens/reveal-observable-tokens.js";
import { updateExpandFoldersForPlayers } from "./features/ui-visuals/expand-folders-for-players.js";
import { initCompactFilePicker } from "./features/ui-visuals/compact-file-picker.js";
import { initFilePickerThumbnails, prune as pruneFilePickerThumbnails } from "./features/ui-visuals/file-picker-thumbnails.js";

/** Sync Browser Tab Title: the feature sets the scene name, or restores the title it found at startup. */
const updateTabTitle = () => Hooks.callAll("nft.updateTabTitle");

/** Sheet Pop-out Button: world setting and personal opt-out. */
function onSheetPopoutChange() {
    if (isFeatureActive("enableSheetPopoutButton", "clientEnableSheetPopoutButton")) initSheetPopoutButton();
    else disableSheetPopoutButton();
}

/** Clear Targets: the tool is added while the scene controls are built, so build them again (re-runs the hook). */
function rebuildSceneControls() {
    ui.controls?.render({ reset: true });
}

/** Hide Private GM Rolls: render the chat log (and its popout) again. */
function rerenderChat() {
    ui.chat?.render(true);
    if (ui.chat?.popout?.rendered) ui.chat.popout.render(true);
}

/** @type {Record<string, (value: any) => void>} */
export const SETTING_HANDLERS = Object.freeze({
    // Personal settings
    clientEnableSceneNavName: updateTabTitle,
    clientEnableSheetPopoutButton: onSheetPopoutChange,
    clientEnableClearSceneToggles: () => updateClearSceneToggles(),
    clientEnableFilePickerThumbnails: () => initFilePickerThumbnails(),
    filePickerThumbnailsMaxMB: () => pruneFilePickerThumbnails(),
    clientEnableExpandFoldersForPlayers: () => updateExpandFoldersForPlayers(),
    clientEnableTemplateFadeDuringAnimations: () => updateTemplateFade(),
    clientEnableShowRegionsWithoutAnimations: () => refreshShowRegionsWithoutAnimations(),
    clientEnableSharedTemplatePreviews: () => updateSharedTemplatePreviews(),
    clientEnableClearTargetsButton: rebuildSceneControls,
    clientEnableTokenHudSize: () => refreshTokenHudSize(),
    tokenHudSizeMin: () => refreshTokenHudSize(),
    tokenHudSizeMax: () => refreshTokenHudSize(),
    clientEnableTypingIndicator: () => updateTypingIndicator(),
    clientReadableTextSize: () => updateReadableTextSize(),
    clientReadableTextSizeChat: () => updateReadableTextSize(),
    clientEnableCarolingianTheme: () => updateCarolingianThemeState(),
    enableToolbarLimitation: () => applyToolbarLimitation(),
    enableUnreadChatMark: () => updateUnreadTabMarks(),
    unreadMarkStyle: () => updateUnreadTabMarks(),
    enableCombatTabMark: () => updateUnreadTabMarks(),
    enableFullTimestamps: () => updateFullTimestamps(),
    enableFolderIndentation: () => updateFolderIndentation(),
    folderIndentWidth: () => updateFolderIndentation(),
    enableOwnershipMarkers: () => refreshOwnershipMarkers(),
    enableSceneNavigationMarkers: () => refreshSceneNavigationMarkers(),
    enableOfflinePlayerColors: () => ui.players?.render(),
    clientEnablePausedBorder: () => updatePausedBorder(),
    enableUnrolledFirst: () => refreshTrackers(),

    // World settings
    enableCarolingianTheme: () => updateCarolingianThemeState(),
    enableSceneNavName: updateTabTitle,
    enableChatScrollFix: value => (value ? enableChatScrollFix() : disableChatScrollFix()),
    enableHidePrivateGMRolls: rerenderChat,
    enableTypingIndicator: () => updateTypingIndicator(),
    typingIndicatorPlayersSee: () => updateTypingIndicator(),
    enableRevealObservableTokens: () => refreshRevealObservableTokens(),
    revealObservableTokensLevel: () => refreshRevealObservableTokens(),
    enableActorDispositionColors: () => ui.actors?.render(),
    readableTextSize: () => updateReadableTextSize(),
    readableTextSizeChat: () => updateReadableTextSize(),
    enableSidebarNameWrap: value => (value ? enableSidebarNameWrap() : disableSidebarNameWrap()),
    enableClearSceneToggles: () => updateClearSceneToggles(),
    enableFilePickerThumbnails: () => initFilePickerThumbnails(),
    enableCompactFilePicker: () => initCompactFilePicker(),
    enableExpandFoldersForPlayers: () => updateExpandFoldersForPlayers(),
    enableCleanSheetTitles: () => refreshSheetTitles(),
    cleanSheetTitles_format: () => refreshSheetTitles(),
    enableSheetPopoutButton: onSheetPopoutChange,
    enableTemplateFadeDuringAnimations: () => updateTemplateFade(),
    templateFadeOpacity: () => updateTemplateFade(),
    enableShowRegionsWithoutAnimations: () => refreshShowRegionsWithoutAnimations(),
    enableSharedTemplatePreviews: () => updateSharedTemplatePreviews(),
    sharedTemplatePreviewsFromGM: () => updateSharedTemplatePreviews(),
    enableClearTargetsButton: rebuildSceneControls,
    enableTokenHudSize: () => refreshTokenHudSize(),
    enableWildcardImagePicker: () => refreshWildcardImagePicker(),
    enablePausedBorder: () => updatePausedBorder(),
    pausedBorderColor: () => updatePausedBorder(),
    hideDefeatedCombatants: () => refreshTrackers(),
    hideEnemiesInTracker: () => updateHiddenEnemies(),
    debugMode: value => log(`Debug mode ${value ? "enabled" : "disabled"}`)
});
