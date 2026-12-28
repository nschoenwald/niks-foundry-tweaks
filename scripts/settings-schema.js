/**
 * Dashboard schema of Nik's Foundry Tweaks: tabs → sections → settings.
 *
 * Registered in `main.js` (`registerSettings(MODULE_ID, …)`). Core registers first, so its tab and section ids,
 * labels and order are the base that add-ons merge into: add-ons reuse these ids to put their settings in the same
 * places (e.g. "personalPreferences", "uiVisuals", "canvasTokens", "combatFlow", "utilities").
 *
 * Entry metadata as in the add-ons: `introduced`, `pairedWith`, `docs`, `keywords`, `parentKey`, `homeTab`, `unavailableWith`,
 * `requiresModule`, `condition`, `list`, `statusPicker`, `choicePicker` (see `settings-choice-picker.js`).
 *
 * @introduced v14.0.0
 * @updated v14.41.0 (Combat section in Personal Preferences)
 * @updated v14.30.0 (every feature has a `kind`; Fixes section; speaker modes name their `offValue`)
 */
import { getExtensions } from "./settings-registry.js";

/**
 * Readable Text Size in chat cards needs an add-on that styles its system's chat cards.
 * @returns {boolean}
 */
const readableTextChatSupported = () => getExtensions("readableTextSize").some(ext => ext.chat);

/**
 * @returns {object[]} The tabs of this module's dashboard schema.
 */
