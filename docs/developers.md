System modules register into the dashboard and extend core features through the API. Register at the top level of your main script; core calls the hook once during its own `init`, after its settings are registered:

```js
Hooks.once("niksTweaks.register", (api) => {
    api.registerModule({ id: "my-module", title: "My Module", badge: "PF2", docsUrl: "https://github.com/me/my-module#" });
    api.registerSettings("my-module", [
        { id: "uiVisuals", sections: [{ id: "uiGeneral", settings: [
            { key: "enableFoo", introduced: "1.0.0", name: "Foo", hint: "…", type: "Boolean", default: true, scope: "world", docs: "foo" }
        ] }] }
    ]);
    api.extend("contextMenuStyling", { deleteLabels: ["MYSYS.Delete"] });
});
```

* Register the settings themselves with `game.settings.register` as usual; the schema only describes how the dashboard shows them.
* Give every feature (top-level entry) a `kind`: `"interface"`, `"workflow"`, `"rules"` or `"fix"`. It drives the tag, the kind filters and the presets; a feature without one has no tag and presets leave it alone. A `Select` that has no `none` / `off` / `never` choice can name the choice that leaves things as without the module with `offValue` (e.g. `offValue: "default"`), so presets and *Turn all off* can switch it off. Since 14.30.0.
* `Select` entries list their options as `choices: [{ value, label }]`. Since 14.28.1 the `{ value: label }` object that `game.settings.register` takes is accepted too and converted.
* Your module doesn't need its own Configure Settings entry: the dashboard opens from Nik's Foundry Tweaks. If you want one anyway, register a menu with `type: api.SettingsApp` under the key `settingsDashboard` (it then shows the "N new" count too).
* Reuse core's tab and section ids to place settings next to related ones, or add your own tab (give it an `order`; core uses 0, 10, 20, 30 and 100 for Utilities & Debug).
* Extensions core reads: `contextMenuStyling` (`deleteLabels`, `duplicateLabels`, `violetLabels`: i18n keys of menu entries), `hidePrivateGMRolls` (`isRoll(message)`), `autoAddTokensToCombat` (`skipToken(tokenDocument)`), `carolingianHarmony` (`combatantClass(combatant)`), `readableTextSize` (`chat: true` when your stylesheet covers chat cards).
* Sync Check: `api.syncCheck.check()` compares this client with the server; `api.syncCheck.checkUsers(userIds?)` (GM) asks connected users to do the same.
* Multi-Token Status & Movement: extension `multiTokenStatus` with `skipStatus(statusId, event)` (true leaves the other selected tokens alone for that status) and `applyStatus({ actor, statusId, active, overlay, event })` (return anything but null/undefined/false, a Promise is awaited, when you applied the status to that actor yourself; otherwise core calls `actor.toggleStatusEffect(statusId, { active, overlay })`).
* Hide NPC Damage & Healing Numbers (API_VERSION 6): `api.hideNpcHpNumbers.shouldHide(tokenDocument, "damage" | "healing")` tells whether this client should not show a damage or healing effect on that token. Use it for system effects that give away the same information as the numbers (Nik's DnD5e Tweaks: the token ring flash).
* List settings (`list: true`, a comma-separated String) open the list editor. Add `choicePicker` to pick entries from known options instead: `{ getGroups: () => [{ label, value?, choices: [{ value, label, img?, children? }] }], mode?: "hide" | "select" | (readValue) => …, normalize?: (entry) => value|null, noun?, resetTitle? }`. `"hide"` shows eye icons (stored values are hidden), `"select"` checkboxes; a `mode` function gets `readValue(settingKey)` for the dashboard's unsaved value of another setting. Groups with a `value` get an "All …" toggle, and options under a picked group or option show as included. Entries that match no option are kept. Needs 14.7.0 (`api.API_VERSION` 2); older versions show the list editor.
* Teleport picker (API_VERSION 3): `api.teleportTargeting.isActive()` and `await api.teleportTargeting.pickDestination({ sourceToken, itemName?, range?, checkCollision?, customImg?, customImgScale? })` → `{ x, y, rotation, distance, center }` (top-left `x`/`y`), `null` when cancelled, `undefined` when it couldn't start. Extension `teleportTargeting`: `{ getTeleportInfo: ({ sourceToken, source }) => ({ range, itemName }) }` supplies range (scene units) and name for BLFX teleports.
* Region effect fix (API_VERSION 7): `api.patchDeletedTokenRegionExit(behaviorType)` applies the Region Effects on Deleted Tokens fix to another Apply Active Effect behavior type (a system's subclass with its own `_handleRegionEvent`), e.g. `CONFIG.RegionBehavior.dataModels["mysystem.applyActiveEffect"]`. Returns whether it patched.
* Image Thumbnails (API_VERSION 8): `const thumbs = api.thumbnails.createObserver({ root?, rootMargin? })`, then `thumbs.observe(images)` swaps each image for a small thumbnail cached in the browser as it scrolls into view. Call it before the images are attached (or while they are lazy and off screen), so the full-size files never load. Keep one observer per list and call `thumbs.disconnect()` when the list is rendered again or closed. Does nothing while the feature is off; `api.thumbnails.isActive()` tells whether it is on. Nik's DnD5e Tweaks uses it for the D&D 5e Compendium Browser.
* Helpers: `api.createContext({ moduleId, label, debugNamespace: "niks-foundry-tweaks" })` (logging, cached setting reads, feature checks following the shared Debug Mode) and `api.attachHudPositioning(element)` (keeps a floating banner centered on the visible canvas).
