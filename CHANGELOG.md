# Changelog

All notable changes to this project will be documented in this file.

## [14.55.2] - 2026-12-31
### Changed
- **Settings Dashboard**: The *Combat Setup* section in the Combat Flow tab is now called *Combat Setup & Initiative*, as in the docs.

## [14.55.1] - 2026-12-28
### Changed
- **Adaptive Initial View**: Removed the setting for players to turn it off for themselves. The GM's setting now applies to everyone.

## [14.55.0] - 2026-12-28
### Added
- **Adaptive Initial View**: A scene's initial view now shows the same part of the map on every screen, from a laptop to a large monitor. Before, everyone got the same zoom, so small screens cut the view off. Works for views saved with *Capture Current View* from now on; capture older scenes again to use it. On by default, and players can turn it off for themselves.
- **Show the Whole Map Without a Saved Zoom**: An option of Adaptive Initial View, off by default. Scenes without a zoom in their initial view open with the whole map visible.

## [14.54.0] - 2026-12-27
### Removed
- **Dice So Nice Fixes & Performance Improvements**: Removed, because Dice So Nice 7 has nearly all of it built in. If you still use Dice So Nice 6.4, update it to version 7 to keep these improvements.

## [14.53.0] - 2026-12-27
### Added
- **Scene Thumbnail Editor**: Choose which part of a scene its thumbnail in the sidebar shows. Right-click a scene and pick *Adjust Thumbnail…*, then drag and zoom a frame over the whole scene. The window remembers the frame, and the thumbnails are sharper than Foundry's. For GMs, on by default.

## [14.52.1] - 2026-12-27
### Fixed
- **Scene Navigation Markers**: Clicking the compass opens the scene, like the rest of the entry. Before, a click on it did nothing. Its dark background is now round.
- **Generate Thumbnail for Every Scene**: The menu entry no longer appears where it could only show an error: with the game canvas disabled, or for assistant GMs who may not upload files.

## [14.52.0] - 2026-12-26
### Added
- **Scene Navigation Markers**: A small compass on a scene in the sidebar shows GMs that the scene always stays in the navigation bar, active or not. On by default, each GM chooses for their own screen.
- **Generate Thumbnail for Every Scene** (silent patch): Foundry's *Generate Thumbnail Image* now appears in the right-click menu of every scene, also of scenes without a background image.

## [14.51.2] - 2026-12-25
### Changed
- **Recommended Modules**: Foundry now offers to install Nik's Effects Panel and Nik's Zoom / Pan Options along with this module. Both are optional.

## [14.51.1] - 2026-12-25
### Fixed
- **Removing the Last Combatant of a Round**: Removing the active combatant at the end of a round (for example a creature that dies on its own turn) now starts the next round. Before, a Foundry bug gave the turn back to the previous combatant, whose end-of-turn effects then ran twice.

## [14.51.0] - 2026-12-25
### Added
- **Remember Windows**: Sheets and journals open where you last moved them, in the size you last gave them, also after a reload. **Reset Window Position** in the window's menu puts a window back to normal. Kept in your browser, on by default.

## [14.50.0] - 2026-12-22
### Changed
- **Dice So Nice Fixes & Performance Improvements**: Dice that appear for the first time are now prepared before the throw starts moving. Before, the animation started first, froze and then skipped ahead. A throw with new dice may start a moment later and then runs smoothly.
- **Dice So Nice Fixes & Performance Improvements**: Which dice are prepared in the background now follows the *Performance Mode* in Foundry's settings: none on Low, your own on Medium, everyone's on High and Maximum.

### Fixed
- **Dice So Nice Fixes & Performance Improvements**: Resizing the window could fail with an error after the shadow quality was changed, and the dice then no longer fit the window.
- **Dice So Nice Fixes & Performance Improvements**: After dice settings were changed often, other users' dice were no longer prepared although there was enough graphics memory.

## [14.49.0] - 2026-12-20
### Added
- **Dice So Nice Fixes & Performance Improvements**: The first roll no longer stutters. The dice of everyone connected are now prepared in the background after loading, after resizing the window, and when someone connects or changes their dice. The game can pause briefly right after loading while this happens.

## [14.48.0] - 2026-12-20
### Added
- **Dice So Nice Fixes & Performance Improvements**: Makes the 3D dice of Dice So Nice lighter on the graphics card and the processor, most of all while dice lie still on the table, and fixes several of its bugs. The dice look the same. One setting turns everything on or off (on by default, needs a reload).
  - Dice lying still are no longer redrawn all the time, moving dice cost less to draw, and the physics pauses once all dice rest.
  - An error during a roll no longer blocks all later rolls and their chat messages.
  - Persistent dice no longer disappear when the window is resized.
  - Dice dragged or thrown around on the table move at the right speed on every monitor and make the right sounds.
  - Missing images or 3D models of a dice set no longer stop dice from loading.

It is made for Dice So Nice 6.4.6 and later 6.4 versions, and stays off with any other version.

## [14.47.1] - 2026-12-19
### Fixed
- **Colors from Image**: With Carolingian UI active, the color squares show their colors again instead of all being gray.

