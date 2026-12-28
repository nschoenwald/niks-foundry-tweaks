## Tokens & Token HUD

### Clear Targets Token Control Button
Adds a dedicated crosshair button to the canvas Token Controls toolbar, positioned directly below the core Select Targets button. Players clear their own targets; GMs clear targets across the entire canvas simultaneously. With Smart Target installed, its own Clear Targets button is hidden while this one is shown (its Alt+C shortcut still works).

### Disable Underground Token Hiding
Prevents tokens with negative elevation from disappearing behind the scene background layer.

### Instant Elevation Steps
When a token's elevation changes without it moving across the map, for example with **Q** and **E** (Foundry's *Descend* and *Ascend* keys), in the Token HUD or with an elevation-only waypoint, the token jumps straight to the new elevation (0 ft → 5 ft → 10 ft). Foundry otherwise animates the change like a step sideways, and the elevation in the token's tooltip counts up through every fraction in between. Moves that also go across the map still glide as before. While you hold Q or E, the token climbs or sinks at a steady pace, 4 grid steps a second (20 ft with 5 ft squares). A single press always moves at once. Users can turn it off for themselves.

### Multi-Token Status & Movement
With several tokens selected, a status effect or movement action picked in the Token HUD applies to all of them, like Foundry already does for the combat toggle and the level. Every selected token gets the state of the token whose HUD you used (on, off, or on as an overlay with right-click), so tokens that started out different end up the same. Tokens of the same actor are changed once, and a movement action skips tokens that can't use it (e.g. Fly without a flying speed). Only applies when the token whose HUD you opened is itself selected. With Nik's DnD5e Tweaks, exhaustion goes up or down one level on every selected token, and Concentrating only changes the HUD's token.

### Duplicate Token Warning
Dragging a player character onto a scene where it already has a token is usually a mistake. This asks first when you place a token of a player character, or of an NPC whose token is linked to its actor, and the actor already has one on the same scene (on any level):
* **Keep New**: places the new token, then removes the existing one(s) on that scene. If the existing token is in combat, the new one takes its place there and keeps the initiative.
* **Keep Both**: places the new token and removes nothing.
* **Cancel** (or closing the dialog): no new token.

It asks when you drag an actor onto the canvas and when you paste copied tokens, or tokens cut from another scene. If you paste several at once, one answer applies to all of them, and Cancel pastes none. Unlinked NPCs never ask, and an unlinked copy of a linked NPC doesn't count as its token. Tokens that aren't placed this way don't ask: summons, teleporting to another scene, undoing a deletion, and tokens created by macros or other modules. With Nik's DnD5e Tweaks (14.168.0 or later), the *Place Members* button of D&D 5e's groups and encounters asks too.

Regions attached to the removed token, such as an aura, are deleted with it. Players are only told about tokens the GM hasn't hidden. They need Foundry's *Delete Tokens* permission for Keep New, and the initiative isn't kept when a player replaces a token. Every user can turn the question off for themselves.

### Token HUD Size
Foundry scales the Token HUD with the canvas zoom: its buttons are tied to the size of a grid square on your screen, so they get tiny when you zoom out over a battle map and huge when you zoom in close. This keeps the HUD between a smallest and a largest size instead (default 75% to 125% of its normal size); between the two it still follows the zoom. Each player sets the sizes for themselves under *Smallest HUD Size* and *Largest HUD Size*; set both to 100% for a HUD that never changes size. Foundry's own interface scale setting is applied on top. Also applies to the Tile and Drawing HUDs. The HUD still sits exactly around the token; the hit point and resource fields stay readable on small tokens. Players can turn it off for themselves.

