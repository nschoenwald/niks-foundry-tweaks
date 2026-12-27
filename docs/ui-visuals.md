## General Interface

### Readable Text Size
Enlarges body text and adds space between lines, without making the rest of the interface bigger the way Foundry's **Font Size** setting does.
* **Covers**: journal pages (while reading and while editing). System modules extend it to their sheets, tooltips and chat cards; with [Nik's DnD5e Tweaks](https://github.com/nschoenwald/niks-dnd5e-tweaks), that is item descriptions, biographies, items expanded on a sheet and item tooltips. Headings scale along; buttons and the rest of the interface keep their size.
* **Levels**: **Comfortable** (default, journals 14px → 16px), **Large** (journals 18px), or **Off** for the system's own sizes. Both still follow Foundry's Font Size setting.
* **Chat Cards**: With a system module that supports it (such as Nik's DnD5e Tweaks), **Readable Text Size in Chat Cards** also enlarges descriptions inside chat cards (off by default, as it makes cards taller). Without one, the option is hidden.
* **World Default & Personal Override**: The GM picks the size (and the chat card option) for everyone. Each player can override both for their own screen (**On your screen** in the feature); their default is **Use World Setting**.

### Context Menu Styling
Color-codes right-click context menu options across sheets, compendiums, directories, and chat:
* **Destructive Actions** (Delete, and entries Foundry marks with a trash icon such as Remove Combatant): red.
* **Additive Actions** (Duplicate, Copy to Folder, entries with a copy icon): green.
* **Visibility Actions** (Reveal / Conceal chat messages): violet.

Entries are recognized by what they are, not by their wording, so it works the same in every language and leaves entries like "Copy Compendium ID" or "Remove Macro" (which only clears a hotbar slot) alone. The colors follow the menu: lighter on dark menus, darker on light ones. System modules can add their own menu entries, so system-specific entries are colored too.

### Actor Directory Disposition Dots
Displays colored disposition dots (Friendly, Neutral, Hostile, Secret) next to actor names in the sidebar.

### Sidebar Multi-line Names
Long names of actors, items, scenes and other documents in the right sidebar wrap onto several lines instead of being cut off.

### Expand Sidebar Folders for Players
Players start with every folder in the sidebar directories (Actors, Items, Journal and the others) and the Compendium tab open. Players usually see only a few documents, so showing them all at once beats clicking folders open after every reload. Folders a player closes stay closed until the next reload, and folders created during the session start open. GMs are not affected. Players can turn it off for themselves.

### Copy & Move to Folder
Adds **Copy to Folder…** and **Move to Folder…** to the right-click menu of documents in the sidebar: scenes, actors, items, journals, roll tables, card stacks, playlists and macros, and the entries of unlocked compendiums. Both open a short dialog with the directory's folders in the same order and nesting as the sidebar, plus **(No Folder)** for the top level. No more dragging through long, collapsed folder lists.

- **Move** puts the document into the chosen folder. Its current folder is marked and can't be picked.
- **Copy** creates a copy in the chosen folder, like Duplicate. In another folder the copy keeps its name; in the same folder it is called "Copy of …".
- Players see the entries for documents they own (Copy also needs permission to create that kind of document). In compendiums, only the GM sees them, and only while the compendium is unlocked. The entries only appear when the directory has folders.

The GM can turn the feature off.

### Scene Thumbnail Editor
For GMs: choose which part of a scene its thumbnail in the sidebar shows. Right-click a scene and pick **Adjust Thumbnail…**. A window shows the whole scene, also of scenes you aren't viewing.

- **Drag** the frame to move it, and **scroll** or use the slider to zoom. The arrow keys, + and - work too. A preview shows the result.
- **Level**: in scenes with several levels, pick the one to show.
- **Reset** puts the frame back to the part Foundry shows by itself.
- The window remembers the frame of each scene, so you can adjust it later.
- Thumbnails are up to 600 × 200 pixels, twice Foundry's size, so they stay sharp.

Foundry's own **Generate Thumbnail Image** replaces the thumbnail with the automatic one, and a duplicated scene starts with the automatic one too. To get yours back, open the window and save. Needs the permission to upload files and doesn't work while the game canvas is disabled. Scenes in compendiums are not covered.

The GM can turn the feature off.

### Compact File Picker
Fits more files into Foundry's file picker (the Image Browser and the other file and folder pickers):

- **Resizable.** Drag the bottom-right corner. The picker opens at that size from then on, and keeps it while you browse and search instead of shrinking to the folder's content. Tiles fill the extra width with more columns.
- **Small Tiles view.** A new display mode next to Tiles, with tiles two thirds the size, so about eight fit across the default width instead of five.
- **Less height spent on controls.** The source tabs show the icon beside the name; the S3 bucket, search field and display mode buttons share one row (the bucket list is hidden when the world has only one bucket); upload and selected file share one row, with icons instead of labels.
- **Favorites fold to one line.** A small arrow after "Favorites" shows that more are hidden; hover over the row (or tab into it) to show all of them.
- **Remembers your display mode** between sessions, not just until the next reload.
- **Clearer highlight** of the current or picked file in the tile views.

See also [Image Thumbnails](#image-thumbnails), which makes folders with many large images much faster.

The GM can turn the feature off.

### Image Thumbnails
Foundry shows images at full size and lets the browser shrink them, so a folder of large portraits or maps in the file picker, or an Actors directory or bestiary compendium full of portraits, downloads and decodes megabytes of images just to show small icons. With this feature, these places show real thumbnails instead:

- **File picker:** the Tiles, Small Tiles and Thumbnails views. The large Images view still uses the original files.
- **Sidebar directories** (Actors, Items, Macros, Roll Tables, Card Stacks) and **compendium windows**. Scenes already show the small thumbnail Foundry makes for them.
- **D&D 5e Compendium Browser**, with [Nik's DnD5e Tweaks](https://nschoenwald.github.io/tweaks/) 14.152.0 or newer.

How it works:

- The first time an image appears, your browser downloads it once, shrinks it to a small thumbnail (256 px on the longest side) and keeps it in its own storage. From then on the stored thumbnail is shown: no download, almost nothing to decode, so folders and lists open and scroll quickly.
- Images load as they scroll into view, a few at a time. SVG icons and animated GIFs still use the original files. Small images, such as most item icons, are stored as they are.
- Thumbnails are kept per browser, up to the **Thumbnail Storage Limit** (an *On your screen* option of the feature) (default 1,024 MB, roughly 50,000 to 100,000 thumbnails). When it is full, the thumbnails you haven't seen for the longest time are removed first. Thumbnails are also made again after 30 days. If you replace an image under the same name, choose **Refresh Thumbnails** in the picker's ⋮ menu to update the current folder right away (the sidebar and compendiums show the new thumbnail the next time they are drawn).
- Works with User Data, Core Data and Amazon S3. For S3, the bucket must allow cross-origin requests, which Foundry already needs for S3 images on the canvas. If a thumbnail can't be made, the original image is shown.

The GM can turn the feature off; players can turn it off for themselves.

### Folder Indentation & Colors
Sets how far the contents of folders are indented, in the sidebar and in compendium windows, and closes each open folder with a line in its color. With nested folders you can see at a glance where one ends. **Indentation (px)** sets the width of both (1 to 16, default 4). Each player chooses for their own screen.

### Ownership Markers
For GMs: small shapes next to each document show which players can see it, in the players' colors. They appear for actors, items, journals, macros, roll tables and card stacks in the sidebar, and for the pages in a journal's table of contents.

* **Shapes**: diamond for Limited, square for Observer, circle for Owner, ✕ for no access. A triangle marks a journal page that takes over the access of its journal.
* **All Players**: The four-colored shape is the default for everyone. A player only gets a shape of their own if their access differs from it, including players who are shut out of a document everyone else can see.
* **Details**: Hover over the shapes to see each player's access level.
* **Change Ownership**: Click the shapes to open Foundry's ownership window. Documents no player can see have no shapes; a share icon to click appears while you hover over them.

Entries in compendiums have no markers, because the compendium's own ownership decides there. With Carolingian UI, its own switch on journal pages shows the default for all players, and only players who differ get a shape. Each GM chooses for their own screen.

### Scene Navigation Markers
For GMs: a small compass in the corner of a scene in the sidebar shows that the scene always stays in the navigation bar at the top, active or not. It appears and disappears right away when you use **Toggle Navigation**. A scene that is only in the bar because it is active has no compass. Each GM chooses for their own screen.

### Offline Player Colors
Players who are offline keep their color in the player list, where Foundry shows all of them in gray. Each player chooses for their own screen.

### Colors from Image
A palette button next to the background color in a scene's and a level's configuration, and next to the color in the player configuration. It offers up to six clearly different colors from the background image or the avatar; click one to use it. For scenes, the first color (set apart by a dashed frame) is the average of the image's outer edge, which blends the map into the canvas around it. The button uses the image chosen in the window, even before you save, and works with video backgrounds. Images on another server can only be read if that server allows it.

### Macro Editor Improvements
* **Apply**: A button next to **Save Macro** (or Ctrl+S, Cmd+S on a Mac) saves the macro without closing its window. The code editor keeps your cursor and its undo history.
* **Window Size**: Macro windows open in the size you last gave one.

### Close Main Menu by Clicking Outside
A click anywhere outside the main menu (the one Escape opens) closes it, instead of only its small ✕ or another Escape.

### Paused Game Border
A colored glow around the whole screen while the game is paused, so nobody misses it. Off by default. The GM picks the color, and players can turn it off for themselves.

### Sync Browser Tab Title
Dynamically updates the browser tab title with the name of the active scene being viewed.

### Toolbar Limitation
Keeps the scene controls toolbars on the left in one column each and lets a toolbar scroll when its buttons don't fit the space above the Players list. Foundry would otherwise wrap the extra tools into more columns and push the scene navigation to the right. It uses the height there is, with no fixed button count: on a tall screen nothing changes, on a smaller one (or with the Players list expanded) the toolbar scrolls with the mouse wheel, and arrows at its top and bottom show there is more and scroll it when clicked. The selected tool stays in view, and each toolbar remembers where you scrolled it. Personal setting.

### Clearer Scene Control Toggles
Makes on/off toggles in the left scene controls toolbar (such as **Force Snap to Grid Vertices**, **Toggle Notes Display** or **Unconstrained Movement**) easy to tell apart at a glance. Toggles that are off look like normal buttons with a dimmed icon. Toggles that are on keep the normal background but show their icon at full strength, with an accent-colored ring and a small accent dot in the corner, The same applies to choice tools such as **Select** or **Draw Walls**: the selected tool gets the ring and a full-strength icon (no dot, so it never looks like a toggle), and the other choice tools are dimmed. Hovering a button no longer makes it look switched on or selected. One-click buttons such as **Clear** keep their usual look. Works with light and dark interface themes, and with **Carolingian UI**'s left controls, where it follows the active Carolingian color theme. Players can turn it off for themselves (**On your screen** in the feature).

### Carolingian UI Theme Harmony
Adapts the Settings Dashboard and floating canvas banners to **Carolingian UI** color palettes, typography and top scene navigation offsets. System modules add their own parts (with Nik's DnD5e Tweaks: chat cards, template and summoning HUDs, and legendary action placeholders in the Combat Carousel).

## Sheets & Items

### Sheet Pop-out Button
Adds a dedicated **↗ pop-out button** to Actor and Item sheet window headers to detach them into separate browser windows with one click. Automatically hides when already detached.

### Remember Windows
Sheets and journals open where you last moved them, in the size you last gave them, also after a reload. Foundry only remembers this until the page is reloaded.
* **Per document**: every actor, item, journal and other document has its own place. Windows you never moved open as usual.
* **Size** is only remembered once you resize a window, so windows that fit their height to the content keep doing that. Macro windows keep the shared size of [Macro Editor Improvements](#macro-editor-improvements) while that is on.
* **Reset Window Position** in the window's menu (⋮) forgets the place and puts the window back to its normal size in the middle of the screen.
* Kept in your browser, for the last 300 windows. Windows popped out into their own browser window aren't remembered. A window that no longer fits the screen is moved back into it.

### Clean Sheet Window Titles
Removes redundant type prefixes (e.g. *"Non Player Character:"*) from sheet headers, displaying clean titles like *"Goblin Archer"* or *"Potion of Healing"*.
* *Sub-settings*: Title Format (**Name Only**, Type: Name, Name (Type)).
* Changes apply to open sheets right away, no reload needed.

## Chat Log

### Hide Private GM Rolls from Players
Whispered, private and blind rolls made by the GM no longer show up for players as empty placeholder cards in the chat log. System modules can mark their own roll cards, so system rolls are hidden too.

### Unread Chat Mark
After a new message, the Chat tab in the sidebar stays marked until you look at the chat. Foundry only shows its dot for three seconds. The mark goes away when you open the Chat tab, expand the sidebar or pop out the chat. Your own messages, whispers to others and [round markers](#round-markers-in-chat) don't set it. **Mark Style** switches between a small dot and a highlighted button, also for the [New Encounter Mark](#new-encounter-mark).

### Full Date on Chat Timestamps
Hover the "5m ago" of a chat message to see its full date and time, in Foundry's language.

### Typing Indicator
Shows "Name is typing…" above the chat input while others write a chat message, with up to two names and a count for more. It follows the chat input into the chat pop-out and into the notification area when the sidebar is collapsed, and it floats over the chat log, so the log never jumps. Nothing is shown while someone writes a whisper (`/w`, `/gm`, `/reply`) or a message in private, self or blind mode. With **Players See Who Is Typing** off, only GMs see it. Players can turn it off for themselves; they then neither see others typing nor show up as typing.

### Chat Speaker Modes
Decides who a message typed into the chat speaks as, with one mode for the GM (**GM Speaker Mode**) and one for players (**Player Speaker Mode**):
* **Default**: Foundry's normal behaviour.
* **Disable GM speaking as PC** (GM only, the GM's default): a message the GM types while a player character's token is selected comes from the GM instead of that character. In-character messages without another speaker become out-of-character, and `/ic` or `/emote` show Foundry's "no speaker" error.
* **Force in-character**: messages come from the user's assigned character, out-of-character ones included. Whispers are left alone.
* **Always out-of-character**: messages always come from the user, never from a token.
* **Use assigned character when in-character**: in-character messages and emotes come from the assigned character instead of the selected token; out-of-character messages stay as they are.

Only messages typed into the chat input are changed. Rolls (`/r`), macros, item and ability cards, and messages created by other modules keep their speaker.

### Hide Messages from Hidden Tokens
Rolls, item and ability cards and chat messages the GM creates for a hidden token are whispered to the GMs, so players don't learn about a hidden creature from the chat. In-character messages become out-of-character messages from the GM instead (the GM probably forgot to deselect the token). Messages the GM already whispered to someone keep their recipients.