## [14.47.0] - 2026-12-17
### Added
- **Wildcard Image Picker**: Actors with nine or more wildcard images get a filter field above the images. Type part of a file name to narrow them down (several words narrow further), press Enter to pick the first match, Escape to clear the field. The filter stays while you switch between images of the same token.

## [14.46.1] - 2026-12-16
### Changed
- **Wildcard Image Picker**: The button is always shown while the GM has the feature on (no personal setting anymore), and file names are always read for size values (no separate setting anymore).

## [14.46.0] - 2026-12-16
### Added
- **Wildcard Image Picker**: Tokens with random wildcard images get a Token HUD button that shows all their images to pick from. Click one to switch, right-click the button for a random one, right-click an image to show it in a popout. With several tokens of the same actor selected, all of them change. The images load only when you open the panel, as small thumbnails, so the HUD stays fast with large token art. The prototype token can set a default image used instead of a random one when the token is placed. File names can set the token's size (`_scale1.5_`, `_width2_` …); a token you resized or mirrored by hand keeps that. Players can turn the button off for themselves.

It replaces the module Token HUD Wildcard, and stays locked in the dashboard while that one is active. Default images set there keep working.

## [14.45.0] - 2026-12-15
### Added
- **Instant Elevation Steps**: Raising or lowering a token with Q and E (or in the Token HUD) now jumps straight to the new elevation, 0 ft → 5 ft → 10 ft, instead of counting up through every fraction in between. Holding the key climbs at a steady pace of 4 steps a second. Moves across the map still glide as before. Everyone can turn it off for themselves.

## [14.44.0] - 2026-12-12
### Added
- **Shared Template Previews**: While someone places a spell template, everyone on the same scene and level sees it move before it is confirmed. Also works for templates drawn with Foundry's template tools. A GM's previews are only shown to other GMs, unless you turn on *Show GM Previews to Players*. Everyone can hide other users' previews for themselves.

It replaces the module Template Preview Broadcast, and stays locked in the dashboard while that one is active.

## [14.43.0] - 2026-12-12
### Added
- **Ownership Markers** (GM): Small shapes in the players' colors show who can see each actor, item, journal, journal page, macro, roll table and card stack. Hover over them for details, click them to change the ownership. Players who are shut out of a document everyone else can see are marked too.
- **Offline Player Colors**: Players who are offline keep their color in the player list instead of turning gray.

Both replace the module Ownership Viewer (formerly Permission Viewer). They stay locked in the dashboard while it is active.

## [14.42.1] - 2026-12-12
### Fixed
- **Clear Targets After Your Turn**: A GM's targets are now cleared after every turn. They used to stay when the GM had targeted something for a player character.

## [14.42.0] - 2026-12-12
### Added
- **Duplicate Token Warning**: Asks when you drag or paste a token of a player character or a linked NPC onto a scene where it already has one. Keep the new token (the old one is removed, and its place in combat is kept), keep both, or cancel. Everyone can turn it off for themselves.

## [14.41.0] - 2026-12-12
This version takes over the most useful parts of Monk's Little Details and Monk's Combat Details, written from scratch and improved. While one of those modules is active, the matching features here stay locked in the dashboard, so nothing happens twice.

### Added
- **Unread Chat Mark**: The Chat tab stays marked after a new message until you look at the chat.
- **Full Date on Chat Timestamps**: Hover a message's "5m ago" to see its full date and time.
- **Folder Indentation & Colors**: Set how far folder contents are indented. Open folders end with a line in their color.
- **Colors from Image**: Pick a scene's background color from its map (the first one matches the map's edge), or a player's color from the avatar.
- **Macro Editor Improvements**: Apply button and Ctrl+S to save without closing. The window remembers its size.
- **Close Main Menu by Clicking Outside**: A click next to the menu closes it.
- **Paused Game Border**: A colored glow around the screen while the game is paused. Off by default.
- **Initiative Check on Combat Start**: Lists who still has no initiative before a combat starts, and can roll for them.
- **Protect Running Combats**: The Token HUD asks before it removes a creature from a running combat.
- **Unrolled Combatants First**: Your creatures that still need initiative are at the top of your tracker before the combat starts.
- **New Encounter Mark**: The Combat tab is marked when an encounter is created.
- **Switch Sidebar Tab with Combat** (GM): Opens the Combat tab for a new encounter and the Chat tab when the combat starts.
- **Pop Out Combat Tracker**: Opens the tracker in its own window when the combat starts, where you left it last, and closes it afterwards. Everyone can turn it off for themselves.
- **Round Markers in Chat**: A slim divider in the chat for each round, and for the start and end of a combat.
- **Select the Current Combatant**: Selects a creature's token when its turn starts. **Pan to the Current Combatant** also moves your view there (off by default).
- **Clear Targets After Your Turn**: Clears your targets when your turn ends. Each creature can get its targets back on its next turn (off by default).
- **Hide Enemies in the Tracker**: Hides enemies from players until the combat starts, or until each one's first turn. Off by default.
- **Reveal Combatants with Their Tokens**: Revealing a hidden token also reveals it in the combat tracker.
- **Hide Defeated Combatants**: Leaves defeated creatures out of the tracker, with a button to show them. Off by default.

## [14.40.1] - 2026-12-11
### Fixed
- **Token Picking**: When a creature you have already picked for a spell that collects its targets first (such as *Magic Missile*) is deleted while you are still picking, its picks are given back, so you can aim them at another creature instead of losing them.