### Wildcard Image Picker
For tokens whose actor has *Randomize Wildcard Images* turned on in its prototype token and at least two matching images, the Token HUD gets an extra button in its right column. It opens a panel with all of them, like the status effects:
* **Click an image** to give the token that image. With several tokens of the same actor selected (and the HUD's token among them), all of them change.
* **Right-click the button** for a random image other than the current one.
* **Right-click an image** to open it in a popout, which the GM can show to the players.
* **Filter** (with nine or more images): type part of a file name to narrow the images down. Several words all have to match, in any order; case and accents don't matter, and `_`, `-` and `.` count as spaces, so `red dragon` finds `Red_Dragon_03.webp`. Enter picks the first match, Escape clears the field (press it again to go back to the map). The filter stays while you switch between images of the same token.

The panel only loads its images when you open it, and with *Image Thumbnails* on it shows the small cached thumbnails instead of the full-size files, so opening the HUD stays fast even with large token art. Videos only play while you hover them.

**Default image**: with *Randomize Wildcard Images* on, the prototype token's Appearance tab gets a *Default Wildcard Image* field. When set, placing the token uses that image instead of a random one. Tokens you paste or duplicate keep the image they have.

**Size values in file names**: a file name can set the token's size. Put the value after an underscore, directly followed by the number:
* `_width2_`, `_height2_`: size in grid units
* `_scale1.5_`, or `_scaleX` / `_scaleY` for one direction
* `_anchor0.5_`, or `_anchorX` / `_anchorY`
* `_alpha0.8_`: opacity from 0 to 1

For example `ogre_width2_height2_scale1.2_.webp`. The more specific value wins (`_scaleX` before `_scale`). Only the file name counts, not its folders. Switching images only changes the values the new file name carries; values the previous image set and the new one doesn't go back to the prototype token's, and everything else stays as it is (a token you resized by hand, a mirrored token). Values also apply when the token is placed.

Replaces the module **Token HUD Wildcard** (default images set there keep working): while that is active, this feature stays locked in the dashboard.

### Movement Action Text
When a token's movement action changes (Walk, Fly, Swim, Burrow, …), its name floats up from the token, colored and moving in the action's direction (Fly upwards in light blue, Burrow downwards in brown). Only shown for tokens you can see on the scene you're viewing, and only while Foundry's **Scrolling Status Text** setting is on. Players can turn it off for themselves.

### Reveal Observable Tokens
Players always see the tokens of actors they have Observer or Owner permission for (such as a companion, a familiar or another player's character), even where their own vision doesn't reach. Tokens they couldn't see otherwise get a hatched overlay, so it's clear they are only shown because of the permission. **Required Permission** picks "Observer or Owner" (default) or "Owner only". Tokens the GM has hidden, tokens on other levels and tokens filtered out stay hidden, and a token seen through a detection mode (tremorsense, see invisibility) keeps that mode's look. GMs see everything as before. Changes apply right away.

### Hide NPC Damage & Healing Numbers
Players don't see the floating damage and healing numbers over tokens that no player owns, so they can't read a monster's hit points from them. **Numbers to Hide** picks damage, healing or both (default both; temporary hit points count as healing). Other floating text, such as status effects, still shows. Also covers **RPG Damage Numbers**, and with Nik's DnD5e Tweaks the damage and healing flash of dynamic token rings. GMs see everything as before. Changes apply right away.

## Templates & Placement

### Enhanced Teleport Targeting UI (Automated Animations, BLFX)
Improves teleport destination picking (*Misty Step*, *Dimension Door*) for Automated Animations teleport presets and Boss Loot FX (BLFX) teleports:
* Snaps a translucent ghost token preview to the grid. It is drawn by Foundry like its drag preview, so it looks exactly like the token: Dynamic Token Ring with its colors, background, subject image and scale, plus mirroring and rotation.
* Real-time status badges for valid range, out-of-range, and wall collision.
* The range border follows the scene's grid rules: a square on square grids where every diagonal counts as 5 ft., a circle on other grids (overrides the preset's Circle / Square option). BLFX teleports and D&D 5e's Teleport activity (via Nik's DnD5e Tweaks) get their own border when the range is known: cyan, red while the destination is out of range, shaped by the grid's diagonal rule (square, octagon, hexagon or circle).
* Uninterrupted right-click canvas panning and clean <kbd>ESC</kbd> / Cancel flow.
* **BLFX**: replaces BLFX's destination crosshair (*Misty Step*, *Dimension Door*, *Void Blink*, jumps and other BLFX teleports) with the same banner and ghost preview. BLFX itself knows no range: system modules can supply it (Nik's DnD5e Tweaks reads it from the spell just used), otherwise the banner shows the distance only. Walls don't block. *Dimension Door*'s door image is shown as the preview. Right-click pans the canvas instead of cancelling; use <kbd>ESC</kbd> or Cancel. BLFX placements of objects (e.g. Portal Daggers) keep BLFX's own crosshair.
* **Automated Animations and BLFX on the same spell**: when both start a teleport for one cast (e.g. A-A's *Misty Step* preset and BLFX's auto-rec), you pick the destination once and only BLFX's teleport plays; A-A's preset range is used if nothing else gives one. Two teleports at once used to fight over the token and could leave it invisible. Turn one of them off for that spell to choose which animation you get.
* **System modules**: Nik's DnD5e Tweaks also uses the banner for D&D 5e's own Teleport activity.

