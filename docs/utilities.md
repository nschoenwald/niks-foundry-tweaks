## Fixes

### Reliable Chat Log Auto-Scroll
Keeps the chat log scrolled to the bottom when new cards appear, trays expand, dice are revealed or images load after the fact. Only your own scrolling (mouse wheel, keys or dragging the scrollbar) stops it, so you can read older messages undisturbed; scrolling back to the bottom resumes it. It also catches up when you switch back to the chat tab or expand the sidebar.

### Sync Check
Every change in Foundry (an effect added, HP lost, a token moved) goes through the server, which passes it on to everyone connected. Someone who is disconnected at that moment never receives it, and Foundry doesn't send it again later. When a connection is lost for 5 seconds or longer, Foundry reloads the page once it is back, which catches up. After a shorter drop it doesn't, so that player can keep seeing an outdated state, e.g. an effect only they still see, or one everyone else sees but they don't.

This feature compares a user's game with the server after a short drop, when their browser tab comes back after at least a minute in the background (at most once every 5 minutes), or when a GM right-clicks a user in the Players list and picks **Check Sync** (or **Check Sync for All**). It looks at actors, their items and effects, and the tokens of the scene the user is viewing.

If everything matches, nobody sees anything. If something really differs (it is checked twice, so changes still on their way don't count), the user and the GMs get a whispered chat message. The user gets a **Reload** button; GMs see what differs and whether the user has caught up.

Players also get **Sync Now**, which applies the missed changes to actors, their items and their effects without reloading, then checks the result against the server. If something can't be applied this way (for example a token difference or a new actor), the message asks them to reload. GMs only get Reload, because replaying changes on a GM's client could make other modules' automation run twice. Players only see the names of documents they own. If the check itself can't run after a drop, the message says the game *may* be out of sync. No player opt-out, since the message is mainly there for the GM.

Not checked yet: effects stored on items, changes to a token other than its items and effects (such as position or an unlinked token's HP), other scenes, and other document types such as journals or combats.

### Dice So Nice Fixes & Performance Improvements
Makes the 3D dice of [Dice So Nice](https://foundryvtt.com/packages/dice-so-nice) lighter on the graphics card and the processor, and fixes several of its bugs. The dice look the same. One setting covers everything, for all users; changing it needs a reload. It does nothing while Dice So Nice isn't active.

**Performance**
* Dice lying still are no longer redrawn with every frame, only when something changes. This matters most with persistent dice on the table. Glowing outlines, animated dice and special effects keep running.
* Each drawn frame costs less: smaller image buffers, and shadows are only redrawn when a die moves.
* The physics simulation pauses once all dice on the table have come to rest.
* The first roll no longer stutters or skips part of its animation. Dice that appear for the first time are prepared before the throw starts moving, so a throw with new dice may start a moment later (usually well under a second, at most about 3 seconds) and then runs smoothly.
* Dice are also prepared ahead of time in the background, so that the first throw doesn't have to wait: after loading, after resizing the window, and when someone connects or changes their dice. The game can pause briefly (well under a second) while this happens. Whose dice depends on **Performance Mode** in Foundry's own settings, which everyone sets for their own computer:
  * **Low**: none. Saves the most graphics memory.
  * **Medium**: only your own.
  * **High** and **Maximum**: everyone's. With many different designs only part of the other users' dice are prepared, to limit the graphics memory used.

**Fixes**
* An error during a roll no longer blocks all later rolls and their chat messages.
* Persistent dice stay on the table, where they were, when the window is resized.
* Dice you drag or throw around on the table move at the right speed on every monitor. They were too fast, more so at high refresh rates.
* Dice you drag around make the sound of their material, and coins sound like coins.
* Fading out one persistent die no longer fades others with the same look.
* A missing image or 3D model of a dice set no longer stops dice from loading. Affected dice show plain numbers.
* Dice of a new roll are no longer hidden too early by the timer of an earlier one.
* Changing the shadow quality works without a reload.

Made for Dice So Nice 6.4.6 and later 6.4 versions. With any other version it stays off, so an update of Dice So Nice can't clash with it.

## GM Convenience

### Auto-Unpause When Logging In
Per-user GM setting to automatically unpause the world upon login (**Always**, **When no players connected**, or **Never**).

### Delayed Disconnect Warning
Foundry shows "You have lost connection to the server" the moment the connection drops, followed by "Server connection re-established" a second later on a short hiccup. With this feature the warning only appears when the connection stays lost for a few seconds: 5 by default, adjustable from 0 to 60 with **Disconnect Warning Delay (Seconds)**. Drops that reconnect sooner show neither message. Longer outages behave as in core (warning, then the page reloads once the connection is back). Foundry reloads the page whenever a reconnect takes 5 seconds or longer, so with a longer delay such a reload can happen without any warning.

## Diagnostics

### Debug Mode
Enables diagnostic logging in the browser console, for this module and every Nik's Tweaks module that uses the dashboard.