## [14.40.0] - 2026-12-11
### Changed
- **Clear Targets Token Control Button**: With Smart Target installed, its Clear Targets button is now hidden while this one is shown, so the token controls no longer have two buttons that do the same thing. Smart Target's Alt+C shortcut still works.

### Fixed
- **Clear Targets Token Control Button**: Switching it on or off now adds or removes the button right away, instead of only after a reload.

## [14.39.0] - 2026-12-11
### Added
- **Token HUD Size**: The Token HUD no longer shrinks to tiny buttons when you zoom out, or grows huge when you zoom in. It stays between a smallest and a largest size that each player can set (75% to 125% by default). Also applies to the Tile and Drawing HUDs. Players can turn it off for themselves.

## [14.38.1] - 2026-12-11
### Fixed
- **Typing Indicator**: Its dots now only animate while someone is typing, instead of running hidden in the background all session.
- **Reveal Observable Tokens** and **Show Regions When Animations Are Off**: Slightly less work per frame for players while tokens move.

## [14.38.0] - 2026-12-10
### Added
- **Show Regions When Animations Are Off**: Players who turn off Sequencer's effects on a slow computer (or use Photosensitive Mode) now still see spell areas like *Cloud of Daggers* or *Spirit Guardians*. If the region is normally hidden from players and only shown as an animation, it is drawn on their screen while the animation plays for everyone else. Nothing changes for players who see animations.

### Changed
- **Fade Templates During Animations**: No longer fades a template's fill for players who turned off Sequencer's effects, since they don't see the animation.

## [14.37.0] - 2026-12-10
### Added
- **Enhanced Teleport Targeting UI** (for add-ons): Add-ons can now limit where the teleport may land. A space that isn't allowed turns red and the banner says why. Nik's DnD5e Tweaks 14.162.0 uses it for where you land after *Steel Wind Strike*.

## [14.36.1] - 2026-12-09
### Fixed
- **Turn Marker Layering** (silent patch): The combat turn marker is now always drawn below the tokens around it, instead of covering them when the active token was brought to front. Next to a token with **Secret** disposition it stays on top, so players can no longer tell from the marker that a token is there. Works around Foundry issue #15057.

## [14.36.0] - 2026-12-09
### Added
- **Token Picking** (for add-ons): Add-ons can add a button to the banner (also on Backspace) that uses the current pick without a token, for example to roll without a target. Nik's DnD5e Tweaks uses it as *No Target* for rays and beams.

## [14.35.0] - 2026-12-08
### Changed
- **Token Picking** (for add-ons): The target arrows move now. On the token under the cursor they close in when you point at it and then breathe slowly; on the other likely targets they pulse gently. If your system is set to reduce motion, they stay still.

### Added
- **Token Picking** (for add-ons): Add-ons can hand over tokens to pick right at the start, as if you had clicked them. Nik's DnD5e Tweaks uses this for the creature you had targeted before casting.

## [14.34.1] - 2026-12-08
### Changed
- **Token Picking** (for add-ons): The line from the caster to the cursor is now a curved targeting arrow. It grows thicker toward the target and ends in an arrowhead just outside the target's corner arrows. It's hidden while a pick is being handled, such as while a roll dialog is open, and comes back after it.

## [14.34.0] - 2026-12-08
### Changed
- **Token Picking** (for add-ons): It's now clearer that you're meant to click tokens. A label at the cursor says what to do and, over a token, its name and distance or why it can't be picked. A line runs from the caster to the cursor. The likely targets carry faint target arrows from the start, and add-ons can leave some unmarked but still clickable (amber arrows, with a note such as *Ally*). The caster's sheet minimizes while you pick and comes back afterwards. The canvas pans to the caster if it's off-screen, and the start comes with a short sound and a pulse of the banner and range border. The distance moved from the banner to the cursor label.

## [14.33.1] - 2026-12-08
### Changed
- **Token Picking** (for add-ons): The token under the cursor now shows target arrows at its corners, like Foundry's own target marker, instead of a rounded frame (cyan when you can pick it, red when not). It isn't a real target, so other players don't see it.

## [14.33.0] - 2026-12-08
### Added
- **Token Picking** (for add-ons): A canvas mode in which you click tokens one after another, with the teleport banner, a range border, a ring and distance on the token under the cursor, and one pip per pick. Nik's DnD5e Tweaks 14.157.0 uses it for Magic Missile, Scorching Ray and similar spells.

## [14.32.1] - 2026-12-08
### Changed
- **Messages between clients** (Typing Indicator, Clear Targets, Reconnect Resync): Sent through a shared helper; no visible change.

## [14.32.0] - 2026-12-08
### Changed
- **Settings Dashboard**: Lists of names (such as Nik's DnD5e Tweaks' Auto-Apply Effects) are now stored as real lists, so an entry may contain a comma, like *Giant Stature (Perfected, Large)*. In the list editor each Add adds one entry. Lists you saved before are converted on their own.

## [14.31.0] - 2026-12-07
### Changed
- **Image Thumbnails** (was *File Picker Thumbnails*): The sidebar directories (Actors, Items, Macros, Roll Tables, Card Stacks) and compendium windows now also show small cached thumbnails instead of the full-size images, so lists full of large portraits open and scroll faster. With Nik's DnD5e Tweaks 14.152.0 the D&D 5e Compendium Browser does too. Your settings and stored thumbnails are kept.