### Shared Template Previews
While someone places a spell template, everyone else on the same scene and level sees it move before it is confirmed, so nobody has to ask where the *Fireball* is going. Works for templates placed by the game system or a macro and for those drawn with Foundry's template tools. With several templates in one spell, the ones already placed stay visible until all are placed.
* **Show GM Previews to Players** (default off): a GM's templates are only shown to other GMs before they are placed. Turn it on to let players see them too. A template attached to a hidden token is never shown to players early.
* Regions a macro places for the GM (a spawn area, for example) and regions the GM draws outside template mode are not shared.
* Users need Foundry's *Show Ruler* permission to share their previews (players have it by default).

Players can hide other users' previews for themselves; their own are shared either way. Replaces the module **Template Preview Broadcast**: while that is active, this feature stays locked in the dashboard.

### Fade Templates During Animations
While a Sequencer animation (from Automated Animations, Boss Loot FX or any other module) plays on a template, the template's colored fill fades to a fraction of its normal opacity, so the fireball or breath weapon isn't hidden behind it. The fill fades back in when the last animation on it ends; looping animations (*Spirit Guardians*, *Wall of Fire*) keep it faded while they last. Set how visible the fill stays under *Fill Opacity During Animations* (default 25%, 0 hides it). Animations placed at a point instead of on the template don't count. Nothing fades for players who turned off Sequencer's effects. Players can turn it off for themselves.

### Show Regions When Animations Are Off
For players whose computer struggles with animations: they can turn off Sequencer's *Enable Effects* in their own settings (or use Foundry's *Photosensitive Mode*), and everyone else keeps seeing animations. Without the animation, though, a spell area whose region is hidden from players, as Boss Loot FX does by default (*Always for GM*) and Automated Animations does with *Hide Regions on Token Layer*, would be invisible to them. With this tweak, such a region is drawn on their screen in Foundry's normal region look for as long as an animation plays on it, so they still see where the *Cloud of Daggers* or *Spirit Guardians* is. Templates placed as hidden, regions turned off, and animations shown only to certain users don't count. Players who see animations notice no change. Players can turn it off for themselves. The setting only shows up while Sequencer is active.

Players with Sequencer's effects off should leave Automated Animations' own *Automated Animations* switch on: it stops animations for their own attacks and spells on **everyone's** screen. *Fade Templates During Animations* doesn't fade the fill on their screen either, since there's no animation to make room for.

### Boss Loot FX Animation Opacity
Plays Boss Loot FX (BLFX) animations at a percentage of their normal opacity (default 75%), so tokens, templates and the map stay visible underneath. BLFX's own opacity values and fade-ins scale with it, and animations BLFX hides stay hidden. Only BLFX's own animation files are affected; Automated Animations, JB2A and other modules play as before. The caster's game sets the opacity for everyone, so it is a GM setting only. It applies to animations started after the change: looping animations already on the scene keep the opacity they started with. The setting only shows up while Boss Loot FX is active.

## Camera

### Adaptive Initial View
Foundry saves the *Initial View Position* of a scene as a center and a zoom, and uses that same zoom on every screen. A view set up on a large monitor is cut off on a laptop, and a view set up on a laptop shows much more of the map on a large monitor. With this feature, everyone sees at least the part of the map you saw when you captured the view. A window with a different shape shows some more at the sides, or at the top and bottom.

**How to use it**: move the camera where you want it, open the scene's configuration, click **Capture Current View** next to the initial view and save. The size of your window is now saved with it. Views captured before this feature existed don't have it and stay as they were until you capture them again. If you type in another zoom later, it counts for the window size of the last capture.

* The initial view is used the first time someone opens a scene after loading Foundry, and when you change it. After that, Foundry returns everyone to where they last were.
* The sidebar and other parts of the interface still cover some of the map.
* If a player's token is outside the visible part, Foundry still centers the camera on it, with the adjusted zoom.
* Foundry's limits for zooming in and out still apply.

**Show the Whole Map Without a Saved Zoom** (default off): scenes without a zoom in their initial view open with the whole map visible. If such a scene has a saved center, the camera stays there and zooms out far enough. When off, these scenes open with Foundry's default zoom.

Players can turn the feature off for themselves, and then see scenes as Foundry opens them.