export function getSettingsSchema() {
    return [
        {
            id: "personalPreferences",
            order: 0,
            label: "Personal Preferences",
            icon: "fa-solid fa-user-gear",
            description: "Settings for your own screen only. Turn features on or off for yourself without affecting other players or the GM.",
            sections: [
                {
                    id: "clientVisuals",
                    title: "Interface & Visual Enhancements",
                    icon: "fa-solid fa-wand-magic-sparkles",
                    settings: [
                        {
                            key: "clientEnableCarolingianTheme",
                            introduced: "14.0.0",
                            pairedWith: "enableCarolingianTheme",
                            name: "Carolingian UI Theme Harmony",
                            hint: "Automatically adopts Carolingian UI's active color theme and styling across the dashboard, floating HUD banners, damage prompts, and combat placeholders (only active when Carolingian UI is enabled).",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            requiresModule: "crlngn-ui"
                        },
                        {
                            key: "clientReadableTextSize",
                            introduced: "14.0.0",
                            pairedWith: "readableTextSize",
                            name: "Readable Text Size",
                            hint: "Overrides the GM's Readable Text Size on your screen: larger body text with more space between lines in journal pages and, with a system add-on such as Nik's DnD5e Tweaks, descriptions on sheets and in tooltips.",
                            type: "Select",
                            default: "world",
                            choices: [
                                { value: "world", label: "Use World Setting" },
                                { value: "off", label: "Off (System Default)" },
                                { value: "comfortable", label: "Comfortable" },
                                { value: "large", label: "Large" }
                            ],
                            overridesWorld: true,
                            scope: "client"
                        },
                        {
                            key: "clientReadableTextSizeChat",
                            introduced: "14.0.0",
                            pairedWith: "readableTextSizeChat",
                            name: "Readable Text Size in Chat Cards",
                            hint: "Overrides the GM's choice for enlarging item and spell descriptions inside chat cards on your screen.",
                            condition: readableTextChatSupported,
                            type: "Select",
                            default: "world",
                            choices: [
                                { value: "world", label: "Use World Setting" },
                                { value: "on", label: "On" },
                                { value: "off", label: "Off" }
                            ],
                            overridesWorld: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableSceneNavName",
                            introduced: "14.0.0",
                            pairedWith: "enableSceneNavName",
                            name: "Sync Browser Tab Title",
                            hint: "Syncs your browser tab title with the viewed scene name (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableSheetPopoutButton",
                            introduced: "14.0.0",
                            pairedWith: "enableSheetPopoutButton",
                            name: "Sheet Pop-out Button",
                            hint: "Shows the ↗ pop-out button on character and item sheet headers (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableContextMenuStyling",
                            introduced: "14.0.0",
                            pairedWith: "enableContextMenuStyling",
                            name: "Context Menu Styling",
                            hint: "Color-codes destructive (Delete in red), additive (Duplicate in green), and privacy actions (Make Private / Reveal in violet) in right-click context menus (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableTypingIndicator",
                            introduced: "14.26.0",
                            pairedWith: "enableTypingIndicator",
                            name: "Typing Indicator",
                            hint: "Shows who is typing a chat message, and tells the others when you type. Turn it off to do neither (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableClearSceneToggles",
                            introduced: "14.3.0",
                            pairedWith: "enableClearSceneToggles",
                            name: "Clearer Scene Control Toggles",
                            hint: "Makes on/off toggles and the selected tool in the left scene controls toolbar easy to spot on your screen (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableFilePickerThumbnails",
                            introduced: "14.13.0",
                            pairedWith: "enableFilePickerThumbnails",
                            name: "Image Thumbnails",
                            hint: "Shows small thumbnails, stored in your browser, instead of the full-size images in the file picker, the sidebar directories and compendium windows (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "filePickerThumbnailsMaxMB",
                            introduced: "14.14.0",
                            name: "Thumbnail Storage Limit (MB)",
                            hint: "How much space image thumbnails may take in this browser (default 1024 MB, about 50,000 to 100,000 thumbnails). When it is full, the thumbnails you haven't seen for the longest time are deleted and made again when needed.",
                            type: "Number",
                            min: 16, step: 1,
                            default: 1024,
                            scope: "client",
                            parentKey: "clientEnableFilePickerThumbnails"
                        },
                        {
                            key: "clientEnableExpandFoldersForPlayers",
                            introduced: "14.25.0",
                            pairedWith: "enableExpandFoldersForPlayers",
                            name: "Expand Sidebar Folders",
                            hint: "Starts with all folders in the sidebar directories and the Compendium tab open on your screen (if enabled by the GM). Has no effect for GMs.",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "enableToolbarLimitation",
                            kind: "interface",
                            introduced: "14.0.0",
                            homeTab: "uiVisuals",
                            docs: "toolbar-limitation",
                            keywords: ["scene controls", "scroll"],
                            name: "Toolbar Limitation",
                            hint: "Scene controls toolbars that don't fit the screen's height become scrollable, with arrows at the ends, instead of being cut off.",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "enableUnreadChatMark",
                            kind: "interface",
                            introduced: "14.41.0",
                            homeTab: "uiVisuals",
                            docs: "unread-chat-mark",
                            keywords: ["notification", "pip", "new message", "unread", "sidebar"],
                            name: "Unread Chat Mark",
                            hint: "Keeps the Chat tab marked after a new message until you look at the chat, instead of for three seconds. Your own messages don't mark it.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksLittleDetails"
                        },
                        {
                            key: "unreadMarkStyle",
                            introduced: "14.41.0",
                            name: "Mark Style",
                            hint: "How unread tabs are marked. Also used for the New Encounter Mark on the Combat tab.",
                            type: "Select",
                            default: "pip",
                            choices: [
                                { value: "pip", label: "Small dot" },
                                { value: "button", label: "Highlighted button" }
                            ],
                            scope: "client",
                            parentKey: "enableUnreadChatMark"
                        },
                        {
                            key: "enableFullTimestamps",
                            kind: "interface",
                            introduced: "14.41.0",
                            homeTab: "uiVisuals",
                            docs: "full-date-on-chat-timestamps",
                            keywords: ["time", "date", "timestamp", "chat", "tooltip"],
                            name: "Full Date on Chat Timestamps",
                            hint: "Hover the \"5m ago\" of a chat message to see its full date and time.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksLittleDetails"
                        },
                        {
                            key: "enableFolderIndentation",
                            kind: "interface",
                            introduced: "14.41.0",
                            homeTab: "uiVisuals",
                            docs: "folder-indentation--colors",
                            keywords: ["sidebar", "folders", "padding", "directory", "compendium", "color"],
                            name: "Folder Indentation & Colors",
                            hint: "Sets how far folder contents are indented in the sidebar and in compendium windows, and closes each open folder with a line in its color.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksLittleDetails"
                        },
                        {
                            key: "folderIndentWidth",
                            introduced: "14.41.0",
                            name: "Indentation (px)",
                            hint: "Width of the indentation and of the closing line (default 4; Foundry uses 6 without a closing line).",
                            type: "Number",
                            min: 1,
                            max: 16,
                            step: 1,
                            default: 4,
                            scope: "client",
                            parentKey: "enableFolderIndentation"
                        },
                        {
                            key: "enableOwnershipMarkers",
                            kind: "interface",
                            introduced: "14.43.0",
                            homeTab: "uiVisuals",
                            docs: "ownership-markers",
                            keywords: ["permission", "ownership viewer", "permission viewer", "sidebar", "journal", "observer", "limited", "owner", "shared", "visible"],
                            name: "Ownership Markers (GM)",
                            hint: "Shows next to actors, items, journals, journal pages, macros, roll tables and cards which players can see them: one shape per access level, in the player's color. Click to change the ownership. Only for GMs.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "ownershipViewer"
                        },
                        {
                            key: "enableSceneNavigationMarkers",
                            kind: "interface",
                            introduced: "14.52.0",
                            homeTab: "uiVisuals",
                            docs: "scene-navigation-markers",
                            keywords: ["scene", "sidebar", "navigation bar", "toggle navigation", "directory", "compass"],
                            name: "Scene Navigation Markers (GM)",
                            hint: "A small compass on a scene in the sidebar shows that the scene always stays in the navigation bar, active or not. Only for GMs.",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "enableOfflinePlayerColors",
                            kind: "interface",
                            introduced: "14.43.0",
                            homeTab: "uiVisuals",
                            docs: "offline-player-colors",
                            keywords: ["player list", "inactive", "gray", "user color"],
                            name: "Offline Player Colors",
                            hint: "Players who are offline keep their color in the player list instead of turning gray.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "ownershipViewer"
                        },
                        {
                            key: "enableMenuClickOutside",
                            kind: "interface",
                            introduced: "14.41.0",
                            homeTab: "uiVisuals",
                            docs: "close-main-menu-by-clicking-outside",
                            keywords: ["escape", "main menu", "return to setup"],
                            name: "Close Main Menu by Clicking Outside",
                            hint: "A click anywhere outside the main menu (opened with Escape) closes it.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksLittleDetails"
                        },
                        {
                            key: "enableImageColorPalette",
                            kind: "interface",
                            introduced: "14.41.0",
                            homeTab: "uiVisuals",
                            docs: "colors-from-image",
                            keywords: ["palette", "scene", "background color", "player color", "avatar", "eyedropper"],
                            name: "Colors from Image",
                            hint: "Adds a palette button next to a scene's or level's background color and next to the player color. It offers colors from the background image or the avatar.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksLittleDetails"
                        },
                        {
                            key: "enableMacroEditor",
                            kind: "interface",
                            introduced: "14.41.0",
                            homeTab: "uiVisuals",
                            docs: "macro-editor-improvements",
                            keywords: ["macro", "apply", "save", "Ctrl+S", "window size"],
                            name: "Macro Editor Improvements",
                            hint: "Adds an Apply button (and Ctrl+S) that saves a macro without closing it, and opens the macro editor in the size you last gave it.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksLittleDetails"
                        },
                        {
                            key: "enableRememberWindows",
                            kind: "interface",
                            introduced: "14.51.0",
                            homeTab: "uiVisuals",
                            docs: "remember-windows",
                            keywords: ["sheet", "journal", "position", "size", "window", "reopen", "layout"],
                            name: "Remember Windows",
                            hint: "Sheets and journals open where you last moved them, in the size you last gave them, also after a reload. Kept in this browser.",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnablePausedBorder",
                            introduced: "14.41.0",
                            pairedWith: "enablePausedBorder",
                            name: "Paused Game Border",
                            hint: "Shows the colored border on your screen while the game is paused (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        }
                    ]
                },
                {
                    id: "clientCanvas",
                    title: "Canvas & Templates",
                    icon: "fa-solid fa-shapes",
                    settings: [
                        {
                            key: "clientEnableAutoanimationsTeleportUI",
                            introduced: "14.0.0",
                            pairedWith: "enableAutoanimationsTeleportUI",
                            name: "Enhanced Teleport Targeting UI",
                            hint: "Shows a floating HUD banner, ghost token preview, and allows pressing ESC to cancel when picking an Automated Animations or BLFX teleport destination (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableSharedTemplatePreviews",
                            introduced: "14.44.0",
                            pairedWith: "enableSharedTemplatePreviews",
                            name: "Shared Template Previews",
                            hint: "Shows the templates other users are placing on your screen before they are confirmed (if enabled by the GM). Your own are shared either way.",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableTemplateFadeDuringAnimations",
                            introduced: "14.16.0",
                            pairedWith: "enableTemplateFadeDuringAnimations",
                            name: "Fade Templates During Animations",
                            hint: "Draws a template's colored fill fainter on your screen while an animation plays on it (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableShowRegionsWithoutAnimations",
                            introduced: "14.38.0",
                            pairedWith: "enableShowRegionsWithoutAnimations",
                            name: "Show Regions When Animations Are Off",
                            hint: "If you turned off Sequencer's effects (or use Photosensitive Mode), spell areas that are normally only shown as an animation are drawn as regions on your screen while the animation plays for the others (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            requiresModule: "sequencer"
                        },
                        {
                            key: "clientEnableClearTargetsButton",
                            introduced: "14.0.0",
                            pairedWith: "enableClearTargetsButton",
                            name: "Clear Targets Token Control Button",
                            hint: "Shows the Clear Targets button in your Token Controls toolbar (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableAdaptiveInitialView",
                            introduced: "14.55.0",
                            pairedWith: "enableAdaptiveInitialView",
                            name: "Adaptive Initial View",
                            hint: "Scenes open with the zoom adjusted to the size of your window, so you see the part of the map the GM chose (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableDuplicateTokenWarning",
                            introduced: "14.42.0",
                            pairedWith: "enableDuplicateTokenWarning",
                            name: "Duplicate Token Warning",
                            hint: "Asks before you place a second token of a player character or a linked NPC on the same scene (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableInstantElevationSteps",
                            introduced: "14.45.0",
                            pairedWith: "enableInstantElevationSteps",
                            name: "Instant Elevation Steps",
                            hint: "Tokens jump straight to their new elevation (0 ft, 5 ft, 10 ft) instead of gliding through the values in between (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "clientEnableTokenHudSize",
                            introduced: "14.39.0",
                            pairedWith: "enableTokenHudSize",
                            name: "Token HUD Size",
                            hint: "Keeps the Token HUD (and the Tile and Drawing HUDs) between the sizes below on your screen, however far you zoom in or out (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "tokenHudSizeMin",
                            introduced: "14.39.0",
                            name: "Smallest HUD Size (%)",
                            hint: "How small the HUD may get when you zoom out, in percent of its normal size (default 75). Your interface scale in Foundry's settings is applied on top.",
                            type: "Number",
                            min: 25, max: 200, step: 5,
                            default: 75,
                            scope: "client",
                            parentKey: "clientEnableTokenHudSize"
                        },
                        {
                            key: "tokenHudSizeMax",
                            introduced: "14.39.0",
                            name: "Largest HUD Size (%)",
                            hint: "How large the HUD may get when you zoom in, in percent of its normal size (default 125). Set both to 100 for a HUD that never changes size.",
                            type: "Number",
                            min: 25, max: 400, step: 5,
                            default: 125,
                            scope: "client",
                            parentKey: "clientEnableTokenHudSize"
                        },
                        {
                            key: "clientEnableMovementActionText",
                            introduced: "14.27.0",
                            pairedWith: "enableMovementActionText",
                            name: "Movement Action Text",
                            hint: "Shows the name of a token's new movement action floating up from it on your screen (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        }
                    ]
                },
                {
                    id: "clientCombat",
                    title: "Combat",
                    icon: "fa-solid fa-swords",
                    settings: [
                        {
                            key: "enableUnrolledFirst",
                            kind: "interface",
                            introduced: "14.41.0",
                            homeTab: "combatFlow",
                            docs: "unrolled-combatants-first",
                            keywords: ["initiative", "combat tracker", "sort", "order"],
                            name: "Unrolled Combatants First",
                            hint: "Before a combat starts, your creatures that still need initiative are listed at the top of your combat tracker (for GMs: NPCs).",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "enableCombatTabMark",
                            kind: "interface",
                            introduced: "14.41.0",
                            homeTab: "combatFlow",
                            docs: "new-encounter-mark",
                            keywords: ["combat tracker", "notification", "alert", "sidebar"],
                            name: "New Encounter Mark",
                            hint: "Marks the Combat tab when someone else creates an encounter, until you look at it. Uses the Mark Style of the Unread Chat Mark.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "enableCombatTabSwitch",
                            kind: "workflow",
                            introduced: "14.41.0",
                            homeTab: "combatFlow",
                            docs: "switch-sidebar-tab-with-combat",
                            keywords: ["combat tracker", "chat", "sidebar"],
                            name: "Switch Sidebar Tab with Combat (GM)",
                            hint: "Opens the Combat tab when an encounter is created and the Chat tab when the combat starts. Only for GMs.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "combatTabSwitchCreated",
                            introduced: "14.41.0",
                            name: "Combat Tab When Created",
                            hint: "Opens the Combat tab when an encounter is created, unless the tracker is popped out.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            parentKey: "enableCombatTabSwitch"
                        },
                        {
                            key: "combatTabSwitchStarted",
                            introduced: "14.41.0",
                            name: "Chat Tab When Started",
                            hint: "Opens the Chat tab when the combat starts, if the Combat tab is open then.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            parentKey: "enableCombatTabSwitch"
                        },
                        {
                            key: "clientEnableCombatPopout",
                            introduced: "14.41.0",
                            pairedWith: "combatPopoutFor",
                            name: "Pop Out Combat Tracker",
                            hint: "Opens the combat tracker in its own window on your screen (if enabled by the GM).",
                            type: "Boolean",
                            default: true,
                            scope: "client"
                        },
                        {
                            key: "combatPopoutPlace",
                            introduced: "14.41.0",
                            name: "Window Position",
                            hint: "Where the window opens. Last position: where you left it (top right the first time).",
                            type: "Select",
                            default: "last",
                            choices: [
                                { value: "last", label: "Last position" },
                                { value: "top-left", label: "Top left" },
                                { value: "top-right", label: "Top right" },
                                { value: "bottom-left", label: "Bottom left" },
                                { value: "bottom-right", label: "Bottom right" }
                            ],
                            scope: "client",
                            parentKey: "clientEnableCombatPopout"
                        },
                        {
                            key: "enableClearTargetsOnTurnEnd",
                            kind: "workflow",
                            introduced: "14.41.0",
                            homeTab: "combatFlow",
                            docs: "clear-targets-after-your-turn",
                            keywords: ["target", "targets", "turn", "untarget"],
                            name: "Clear Targets After Your Turn",
                            hint: "Clears your targets when the turn of a creature you play ends (for GMs: every turn, also of player characters), so the next creature doesn't start with them.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "restoreTargetsOnTurnStart",
                            introduced: "14.41.0",
                            name: "Restore Targets Next Turn",
                            hint: "Gives a creature the targets from its last turn back when its next turn starts. Skips targets that are defeated, gone or out of sight, and does nothing if you already target something.",
                            type: "Boolean",
                            default: false,
                            scope: "client",
                            parentKey: "enableClearTargetsOnTurnEnd"
                        },
                        {
                            key: "enableSelectTokenOnTurn",
                            kind: "workflow",
                            introduced: "14.41.0",
                            homeTab: "combatFlow",
                            docs: "select--show-the-current-combatant",
                            keywords: ["select", "control", "token", "turn", "current combatant"],
                            name: "Select the Current Combatant",
                            hint: "Selects a creature's token when its turn starts: your own for players, NPCs for GMs.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "selectTokenOnTurnPCs",
                            introduced: "14.41.0",
                            name: "Player Characters Too (GM)",
                            hint: "GMs also get the tokens of player characters selected on their turns.",
                            type: "Boolean",
                            default: true,
                            scope: "client",
                            parentKey: "enableSelectTokenOnTurn"
                        },
                        {
                            key: "enablePanToTokenOnTurn",
                            kind: "workflow",
                            introduced: "14.41.0",
                            homeTab: "combatFlow",
                            docs: "select--show-the-current-combatant",
                            keywords: ["pan", "camera", "center", "view", "turn", "current combatant"],
                            name: "Pan to the Current Combatant",
                            hint: "Moves your view to the creature whose turn starts, if you can see it and it isn't near the center of your screen already.",
                            type: "Boolean",
                            default: false,
                            scope: "client",
                            unavailableWith: "monksCombatDetails"
                        }
                    ]
                }
            ]
        },
        {
            id: "uiVisuals",
            order: 10,
            label: "UI & Visuals",
            icon: "fa-solid fa-palette",
            description: "The interface: sidebar, sheets, windows and the chat log.",
            sections: [
                {
                    id: "uiGeneral",
                    title: "General Interface",
                    icon: "fa-solid fa-desktop",
                    settings: [
                        {
                            key: "enableSceneNavName",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "sync-browser-tab-title",
                            keywords: ["browser title"],
                            name: "Sync Browser Tab Title",
                            hint: "Keeps the browser tab title dynamically in sync with the name of the scene the client is currently viewing.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableActorDispositionColors",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "actor-directory-disposition-dots",
                            keywords: ["friendly", "hostile", "neutral", "sidebar"],
                            name: "Actor Directory Disposition Dots",
                            hint: "Adds a colored dot next to each actor name in the Actors sidebar to indicate their default token disposition (Friendly, Neutral, Hostile, or Secret).",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "readableTextSize",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "readable-text-size",
                            keywords: ["font size", "accessibility", "bigger text", "line height"],
                            name: "Readable Text Size",
                            hint: "Default size for the body text of journal pages, with more space between lines. System add-ons such as Nik's DnD5e Tweaks apply it to descriptions on sheets and in tooltips too. The rest of the interface keeps its size. Players can override it under Personal Preferences.",
                            type: "Select",
                            default: "comfortable",
                            choices: [
                                { value: "off", label: "Off (System Default)" },
                                { value: "comfortable", label: "Comfortable" },
                                { value: "large", label: "Large" }
                            ],
                            scope: "world"
                        },
                        {
                            key: "readableTextSizeChat",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "readable-text-size",
                            name: "Readable Text Size in Chat Cards",
                            hint: "Also enlarges item and spell descriptions inside chat cards. Cards become taller. Players can override it under Personal Preferences.",
                            condition: readableTextChatSupported,
                            type: "Boolean",
                            default: false,
                            scope: "world"
                        },
                        {
                            key: "enableSidebarNameWrap",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "sidebar-multi-line-names",
                            keywords: ["long names", "sidebar"],
                            name: "Sidebar Multi-line Names",
                            hint: "Allows long document names in the right sidebar (Actors, Items, Scenes, etc.) to wrap onto multiple lines instead of being cut off.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableExpandFoldersForPlayers",
                            kind: "interface",
                            introduced: "14.25.0",
                            docs: "expand-sidebar-folders-for-players",
                            keywords: ["folder", "sidebar", "collapse", "open", "directory", "compendium"],
                            name: "Expand Sidebar Folders for Players",
                            hint: "Players start with every folder in the sidebar directories (Actors, Items, Journal…) and the Compendium tab open, since they usually see only a few documents. Folders they close stay closed until the next reload, and new folders start open. GMs are not affected. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableFilePickerThumbnails",
                            kind: "interface",
                            introduced: "14.13.0",
                            docs: "image-thumbnails",
                            keywords: ["file picker", "image browser", "thumbnails", "performance", "s3", "sidebar", "compendium", "portraits", "file picker thumbnails"],
                            name: "Image Thumbnails",
                            hint: "The file picker's tile and thumbnail views, the sidebar directories (Actors, Items, …) and compendium windows show small thumbnails instead of scaling down the full-size images. Each browser downloads an image once, shrinks it and keeps the thumbnail, so folders and lists with many large images or portraits open and scroll much faster the next time. Each player sets how much space they may take under Personal Preferences. \"Refresh Thumbnails\" in the picker's ⋮ menu remakes them for the current folder. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableCompactFilePicker",
                            kind: "interface",
                            introduced: "14.10.0",
                            docs: "compact-file-picker",
                            keywords: ["file picker", "image browser", "tiles", "favorites", "resize"],
                            name: "Compact File Picker",
                            hint: "Makes the file picker resizable (it remembers its size) and less tall: tabs, bucket, search and display mode buttons, and upload and selected file each take one row, and favorites show one line until you hover over them. Adds a Small Tiles view with tiles two thirds the size of the regular ones.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableFolderCopyMove",
                            kind: "interface",
                            introduced: "14.4.0",
                            docs: "copy--move-to-folder",
                            keywords: ["folder", "sidebar", "right-click", "duplicate", "compendium"],
                            name: "Copy & Move to Folder",
                            hint: "Adds Copy to Folder and Move to Folder to the right-click menu of scenes, actors, items, journals, roll tables, cards, playlists and macros in the sidebar, and of entries in unlocked compendiums. Both open a list of the directory's folders. A copy keeps its name in another folder and is called \"Copy of …\" in the same folder. Players can use it on documents they own.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableSceneThumbnailEditor",
                            kind: "interface",
                            introduced: "14.53.0",
                            docs: "scene-thumbnail-editor",
                            keywords: ["scene", "thumbnail", "crop", "zoom", "sidebar", "right-click", "preview image"],
                            name: "Scene Thumbnail Editor",
                            hint: "Adds Adjust Thumbnail to the right-click menu of scenes in the sidebar, for GMs. It opens a window with the whole scene, where you drag and zoom a frame around the part to show as the thumbnail.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableClearSceneToggles",
                            kind: "interface",
                            introduced: "14.3.0",
                            docs: "clearer-scene-control-toggles",
                            keywords: ["scene controls", "toolbar", "toggle", "snap to grid", "accessibility"],
                            name: "Clearer Scene Control Toggles",
                            hint: "Makes on/off toggles in the left scene controls toolbar (such as Force Snap to Grid Vertices or Unconstrained Movement) easy to tell apart: off toggles and unselected tools are dimmed, on toggles get a colored ring and dot, the selected tool (Select, Draw Walls…) a colored ring, and hovering no longer changes the look. Adapts to Carolingian UI. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "disconnectWarningDelay",
                            introduced: "14.6.0",
                            name: "Disconnect Warning Delay (Seconds)",
                            hint: "How many seconds the connection has to stay lost before the warning is shown (0 to 60, default 5). 0 shows it right away, as in core. Foundry still reloads the page when a reconnect takes 5 seconds or longer, whatever this is set to.",
                            type: "Number",
                            min: 0, max: 60, step: 1,
                            default: 5,
                            scope: "world",
                            parentKey: "enableDelayedDisconnectWarning"
                        },
                        {
                            key: "enableContextMenuStyling",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "context-menu-styling",
                            keywords: ["right-click", "delete"],
                            name: "Context Menu Styling",
                            hint: "Color-codes destructive (Delete in red), additive (Duplicate in green), and privacy actions (Make Private / Reveal in violet) across right-click context menus in sheets, sidebars, and chat cards, with full light and dark mode support.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableCarolingianTheme",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "carolingian-ui-theme-harmony",
                            name: "Carolingian UI Theme Harmony",
                            hint: "Harmonizes Nik's Tweaks styling with Carolingian UI, automatically adopting its active color theme (Carolingian Teal, Royal Blood, Dark Sorcery, etc.) across the settings dashboard, floating HUD banners, damage prompts, and toggles, while adjusting HUD banner positioning for top scene navigation.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            requiresModule: "crlngn-ui"
                        },
                        {
                            key: "enablePausedBorder",
                            kind: "interface",
                            introduced: "14.41.0",
                            docs: "paused-game-border",
                            keywords: ["pause", "game paused", "border", "glow"],
                            name: "Paused Game Border",
                            hint: "Shows a colored glow around the screen while the game is paused. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: false,
                            scope: "world",
                            unavailableWith: "monksLittleDetails"
                        },
                        {
                            key: "pausedBorderColor",
                            introduced: "14.41.0",
                            name: "Border Color",
                            hint: "Color of the border while the game is paused.",
                            type: "Color",
                            default: "#4dd0e1",
                            scope: "world",
                            parentKey: "enablePausedBorder"
                        }
                    ]
                },
                {
                    id: "uiSheets",
                    title: "Sheets & Items",
                    icon: "fa-solid fa-file-lines",
                    settings: [
                        {
                            key: "enableCleanSheetTitles",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "clean-sheet-window-titles",
                            keywords: ["window title"],
                            name: "Clean Sheet Window Titles",
                            hint: "Removes the verbose type prefix (e.g. \"Non Player Character:\") from document sheet window titles, showing just the document name.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "cleanSheetTitles_format",
                            introduced: "14.0.0",
                            name: "Sheet Title Format",
                            hint: "How to display document sheet window titles. \"Name Only\" shows just the name (e.g. \"Goblin\"). \"Type: Name\" adds a prefix (e.g. \"Non Player Character: Goblin\"). \"Name (Type)\" adds a suffix (e.g. \"Goblin (Non Player Character)\").",
                            type: "Select",
                            default: "name",
                            choices: [
                                { value: "name", label: "Name Only" },
                                { value: "prefix", label: "Type: Name" },
                                { value: "suffix", label: "Name (Type)" }
                            ],
                            scope: "world",
                            parentKey: "enableCleanSheetTitles"
                        },
                        {
                            key: "enableSheetPopoutButton",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "sheet-pop-out-button",
                            name: "Sheet Pop-out Button",
                            hint: "Adds a one-click pop-out button (↗) to the header of Actor and Item sheets to detach into a separate window without the 3-dot menu.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        }
                    ]
                },
                {
                    id: "chatLog",
                    title: "Chat Log",
                    icon: "fa-solid fa-comments",
                    settings: [
                        {
                            key: "enableHidePrivateGMRolls",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "hide-private-gm-rolls-from-players",
                            keywords: ["whisper", "blind roll", "secret roll"],
                            name: "Hide Private GM Rolls from Players",
                            hint: "Completely hides whispered, private, and blind rolls made by the GM from players in the chat log, rather than displaying an empty placeholder card with hidden contents.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableTypingIndicator",
                            kind: "interface",
                            introduced: "14.26.0",
                            docs: "typing-indicator",
                            keywords: ["typing", "chat", "notification", "is typing"],
                            name: "Typing Indicator",
                            hint: "Shows \"Name is typing…\" above the chat input while others write a chat message. Nothing is shown while someone writes a whisper or a private, self or blind message. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "cgmp"
                        },
                        {
                            key: "typingIndicatorPlayersSee",
                            introduced: "14.26.0",
                            name: "Players See Who Is Typing",
                            hint: "When off, only GMs see the typing indicator. Players' typing is still shown to the GMs.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            parentKey: "enableTypingIndicator"
                        },
                        {
                            key: "gmSpeakerMode",
                            offValue: "default",
                            kind: "workflow",
                            introduced: "14.26.0",
                            docs: "chat-speaker-modes",
                            keywords: ["speaker", "in character", "out of character", "IC", "OOC", "speak as", "token selected"],
                            name: "GM Speaker Mode",
                            hint: "Who the GM's typed chat messages speak as. Disable GM speaking as PC: a message typed while a player character's token is selected comes from the GM instead. Force in-character: messages come from your assigned character, even out-of-character ones. Always out-of-character: messages always come from you, never from a token. Use assigned character when in-character: in-character messages come from your assigned character instead of the selected token. Rolls and cards are never changed.",
                            type: "Select",
                            default: "disableGmAsPc",
                            choices: [
                                { value: "default", label: "Default" },
                                { value: "disableGmAsPc", label: "Disable GM speaking as PC" },
                                { value: "forceInCharacter", label: "Force in-character" },
                                { value: "alwaysOoc", label: "Always out-of-character" },
                                { value: "assignedWhenInCharacter", label: "Use assigned character when in-character" }
                            ],
                            scope: "world",
                            unavailableWith: "cgmp"
                        },
                        {
                            key: "playerSpeakerMode",
                            offValue: "default",
                            kind: "workflow",
                            introduced: "14.26.0",
                            docs: "chat-speaker-modes",
                            keywords: ["speaker", "in character", "out of character", "IC", "OOC", "speak as", "assigned character"],
                            name: "Player Speaker Mode",
                            hint: "Who players' typed chat messages speak as. Force in-character: messages come from their assigned character, even out-of-character ones. Always out-of-character: messages always come from the player, never from a token. Use assigned character when in-character: in-character messages come from their assigned character instead of the selected token. Rolls and cards are never changed.",
                            type: "Select",
                            default: "default",
                            choices: [
                                { value: "default", label: "Default" },
                                { value: "forceInCharacter", label: "Force in-character" },
                                { value: "alwaysOoc", label: "Always out-of-character" },
                                { value: "assignedWhenInCharacter", label: "Use assigned character when in-character" }
                            ],
                            scope: "world",
                            unavailableWith: "cgmp"
                        },
                        {
                            key: "enableHiddenTokenMessages",
                            kind: "workflow",
                            introduced: "14.26.0",
                            docs: "hide-messages-from-hidden-tokens",
                            keywords: ["hidden token", "blind", "whisper", "secret", "roll", "invisible"],
                            name: "Hide Messages from Hidden Tokens",
                            hint: "Rolls, cards and chat messages the GM creates for a hidden token are whispered to the GMs. In-character messages become out-of-character messages from the GM instead (the GM probably forgot to deselect the token). Messages the GM already whispered to someone keep their recipients.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "cgmp"
                        }
                    ]
                }
            ]
        },
        {
            id: "canvasTokens",
            order: 20,
            label: "Canvas & Tokens",
            icon: "fa-solid fa-map",
            description: "Tokens, targeting and placing things on the canvas.",
            sections: [
                {
                    id: "tokens",
                    title: "Tokens & Token HUD",
                    icon: "fa-solid fa-chess-knight",
                    settings: [
                        {
                            key: "enableClearTargetsButton",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "clear-targets-token-control-button",
                            keywords: ["untarget", "deselect"],
                            name: "Clear Targets Token Control Button",
                            hint: "Adds a button to the Token Controls toolbar that removes targets. For players, it removes their own targets; for GMs, it removes targets for both themselves and all connected players.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "disableUndergroundTokenHiding",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "disable-underground-token-hiding",
                            keywords: ["elevation", "burrow"],
                            name: "Disable Underground Token Hiding",
                            hint: "Prevents tokens with negative elevation from disappearing behind the scene background layer.",
                            type: "Boolean",
                            default: false,
                            scope: "world",
                            requiresReload: true
                        },
                        {
                            key: "enableInstantElevationSteps",
                            kind: "interface",
                            introduced: "14.45.0",
                            docs: "instant-elevation-steps",
                            keywords: ["elevation", "Q", "E", "ascend", "descend", "fly", "animation"],
                            name: "Instant Elevation Steps",
                            hint: "A token whose elevation changes without moving across the map (Q and E, the Token HUD) jumps straight to the new elevation instead of gliding through every value in between. Users can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableMultiTokenHud",
                            kind: "workflow",
                            introduced: "14.27.0",
                            docs: "multi-token-status--movement",
                            keywords: ["Token HUD", "status effect", "condition", "movement action", "multiple tokens", "selected tokens", "Multi Token Status"],
                            name: "Multi-Token Status & Movement",
                            hint: "With several tokens selected, a status effect or movement action picked in the Token HUD applies to all of them. Each token gets the same state as the one whose HUD you used, so tokens that started out different end up the same.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "multistatus"
                        },
                        {
                            key: "enableDuplicateTokenWarning",
                            kind: "workflow",
                            introduced: "14.42.0",
                            docs: "duplicate-token-warning",
                            keywords: ["second token", "twice", "copy", "paste", "drag", "drop", "player character", "linked", "replace", "keep both"],
                            name: "Duplicate Token Warning",
                            hint: "Asks when you drag or paste a token of a player character or a linked NPC onto a scene where it already has one: keep the new token, keep both, or cancel. Unlinked NPCs, summons and tokens created by other modules never ask. Users can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableTokenHudSize",
                            kind: "interface",
                            introduced: "14.39.0",
                            docs: "token-hud-size",
                            keywords: ["Token HUD", "Tile HUD", "zoom", "scale", "tiny", "small", "buttons"],
                            name: "Token HUD Size",
                            hint: "Foundry scales the Token HUD with the canvas zoom, so its buttons get tiny when zoomed out and huge when zoomed in. This keeps it (and the Tile and Drawing HUDs) between a smallest and a largest size, which each player can set. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableWildcardImagePicker",
                            kind: "workflow",
                            introduced: "14.46.0",
                            docs: "wildcard-image-picker",
                            keywords: ["Token HUD", "wildcard", "random image", "token image", "alternate image", "variant", "token art", "Token HUD Wildcard"],
                            name: "Wildcard Image Picker",
                            hint: "Tokens whose actor uses wildcard (random) token images get a Token HUD button that shows all of them to pick from, as small thumbnails. Right-click the button for a random one. The prototype token can set a default image used instead of a random one when the token is placed. File names can set the token's size: _width2_, _height2_, _scale1.5_, _anchor0.5_, _alpha0.8_.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "tokenHudWildcard"
                        },
                        {
                            key: "enableMovementActionText",
                            kind: "interface",
                            introduced: "14.27.0",
                            docs: "movement-action-text",
                            keywords: ["movement action", "fly", "swim", "burrow", "climb", "scrolling text", "floating text"],
                            name: "Movement Action Text",
                            hint: "When a token's movement action changes (Walk, Fly, Swim, Burrow…), its name floats up from the token for everyone who can see it. Follows Foundry's Scrolling Status Text setting. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "multistatus"
                        },
                        {
                            key: "enableRevealObservableTokens",
                            kind: "workflow",
                            introduced: "14.28.0",
                            docs: "reveal-observable-tokens",
                            keywords: ["vision", "visibility", "observer", "owner", "permission", "fog", "hidden", "companion", "familiar", "hatched"],
                            name: "Reveal Observable Tokens",
                            hint: "Players always see the tokens of actors they can observe, even where their vision doesn't reach. Tokens they couldn't see otherwise are hatched. Tokens hidden by the GM stay hidden.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "reveal-observable-tokens"
                        },
                        {
                            key: "revealObservableTokensLevel",
                            introduced: "14.28.0",
                            name: "Required Permission",
                            hint: "The permission a player needs on the actor for its tokens to be revealed.",
                            type: "Select",
                            default: "OBSERVER",
                            choices: [
                                { value: "OBSERVER", label: "Observer or Owner" },
                                { value: "OWNER", label: "Owner only" }
                            ],
                            scope: "world",
                            parentKey: "enableRevealObservableTokens"
                        },
                        {
                            key: "enableHideNpcHpNumbers",
                            kind: "interface",
                            introduced: "14.26.0",
                            docs: "hide-npc-damage--healing-numbers",
                            keywords: ["scrolling text", "damage numbers", "floating numbers", "HP", "hit points", "NPC", "monster", "RPG Damage Numbers", "token ring"],
                            name: "Hide NPC Damage & Healing Numbers",
                            hint: "Players don't see the floating damage and healing numbers over tokens that no player owns, so they can't tell how hurt a monster is. Also covers RPG Damage Numbers, and with Nik's DnD5e Tweaks the damage and healing flash of dynamic token rings. GMs still see everything.",
                            type: "Boolean",
                            default: false,
                            scope: "world",
                            unavailableWith: "cgmp"
                        },
                        {
                            key: "hideNpcHpNumbersMode",
                            introduced: "14.26.0",
                            name: "Numbers to Hide",
                            hint: "Which numbers players don't see on NPC tokens. Temporary hit points count as healing.",
                            type: "Select",
                            default: "both",
                            choices: [
                                { value: "both", label: "Damage and healing" },
                                { value: "damage", label: "Damage only" },
                                { value: "healing", label: "Healing only" }
                            ],
                            scope: "world",
                            parentKey: "enableHideNpcHpNumbers"
                        }
                    ]
                },
                {
                    id: "templates",
                    title: "Templates & Placement",
                    icon: "fa-solid fa-shapes",
                    settings: [
                        {
                            key: "enableAutoanimationsTeleportUI",
                            kind: "interface",
                            introduced: "14.0.0",
                            docs: "enhanced-teleport-targeting-ui-automated-animations-blfx",
                            keywords: ["Misty Step", "Dimension Door", "teleport", "Automated Animations", "BLFX", "Boss Loot"],
                            name: "Enhanced Teleport Targeting UI (Autoanimations, BLFX)",
                            hint: "When picking a teleport destination with an Automated Animations teleport preset or a Boss Loot FX (BLFX) teleport (e.g. Misty Step, Dimension Door), adds a floating screen banner with live range/distance readout, a ghost token preview under the cursor showing valid/invalid placement, and allows pressing ESC to cancel.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableSharedTemplatePreviews",
                            kind: "interface",
                            introduced: "14.44.0",
                            docs: "shared-template-previews",
                            keywords: ["template", "region", "preview", "broadcast", "placement", "area of effect", "cone", "Template Preview Broadcast"],
                            name: "Shared Template Previews",
                            hint: "While someone places a spell template, everyone on the same scene and level sees it move before it is confirmed. Users need Foundry's Show Ruler permission to share theirs. Players can hide other users' previews for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "templatePreviewBroadcast"
                        },
                        {
                            key: "sharedTemplatePreviewsFromGM",
                            introduced: "14.44.0",
                            name: "Show GM Previews to Players",
                            hint: "When off, only other GMs see where a GM is placing a template. Templates attached to a hidden token are never shown to players before they are placed.",
                            type: "Boolean",
                            default: false,
                            scope: "world",
                            parentKey: "enableSharedTemplatePreviews",
                            unavailableWith: "templatePreviewBroadcast"
                        },
                        {
                            key: "enableTemplateFadeDuringAnimations",
                            kind: "interface",
                            introduced: "14.16.0",
                            docs: "fade-templates-during-animations",
                            keywords: ["template", "region", "opacity", "transparent", "Sequencer", "Automated Animations", "BLFX", "Boss Loot"],
                            name: "Fade Templates During Animations",
                            hint: "While a Sequencer animation (Automated Animations, Boss Loot FX and others) plays on a template, its colored fill is drawn fainter so the animation isn't hidden behind it. The fill comes back when the animation ends. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "templateFadeOpacity",
                            introduced: "14.16.0",
                            name: "Fill Opacity During Animations (%)",
                            hint: "How visible the template's fill stays while an animation plays on it, as a percentage of its normal opacity (0 to 100, default 25). 0 hides it.",
                            type: "Number",
                            min: 0, max: 100, step: 1,
                            default: 25,
                            scope: "world",
                            parentKey: "enableTemplateFadeDuringAnimations"
                        },
                        {
                            key: "enableShowRegionsWithoutAnimations",
                            kind: "interface",
                            introduced: "14.38.0",
                            docs: "show-regions-when-animations-are-off",
                            keywords: ["template", "region", "visibility", "performance", "Photosensitive", "Sequencer", "Automated Animations", "BLFX", "Boss Loot"],
                            name: "Show Regions When Animations Are Off",
                            hint: "For players who turned off Sequencer's effects (e.g. on a slow computer) or use Photosensitive Mode: a spell area whose region is hidden from them, but has an animation playing on it, is shown as a region on their screen while the animation plays. Everyone else sees no change. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            requiresModule: "sequencer"
                        },
                        {
                            key: "enableBlfxAnimationOpacity",
                            kind: "interface",
                            introduced: "14.20.0",
                            docs: "boss-loot-fx-animation-opacity",
                            keywords: ["BLFX", "Boss Loot", "opacity", "transparent", "alpha", "Sequencer", "animation"],
                            name: "Boss Loot FX Animation Opacity",
                            hint: "Plays Boss Loot FX (BLFX) animations at a set percentage of their normal opacity, so tokens, templates and the map stay visible underneath. Applies to animations started after the change; looping animations already on the scene keep their opacity.",
                            type: "Boolean",
                            default: false,
                            scope: "world",
                            requiresModule: "boss-loot-assets-premium"
                        },
                        {
                            key: "blfxAnimationOpacity",
                            introduced: "14.20.0",
                            name: "Opacity (%)",
                            hint: "Opacity of Boss Loot FX animations as a percentage of their normal opacity (0 to 100, default 75). BLFX's own opacity and fade-ins scale with it.",
                            type: "Number",
                            min: 0, max: 100, step: 1,
                            default: 75,
                            scope: "world",
                            parentKey: "enableBlfxAnimationOpacity",
                            requiresModule: "boss-loot-assets-premium"
                        }
                    ]
                },
                {
                    id: "camera",
                    title: "Camera",
                    icon: "fa-solid fa-video",
                    settings: [
                        {
                            key: "enableAdaptiveInitialView",
                            kind: "interface",
                            introduced: "14.55.0",
                            docs: "adaptive-initial-view",
                            keywords: ["scene", "initial view", "camera", "zoom", "scale", "resolution", "screen size", "monitor", "capture", "fit"],
                            name: "Adaptive Initial View",
                            hint: "A scene's initial view shows the same part of the map on every screen, instead of using the same zoom everywhere. Works for views saved with Capture Current View in the scene configuration from now on, so capture older scenes again. Players can turn it off for themselves.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "adaptiveInitialViewFit",
                            introduced: "14.55.0",
                            name: "Show the Whole Map Without a Saved Zoom",
                            hint: "Scenes whose initial view has no zoom open zoomed out so that the whole map is visible. When off, they open with Foundry's default zoom.",
                            type: "Boolean",
                            default: false,
                            scope: "world",
                            parentKey: "enableAdaptiveInitialView"
                        }
                    ]
                }
            ]
        },
        {
            id: "combatFlow",
            order: 30,
            label: "Combat Flow",
            icon: "fa-solid fa-flag-checkered",
            description: "Running combat encounters.",
            sections: [
                {
                    id: "combatSetup",
                    title: "Combat Setup",
                    icon: "fa-solid fa-flag-checkered",
                    settings: [
                        {
                            key: "enableAutoAddTokensToCombat",
                            kind: "workflow",
                            introduced: "14.0.0",
                            docs: "auto-add-tokens-to-combat",
                            keywords: ["combat tracker", "encounter", "reinforcements"],
                            name: "Auto-Add Tokens to Combat",
                            hint: "Automatically adds new tokens to the active combat encounter when created or dragged to the canvas during combat.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableStartCombatCheck",
                            kind: "workflow",
                            introduced: "14.41.0",
                            docs: "initiative-check-on-combat-start",
                            keywords: ["initiative", "begin combat", "roll all", "warning"],
                            name: "Initiative Check on Combat Start",
                            hint: "Asks before a combat starts while creatures have no initiative yet. Lists them and offers to roll for them.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "enableConfirmCombatantRemoval",
                            kind: "workflow",
                            introduced: "14.41.0",
                            docs: "protect-running-combats",
                            keywords: ["token HUD", "remove", "combat state", "accident"],
                            name: "Protect Running Combats",
                            hint: "Asks before the combat button of the Token HUD removes tokens from a combat that has started.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "combatPopoutFor",
                            offValue: "none",
                            kind: "interface",
                            introduced: "14.41.0",
                            docs: "pop-out-combat-tracker",
                            keywords: ["popout", "window", "combat tracker", "detach"],
                            name: "Pop Out Combat Tracker",
                            hint: "Opens the combat tracker in its own window for these users. Each user can turn it off and choose where the window opens.",
                            type: "Select",
                            default: "everyone",
                            choices: [
                                { value: "none", label: "No one" },
                                { value: "everyone", label: "Everyone" },
                                { value: "gm", label: "GMs only" },
                                { value: "players", label: "Players only" }
                            ],
                            scope: "world",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "combatPopoutWhen",
                            introduced: "14.41.0",
                            name: "When",
                            hint: "When the window opens.",
                            type: "Select",
                            default: "started",
                            choices: [
                                { value: "created", label: "When the encounter is created" },
                                { value: "started", label: "When the combat starts" }
                            ],
                            scope: "world",
                            parentKey: "combatPopoutFor"
                        },
                        {
                            key: "combatPopoutClose",
                            introduced: "14.41.0",
                            name: "Close When Done",
                            hint: "Closes the window when the last encounter ends. Only if it was opened automatically.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            parentKey: "combatPopoutFor"
                        },
                        {
                            key: "enableRoundMarkers",
                            kind: "interface",
                            introduced: "14.41.0",
                            docs: "round-markers-in-chat",
                            keywords: ["round", "divider", "separator", "chat log"],
                            name: "Round Markers in Chat",
                            hint: "Posts a slim divider in the chat when a combat begins, when each round starts and when the combat ends.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "hideEnemiesInTracker",
                            offValue: "never",
                            kind: "workflow",
                            introduced: "14.41.0",
                            docs: "hide-enemies-in-the-tracker",
                            keywords: ["combat tracker", "hidden", "surprise", "secret", "spoiler", "monsters"],
                            name: "Hide Enemies in the Tracker",
                            hint: "Hides enemies (Hostile and Secret tokens no player owns) from players in the combat tracker, until the combat starts or until each one's first turn. You see them greyed out and can reveal one early.",
                            type: "Select",
                            default: "never",
                            choices: [
                                { value: "never", label: "Never" },
                                { value: "start", label: "Until the combat starts" },
                                { value: "turn", label: "Until their first turn" }
                            ],
                            scope: "world",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "enableRevealCombatantWithToken",
                            kind: "workflow",
                            introduced: "14.41.0",
                            docs: "reveal-combatants-with-their-tokens",
                            keywords: ["hidden token", "combat tracker", "visibility", "ambush"],
                            name: "Reveal Combatants with Their Tokens",
                            hint: "When you reveal a hidden token, its entry in the combat tracker is revealed too.",
                            type: "Boolean",
                            default: true,
                            scope: "world",
                            unavailableWith: "monksCombatDetails"
                        },
                        {
                            key: "hideDefeatedCombatants",
                            offValue: "never",
                            kind: "interface",
                            introduced: "14.41.0",
                            docs: "hide-defeated-combatants",
                            keywords: ["dead", "defeated", "combat tracker", "skull"],
                            name: "Hide Defeated Combatants",
                            hint: "Leaves defeated creatures out of the combat tracker, with a button below the list to show them. Characters of players always stay.",
                            type: "Select",
                            default: "never",
                            choices: [
                                { value: "never", label: "Never" },
                                { value: "players", label: "For players" },
                                { value: "popout", label: "For players, and in the GM's popped-out tracker" },
                                { value: "everyone", label: "For everyone" }
                            ],
                            scope: "world",
                            unavailableWith: "monksCombatDetails"
                        }
                    ]
                }
            ]
        },
        {
            id: "utilities",
            order: 100,
            label: "Utilities & Debug",
            icon: "fa-solid fa-wrench",
            description: "GM conveniences and diagnostics.",
            sections: [
                {
                    id: "gmConvenience",
                    title: "GM Convenience",
                    icon: "fa-solid fa-user-shield",
                    settings: [
                        {
                            key: "autoUnpauseOnLogin",
                            kind: "workflow",
                            introduced: "14.0.0",
                            docs: "auto-unpause-when-logging-in",
                            keywords: ["pause", "game paused"],
                            name: "Auto-Unpause When Logging In",
                            hint: "When you (the GM) log into a paused world, automatically unpause. \"Always\" unpauses regardless of connected players. \"When no players are connected\" only unpauses if no non-GM players are already in the session.",
                            type: "Select",
                            default: "never",
                            choices: [
                                { value: "always", label: "Always" },
                                { value: "noPlayers", label: "When no players are connected" },
                                { value: "never", label: "Never" }
                            ],
                            scope: "user"
                        },
                        {
                            key: "enableDelayedDisconnectWarning",
                            kind: "interface",
                            introduced: "14.6.0",
                            docs: "delayed-disconnect-warning",
                            keywords: ["connection", "disconnect", "reconnect", "lost connection", "notification", "error"],
                            name: "Delayed Disconnect Warning",
                            hint: "Only shows the \"You have lost connection to the server\" warning when the connection stays lost for a few seconds (set below). Short drops that reconnect right away show neither the warning nor the \"connection re-established\" message.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        }
                    ]
                },
                {
                    id: "fixes",
                    title: "Fixes",
                    icon: "fa-solid fa-screwdriver-wrench",
                    settings: [
                        {
                            key: "enableChatScrollFix",
                            kind: "fix",
                            introduced: "14.0.0",
                            docs: "reliable-chat-log-auto-scroll",
                            keywords: ["scroll", "chat log"],
                            name: "Reliable Chat Log Auto-Scroll",
                            hint: "Fixes the chat log failing to scroll completely to the bottom when new cards appear or expand. Keeps the chat log pinned during CSS transitions, asynchronous target resolution, collapsible tray toggles, and card updates.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        },
                        {
                            key: "enableReconnectResync",
                            kind: "fix",
                            introduced: "14.15.0",
                            docs: "sync-check",
                            keywords: ["connection", "disconnect", "reconnect", "sync", "desync", "out of sync", "resync", "reload", "refresh", "chat"],
                            name: "Sync Check",
                            hint: "Compares each user's actors, items, effects and scene tokens with the server after a short disconnect, after a long time in the background, or when a GM right-clicks a user in the Players list. If something really differs, that user and the GMs get a whispered chat message, with Sync Now (players) and Reload buttons. If everything matches, nothing is shown.",
                            type: "Boolean",
                            default: true,
                            scope: "world"
                        }
                    ]
                },
                {
                    id: "debugSection",
                    title: "Diagnostics",
                    icon: "fa-solid fa-bug",
                    settings: [
                        {
                            key: "debugMode",
                            introduced: "14.0.0",
                            docs: "debug-mode",
                            name: "Debug Mode",
                            hint: "Enables verbose debug logging in the browser console for all module features.",
                            type: "Boolean",
                            default: false,
                            scope: "world"
                        }
                    ]
                }
            ]
        }
    ];
}
