## Combat Setup & Initiative

### Auto-Add Tokens to Combat
Tokens created or dragged onto a scene while that scene has a combat are added to it automatically, whichever scene the GM is looking at. A combat not linked to a scene takes tokens from every scene. Tokens placed together are added together. Initiative isn't rolled for them. System modules can leave some tokens out (Nik's DnD5e Tweaks leaves out summoned creatures). A token that replaces another one (*Keep New* in the Duplicate Token Warning) takes over its place in the combat instead of being added again.

### Initiative Check on Combat Start
Beginning a combat while creatures still have no initiative asks first. The dialog lists who is missing (player characters first, with their players) and offers **Roll and Begin**, **Begin Anyway** or **Cancel**. Defeated creatures don't count.

### Protect Running Combats
The combat button of the Token HUD asks before it takes tokens out of a combat that has started, since one wrong click there loses a creature's initiative. Removing a creature in the combat tracker, ending the combat and deleting a token work as usual.

### Unrolled Combatants First
Before a combat starts, your creatures that still need initiative are at the top of your combat tracker: your own characters for players, NPCs for GMs. Only your display changes, not the turn order.

### New Encounter Mark
Marks the Combat tab in the sidebar when someone else creates an encounter for the current scene, until you look at it. It looks like the [Unread Chat Mark](#unread-chat-mark).

### Switch Sidebar Tab with Combat
For GMs: opens the Combat tab when an encounter is created, and the Chat tab when the combat starts. Each half can be turned off. Another tab you opened in the meantime stays open, and the first half does nothing while the tracker is popped out.

### Pop Out Combat Tracker
Opens the combat tracker in its own window when the combat starts (or already when the encounter is created), for everyone, only GMs or only players. It also opens again after a reload during a combat.
* **Position**: Each user chooses a corner, or the position where they left it last (default). Corners keep clear of the sidebar and the hotbar.
* **Close When Done**: The window closes when the last encounter ends. A window you opened yourself stays open.
* Each user can turn it off for themselves.

### Round Markers in Chat
Posts a slim divider in the chat when a combat begins, when each round starts and when the combat ends, so you can see which round a roll belongs to. Everyone reads it in their own language. Going back a round and forward again doesn't repeat it.

### Select & Show the Current Combatant
* **Select the Current Combatant**: When a creature's turn starts, its token is selected: your own for players, NPCs for GMs. With **Player Characters Too** (default), GMs also get player characters selected. Nothing is selected while you work on another layer, such as walls.
* **Pan to the Current Combatant** (off by default): Moves your view to the creature whose turn starts, unless it's near the center of your screen already. Players' views only move to creatures they can see.

### Clear Targets After Your Turn
Clears your targets when the turn of a creature you play ends, so the next creature doesn't start with them. For GMs this happens after every turn, also after those of player characters. **Restore Targets Next Turn** (off by default) gives each creature its targets from the end of its last turn back when its next turn starts. Creatures that are defeated, gone or out of sight are left out, and nothing happens if you already target something.

### Hide Enemies in the Tracker
Hides enemies from players in the combat tracker **until the combat starts** or **until their first turn**, so the tracker doesn't give away what is coming. Off by default. Enemies are Hostile and Secret tokens no player owns. You see them greyed out like any hidden combatant and can reveal one early with its eye button; whatever you choose by hand stays. Foundry whispers the initiative rolls of hidden combatants to the GM. A creature whose token is hidden stays hidden. Applies to enemies that are added after you turn it on.

### Reveal Combatants with Their Tokens
When you reveal a hidden token, its entry in the combat tracker is revealed too. With **Hide Enemies in the Tracker**, it waits until that would show the enemy.

### Hide Defeated Combatants
Leaves defeated creatures out of the combat tracker: for players, for players and in the GM's popped-out tracker, or for everyone. Off by default. A button below the list shows how many there are and brings them back. Creatures owned by players always stay, and so does the creature whose turn it is.