## [14.30.1] - 2026-12-06
### Changed
- **Documentation**: The feature descriptions moved from the README to a documentation site, [nschoenwald.github.io/tweaks](https://nschoenwald.github.io/tweaks/), with search and one page per tab of the settings dashboard. *Read the docs* in the dashboard opens it.

## [14.30.0] - 2026-12-06
### Added
- **Settings Dashboard**: Every feature is tagged by the kind of change it makes: Interface, Workflow, Rules or Fix. New filters show only features of the chosen kinds.
- **Settings Dashboard**: *Turn all on* / *Turn all off* at each section title switches every feature of that section at once.
- **Settings Dashboard**: *Presets* fill in every feature's switch from a starting point: Fixes only, Interface only, Assisted play (no rules automation) or Full automation. Nothing is stored until you save.

### Changed
- **Settings Dashboard**: Reliable Chat Log Auto-Scroll and Sync Check moved to the new *Utilities & Debug → Fixes* section.
- **Chat Speaker Modes**: A speaker mode set to *Default* now shows as turned off in the dashboard.

## [14.29.1] - 2026-12-06
### Changed
- **French translation**: 21 more strings reviewed by Kameleau: toolbar scrolling and the settings dashboard messages. Thank you!

## [14.29.0] - 2026-12-06
### Changed
- **Requirements**: Needs Foundry VTT 14.371 or newer. The fixes for the token resource bar and for canvas performance on Macs are removed, since Foundry fixed both in 14.370 and 14.371.
- **Settings Dashboard**: Saving many changes at once is faster, and the reload prompt now appears once instead of after each setting.
- **Typing Indicator**: When players can't see who is typing, their typing status is only sent to the GM.
- **Teleport Targeting**: The "Out of Range" and "Path Blocked" labels are translated.

### Fixed
- **Settings Migration**: If moving settings over from an older version fails, the GM gets an error message and it is tried again at the next start, instead of being silently marked as done.

## [14.28.1] - 2026-12-02
### Fixed
- **Settings Dashboard**: The Configure window no longer fails to open when an add-on module (such as Nik's DnD5e Tweaks 14.133.0 and later) describes a dropdown setting in a format the dashboard didn't expect.

## [14.28.0] - 2026-12-01
### Added
- **Reveal Observable Tokens**: Players always see the tokens of actors they can observe (or, if you choose, only those they own), even where their vision doesn't reach. Tokens they couldn't see otherwise are hatched. Tokens you have hidden stay hidden. Based on Reveal Observable Tokens and locked while it is active. Unlike it, a token seen through tremorsense or see invisibility keeps its outline, the token no longer shows twice while its Token Config is open, and the setting applies without a reload. On by default.

## [14.27.0] - 2026-12-01
### Added
- **Multi-Token Status & Movement**: With several tokens selected, a status effect or movement action picked in the Token HUD applies to all of them. Every selected token gets the same state as the one whose HUD you used, so tokens that started out different end up the same. Movement actions skip tokens that can't use them. On by default.
- **Movement Action Text**: When a token's movement action changes, its name floats up from the token (Fly upwards in light blue, Burrow downwards in brown, and so on), only for tokens you can see. Players can turn it off for themselves. On by default.
- Both are based on Multi Token Status and are locked while it is active. Unlike it, a click in the status palette that changes nothing (or only an exhaustion level) no longer causes the next unrelated effect, such as one from a spell, to be copied to every selected token.

### Changed
- **Copy & Move to Folder**, **Compact File Picker**, **Delayed Disconnect Warning**: Players no longer have a personal switch for these; the GM's setting applies to everyone. Players who had turned one off get it back.
- **Disable Token Ring Flashes**: Removed. Dynamic token rings flash again for everyone who had turned it on.

## [14.26.2] - 2026-12-01
### Fixed
- **List editor**: The Add button could stay greyed out after typing a name (only Enter worked). It now turns on as soon as you type.

## [14.26.1] - 2026-12-01
### Fixed
- **List editor**: The Add button in list editors (for example Template Exceptions in Nik's DnD5e Tweaks) looked clickable while the name field was empty, but did nothing. It is now greyed out until you type a name, and the field says "Type a name to add or search…".

## [14.26.0] - 2026-11-30
### Added
- **Typing Indicator**: Shows "Name is typing…" above the chat input while others write a chat message. It also shows with the sidebar collapsed and in the chat pop-out, and the chat log doesn't jump when it appears. Whispers and private, self or blind messages never show it. The GM can limit it to GMs; players can turn it off for themselves. On by default.
- **Chat Speaker Modes**: Decide who typed chat messages speak as, separately for the GM and for players: Default, Disable GM speaking as PC (GM only), Force in-character, Always out-of-character, or Use assigned character when in-character. Rolls and item or ability cards are never changed. The GM's default is Disable GM speaking as PC, so a message typed while a player character's token is selected no longer comes from that character; players stay on Default.
- **Hide Messages from Hidden Tokens**: Rolls, cards and chat messages the GM creates for a hidden token are whispered to the GMs; in-character messages become out-of-character messages from the GM. On by default.
- **Hide NPC Damage & Healing Numbers**: Players don't see the floating damage and healing numbers over tokens no player owns (damage, healing or both). Works with RPG Damage Numbers too, and with Nik's DnD5e Tweaks also hides the token ring flash. Off by default.
- **Disable Token Ring Flashes**: Personal setting to stop dynamic token rings from flashing on your screen. Off by default.
- These features are based on Cautious Gamemaster's Pack and are locked while it is active, so nothing runs twice. Its settings are not copied over.

## [14.25.2] - 2026-11-30
### Changed
- **Foundry 14.371**: Verified with Foundry 14.371. Nothing else changes.

## [14.25.1] - 2026-11-30
### Changed
- **French translation**: 45 more strings reviewed by Kameleau: Copy and Move to Folder, the connection notices and the sync check. Thank you!

## [14.25.0] - 2026-11-29
### Added
- **Expand Sidebar Folders for Players**: Players start with all folders in the sidebar and the Compendium tab open, so they see everything they have access to right away. Folders they close stay closed until the next reload. GMs are not affected. Players can turn it off for themselves. On by default.

## [14.24.2] - 2026-11-29
### Fixed
- **Unlinked Token Delta**: Fixes a Foundry V14 bug where damage and other changes to an unlinked token (such as a monster) were lost after a reload once the token got its first status effect, for example "Bloodied" when it drops to half HP. Applies to tokens placed from now on; tokens already on a scene are not covered.

## [14.24.1] - 2026-11-29
### Changed
- **Clear Targets Token Control Button**, **Reliable Chat Log Auto-Scroll**, **Carolingian UI Harmony**: Removed leftover code for older Foundry versions. No change in behavior.

## [14.24.0] - 2026-11-29
### Changed
- **Context Menu Styling**: Recognizes entries by what they are instead of by their wording, so it works the same in every language. Entries that only start with a word like "Copy" or "Remove" are no longer colored, such as "Copy Compendium ID" or "Remove Macro" (which only clears a hotbar slot). The colors now follow each menu's own text color, so they stay readable in light and dark menus from any system or module.
- **Clean Sheet Window Titles**: Changes apply to open sheets right away; no reload needed anymore.
- **Enhanced Teleport Targeting UI**: Reorganized internally, with no change in behavior. A teleport picked through another module (such as Nik's DnD5e Tweaks' Teleport activity) now also ends cleanly when the scene changes, even without Automated Animations or Boss Loot FX active.

## [14.23.0] - 2026-11-28
### Changed
- **Toolbar Limitation**: Now fits the toolbars to your screen instead of using a fixed number of buttons. A scene controls toolbar scrolls only when its buttons don't fit the space above the Players list, so tall screens show every button and smaller ones scroll. Foundry no longer spreads long toolbars over extra columns that push the scene navigation aside. The selected tool stays in view, and the toolbar remembers where you scrolled it. The "Max Displayed Toolbar Buttons" option is gone.

## [14.22.0] - 2026-11-28
### Changed
- **Settings Dashboard**: Importing a settings file only changes settings shown in the dashboard. A file can no longer change other modules' or Foundry's own settings.
- **Settings Dashboard**: Number options stay within their range (for example 0 to 100 for percentages), and emptying a number field keeps the saved value instead of saving 0.
- **Settings Dashboard**: Messages and confirmation dialogs (saving, resetting, import, export, unsaved changes) are now translated.
- **Auto-Add Tokens to Combat**: Tokens placed together are added to the combat in one step.
- **Sync Check**: A check after the browser tab was in the background runs at most once every 5 minutes, so players who switch windows often don't cause repeated checks.
- **File Picker Thumbnails**: Uses less memory in long sessions: thumbnails you haven't looked at for a while are released from memory (they stay stored in the browser).
- **Toolbar Limitation**: The scroll arrows' tooltips are translated.
- **Readable Text Size**: The "Off" choice is called "Off (System Default)", as the module works with any game system.

### Fixed
- **Sync Browser Tab Title**: Turning the feature off restores the original browser tab title.

## [14.21.1] - 2026-11-27
### Fixed
- **Clear Targets Token Control Button**: Only a GM can clear everyone's targets. A player could send the request themselves before.
- **Auto-Add Tokens to Combat**: Tokens are added to the combat of the scene they are placed on, even when the GM is looking at another scene. Before, the combat of the scene the GM was viewing was used, so tokens placed on another scene were left out.
- **Toolbar Limitation**: The scroll arrows of a limited toolbar keep showing and hiding correctly after the toolbar was reset and limited again.
- **Enhanced Teleport Targeting UI**: A second Automated Animations teleport started within 5 seconds of the first no longer loses its destination click.

## [14.21.0] - 2026-11-26
### Fixed
- **Region Effects on Deleted Tokens**: Deleting an unlinked token (such as a slain enemy) that stands in a region applying an effect no longer shows the error "undefined id [...] does not exist in the EmbeddedCollection collection". Works in every game system; the D&D 5e version of the effect is fixed by Nik's DnD5e Tweaks.

## [14.20.0] - 2026-11-26
### Added
- **Boss Loot FX Animation Opacity**: Plays Boss Loot FX animations at a percentage of their normal opacity (default 75%), so tokens, templates and the map stay visible underneath. Other animation modules aren't affected. Off by default.

## [14.19.2] - 2026-11-26
### Fixed
- **Settings Dashboard with Carolingian UI**: Feature names, "Show it" and the reset links no longer look like grey buttons, and the option lists are as compact as without Carolingian UI. With Carolingian UI Theme Harmony on, the Save button takes the theme's highlight color.

## [14.19.1] - 2026-11-26
### Fixed
- **Settings Dashboard**: The dashboard opens again. In 14.19.0 it failed to open with an error about a "target field".

## [14.19.0] - 2026-11-26
### Changed
- **Settings Dashboard**: Redesigned to list each feature once. Every feature is one row with a short summary and its on/off switch; click its name to see the full description, its options, and the choices each player makes for their own screen. The long list of sub-options and the separate Personal Preferences and Overview tabs are gone, so there is much less to scroll through. Search still finds options inside a feature and opens it. Each category shows how many of its features are on, and a note at the top points to what is new.
- **Settings Dashboard for players**: Players see only the features they can change, each with their own switch on the row, plus a short list of what the GM runs for everyone.
- **Settings Dashboard**: Export, Import and Reset everything moved into a **More** menu at the bottom. The window is a little wider.

## [14.18.0] - 2026-11-21
### Added
- **Sync Check**: Players now get a **Sync Now** button next to Reload. It brings missed changes to actors, items and effects into their game without reloading. If something can't be fixed this way, the message asks them to reload. GMs keep the Reload button, so other modules' automation can't run twice.

## [14.17.0] - 2026-11-21
### Added
- **Sync Check**: Replaces the Resync Prompt. Each user's game is now compared with the server after a short disconnect and when their browser tab comes back after a while. The whispered message with the Reload button only appears when something really differs, and GMs see what it is. GMs can also right-click a user in the Players list to check them or everyone.

## [14.16.2] - 2026-11-21
### Changed
- **Faster loading**: The module now ships as one compact script file instead of 40 separate ones, so the game loads a little faster, most noticeably for players connecting over the internet.

## [14.16.1] - 2026-11-21
### Changed
- **Toolbar Limitation**: Measures the scene control toolbars once per change instead of twice, so switching layers and tools is a little lighter.
- **Enhanced Teleport Targeting UI**: The teleport bar over the map and its pulsing icon are less work for the graphics card while you pick a destination. They look almost the same.

## [14.16.0] - 2026-11-20
### Added
- **Fade Templates During Animations**: While an animation from Automated Animations, Boss Loot FX or any other Sequencer module plays on a template, the template's colored fill fades so the animation isn't hidden behind it, and comes back when the animation ends. Set how visible the fill stays (default 25% of its normal opacity, 0 hides it). On by default; players can turn it off for themselves.

## [14.15.0] - 2026-11-19
### Added
- **Resync Prompt After Short Disconnects**: When someone's connection drops for less than 5 seconds, Foundry reconnects without reloading, so changes made in the meantime (such as an effect being added or removed) never reach them and their game quietly gets out of sync. The user and the GMs now get a whispered chat message about it, with a Reload button for the user. GMs see who dropped and whether they have reloaded. On by default.

## [14.14.2] - 2026-11-18
### Fixed
- **Compact File Picker**: The selected file field at the bottom now really uses all of the room next to its icon. With some UI themes, such as Carolingian UI, the icon still kept empty space beside it.

## [14.14.1] - 2026-11-18
### Fixed
- **Enhanced Teleport Targeting UI**: The ghost token preview now looks exactly like the token on the canvas with Dynamic Token Rings: the right ring colors, background and subject image, at the right size. It is drawn the same way as Foundry's preview when you drag a token.

## [14.14.0] - 2026-11-18
### Changed
- **File Picker Thumbnails**: The thumbnail storage is now limited by size instead of count. Each player sets the limit under Personal Preferences (*Thumbnail Storage Limit*, default 1,024 MB). When it is full, the thumbnails you haven't seen for the longest time are deleted.

## [14.13.0] - 2026-11-18
### Added
- **File Picker Thumbnails**: The file picker's Tiles, Small Tiles and Thumbnails views show small thumbnails instead of the full-size images. Your browser downloads each image once, shrinks it and keeps the thumbnail, so folders with many large images open and scroll much faster from the second visit on. Images load as they scroll into view. "Refresh Thumbnails" in the picker's ⋮ menu remakes them for the current folder after you replace a file. Works with User Data, Core Data and Amazon S3. Players can turn it off for themselves.

## [14.12.2] - 2026-11-18
### Fixed
- **Compact File Picker**: The selected file field at the bottom uses all of the room next to the upload button again (it stayed narrow with some UI themes, such as Carolingian UI).

## [14.12.1] - 2026-11-18
### Fixed
- **File Picker Current File** (core patch): The picker now also scrolls to the current file in the Small Tiles view, and puts it in the middle of the list instead of at the edge.

## [14.12.0] - 2026-11-18
### Changed
- **Compact File Picker**: The S3 bucket list is hidden when only one bucket is available, since there is nothing to choose. The search field gets the whole row.

## [14.11.0] - 2026-11-18
### Added
- **Compact File Picker**: The current or picked file gets a clearer frame in the tile views.

### Fixed
- **File Picker Current File** (core patch): When you open the file picker, e.g. for a token's image, the current image is highlighted and scrolled into view until you pick another one. Foundry tried to do this but never found the file.

## [14.10.1] - 2026-11-18
### Fixed
- **Compact File Picker**: The source tabs line up with the rows below instead of sticking out to the left, and the upload and selected file icons sit next to their fields. The S3 bucket list is only as wide as the bucket name, leaving more room for the search field.

## [14.10.0] - 2026-11-18
### Added
- **Compact File Picker**: The file picker can be resized and opens at the size you last gave it, keeping that size while you browse. A new Small Tiles view shows tiles at two thirds of the regular size. The controls take less room: tabs, S3 bucket, search and display mode buttons, and upload and selected file each fit on one row, and favorites show one line until you hover over them. Your display mode is remembered between sessions. Players can turn it off for themselves.

## [14.9.1] - 2026-11-17
### Fixed
- **Enhanced Teleport Targeting UI**: BLFX teleports and D&D 5e's Teleport activity now show a range border around the caster when the range is known (Automated Animations' border is removed when BLFX takes over). It is cyan while the destination is in range and red when it isn't, and follows the grid's diagonal rule: a square for 5/5/5 diagonals, an octagon for 5/10/5, a hexagon on hex grids and a circle on gridless scenes.

## [14.9.0] - 2026-11-17
### Added
- **Enhanced Teleport Targeting UI**: System modules can now supply the range and spell name of BLFX teleports. Nik's DnD5e Tweaks 14.101.0 reads them from the spell you cast and also brings the banner to D&D 5e's own Teleport activity.

### Fixed
- **Enhanced Teleport Targeting UI**: When Automated Animations and BLFX both teleport on the same cast (e.g. A-A's *Misty Step* preset and BLFX's auto-rec), you now pick the destination once and only BLFX's teleport plays, within A-A's range. Before, the second picker replaced the first (so the range limit was lost) and both teleports ran at once, which could leave the token invisible.

## [14.8.0] - 2026-11-17
### Added
- **Enhanced Teleport Targeting UI**: Now also works with Boss Loot FX (BLFX). When a BLFX teleport (e.g. *Misty Step*, *Dimension Door*, *Void Blink*) asks for a destination, you get the same banner with a live distance readout and the ghost token preview instead of BLFX's crosshair. Press <kbd>ESC</kbd> or Cancel to stop; right-click pans the canvas as usual. BLFX sets no maximum range, so the banner shows the distance only.

## [14.7.0] - 2026-11-17
### Added
- **Settings Dashboard**: List settings can now offer a picker with the available options instead of a text list, e.g. the languages for Nik's DnD5e Tweaks' *World Language Filter*.

### Changed
- **Token HUD Condition Palette**: The *Hidden Statuses* picker uses the new picker. It looks and works as before.

## [14.6.1] - 2026-11-17
### Changed
- **Enhanced Teleport Targeting UI**: The range border shown while picking a teleport destination now follows the scene's grid rules instead of the preset's Circle / Square option. On a square grid where every diagonal counts as 5 ft. it is a square, matching the squares you can actually reach. Other diagonal rules, hex grids and gridless scenes show a circle.

## [14.6.0] - 2026-11-16
### Added
- **Delayed Disconnect Warning**: The "You have lost connection to the server" warning now only appears when the connection stays lost for a few seconds (5 by default, adjustable from 0 to 60 with **Disconnect Warning Delay (Seconds)**). Short drops that reconnect right away no longer show the warning and the "connection re-established" message. On by default; players can turn it off for themselves.

## [14.5.0] - 2026-11-15
### Removed
- **Performance features**: Lightweight Chat & Sidebar Lists, Batched Sidebar Updates, Idle Frame Rate, Throttled Vision Updates While Moving and Lighter Video Playback are gone, together with the Performance tab of the Settings Dashboard and their Personal Preferences. Testing showed they made no noticeable difference. The macOS Canvas Performance fix is not affected.

## [14.4.0] - 2026-11-13
### Added
- **Copy & Move to Folder**: Right-clicking a scene, actor, item, journal, roll table, card stack, playlist or macro in the sidebar now offers **Copy to Folder…** and **Move to Folder…**. Pick the folder from a list that matches the sidebar's folder tree, instead of dragging through long folder lists. A copy keeps its name when it goes into another folder. Also works for entries in unlocked compendiums (GM only). Players can use it on documents they own. On by default; players can turn it off for themselves.
- **Settings Dashboard**: List settings can offer a dropdown next to each entry in the list editor. Nik's DnD5e Tweaks uses it to choose when an exception's template is removed.

## [14.3.2] - 2026-11-13
### Fixed
- **Reliable Chat Log Auto-Scroll**: The chat log no longer stops following new messages in busy moments. When a card grew right as it was posted (trays opening, dice revealed after the 3D roll, cards updated by automation modules), the chat could think you had scrolled up and stay put until you scrolled down by hand. Now only your own scrolling stops it, and scrolling back to the bottom resumes it. It also catches up when you expand the collapsed sidebar.

## [14.3.1] - 2026-11-12
### Changed
- **Clearer Scene Control Toggles**: Toggles that are off and tools that aren't selected are dimmed less, so their icons stay easier to recognize while on toggles and the selected tool still stand out.

## [14.3.0] - 2026-11-11
### Added
- **Clearer Scene Control Toggles**: On/off toggles in the left toolbar (such as Force Snap to Grid Vertices or Unconstrained Movement) are now easy to tell apart. Toggles that are off are dimmed, toggles that are on get a colored ring and a small colored dot, and hovering no longer makes an off toggle look on. Choice tools such as Select or Draw Walls work the same way: the selected one gets the colored ring, the others are dimmed. Works in light and dark themes and with Carolingian UI, following its color theme. On by default; players can turn it off for themselves.

## [14.2.2] - 2026-11-08
### Changed
- **Performance features**: Players can now turn each performance feature on for themselves even if the GM left it off, not only off. Their personal setting offers **Use World Setting** (the default, follows the GM), **On** and **Off**. Anyone who had turned a feature off keeps it off.

### Fixed
- **Settings Dashboard**: The personal Readable Text Size settings are no longer greyed out with "your choice has no effect" when the GM's setting is off. Your choice always applied; only the dashboard said otherwise.

## [14.2.1] - 2026-11-08
### Changed
- **Performance settings**: The five performance features from 14.2.0 now have their own **Performance** tab in the Settings Dashboard, and the players' personal options for them are grouped in one Performance section under Personal Preferences. Nothing else changes: your settings stay as they are.

## [14.2.0] - 2026-11-08
### Added
- **Lightweight Chat & Sidebar Lists**: Long chat logs and large directories scroll and update faster. The browser skips drawing chat messages and sidebar entries that are out of view. Nothing changes visually. Off by default for now: the GM can turn it on in the Settings Dashboard, and players can turn it off for themselves.
- **Batched Sidebar Updates (Experimental)**: The Combat Tracker and sidebar directories no longer redraw again and again in busy moments. An area spell damaging many creatures redraws the Combat Tracker once instead of once per creature, closed sidebar tabs catch up when you open them, and hit point changes no longer rebuild the Actors folder list. Experimental and off by default: if the Combat Tracker or a directory shows outdated information with it on, turn it off and let me know.
- **Idle Frame Rate**: The canvas can drop to a lower frame rate while nobody does anything and nothing moves, and returns to normal on the next mouse movement, key press, token movement or chat message. Saves battery, heat and fan noise. Off by default; players can turn it off and choose the idle frame rate for themselves.
- **Throttled Vision Updates While Moving (Experimental)**: Smoother token movement in scenes with many walls: a moving token's vision and light are recalculated a limited number of times per second instead of every frame, and exactly at the end of the move. Experimental and off by default.
- **Lighter Video Playback**: Animated maps, tiles and tokens stop updating while they are off screen, and can optionally be limited to fewer frames per second. Videos keep playing, so timing and sound don't change. Off by default; players can turn it off and set the limit for themselves.
- All of the new performance features work together with Prime Performance.

## [14.1.2] - 2026-11-07
### Fixed
- **macOS Canvas Performance**: On Macs, the canvas no longer slows down more and more as tokens are added to a scene. Scenes with dozens of tokens that ran at 20–50 FPS now run at the display's full refresh rate again. Nothing changes on Windows or Linux.

## [14.1.1] - 2026-11-07
### Fixed
- **Hide Private GM Rolls from Players**: No more libWrapper warning that Nik's Foundry Tweaks and Nik's DnD5e Tweaks "modify the same FoundryVTT functionality" when chat messages are shown. Private GM rolls stay hidden exactly as before.

## [14.1.0] - 2026-11-07
### Added
- **French translation**: The module is now available in French, reviewed by Kameleau. Thank you!

## [14.0.0] - 2026-11-06
### Added
- **Nik's Foundry Tweaks**: First release. The system-independent features of Nik's DnD5e Tweaks now live in this module, so they work in any game system: Readable Text Size, Sheet Pop-out Button, Clean Sheet Window Titles, Context Menu Styling, Reliable Chat Log Auto-Scroll, Hide Private GM Rolls from Players, Actor Directory Disposition Dots, Sidebar Multi-line Names, Sync Browser Tab Title, Toolbar Limitation, Carolingian UI Theme Harmony, Clear Targets Token Control Button, Disable Underground Token Hiding, Enhanced Teleport Targeting UI, Auto-Add Tokens to Combat, Auto-Unpause When Logging In and Debug Mode, plus two fixes for Foundry bugs.
- **Settings Dashboard**: The dashboard moved here too and is now shared: Nik's DnD5e Tweaks (from 14.70.0) adds its settings to the same window, marked with a small **5e** badge. It is called **Nik's Tweaks** now.
- **Settings carry over**: The first time a world loads with this module, the settings of these features are copied over from Nik's DnD5e Tweaks: world settings, each GM's auto-unpause choice, and each player's personal preferences. Settings you haven't changed keep their defaults, and "New" badges don't light up for settings you already knew.
- **Backups**: Settings exports made with older versions of Nik's DnD5e Tweaks can be imported here; the moved settings are restored in this module.
- **Older Nik's DnD5e Tweaks**: While a Nik's DnD5e Tweaks older than 14.70.0 is active, this module does nothing and asks the GM to update, so no feature runs twice.
