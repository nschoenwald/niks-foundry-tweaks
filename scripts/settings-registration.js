/**
 * Registers this module's settings from the dashboard schema (`settings-schema.js`), so key, scope, type, default,
 * choices and reload flag are defined once. What a setting does when it changes lives in `settings-handlers.js`.
 *
 * Every setting is `config: false`: Foundry's Configure Settings never shows them, the dashboard of Nik's Foundry
 * Tweaks does. Name and hint are registered anyway (from the schema), since Foundry and other modules may show them.
 *
 * @introduced v14.29.0 (replaces the registrations written out in main.js; same file as niks-dnd5e-tweaks' settings-registration.js, apart from the internal settings at the end)
 * @updated v14.32.0 (schema type "Array" for list settings)
 */
import { MODULE_ID } from "./context.js";
import { getSettingsSchema } from "./settings-schema.js";
import { SETTING_HANDLERS } from "./settings-handlers.js";
import { ListSettingType } from "./settings-list-editor.js";

/** Schema type → setting data type. "Array": list settings (`list: true`) stored as arrays of strings. */
const SETTING_TYPES = Object.freeze({
    Array: ListSettingType,
    Boolean: Boolean,
    Number: Number,
    String: String,
    Select: String,
    FilePicker: String,
    Color: String
});

/**
 * Every setting entry of the schema, in dashboard order.
 * @returns {object[]}
 */
function _schemaSettings() {
    return getSettingsSchema().flatMap(tab => (tab.sections ?? []).flatMap(section => section.settings ?? []));
}

/**
 * The data passed to `game.settings.register` for a schema entry.
 * @param {object} entry
 * @returns {object}
 */
export function buildSettingData(entry) {
    const type = SETTING_TYPES[entry.type];
    if (!type) throw new Error(`${MODULE_ID} | Setting "${entry.key}" has the unknown schema type "${entry.type}"`);
    const data = {
        name: entry.name,
        hint: entry.hint,
        scope: entry.scope,
        config: false,
        type,
        default: entry.default
    };
    if (entry.scope === "world") data.restricted = true;
    if (Array.isArray(entry.choices)) data.choices = Object.fromEntries(entry.choices.map(c => [c.value, c.label]));
    if (entry.requiresReload) data.requiresReload = true;
    if (entry.filePicker) data.filePicker = entry.filePicker;
    const onChange = SETTING_HANDLERS[entry.key];
    if (onChange) data.onChange = onChange;
    return data;
}

/**
 * Register every setting of the schema, plus the internal ones the dashboard doesn't show.
 * Called once from main.js during "init".
 * @param {() => void} [registerInternalSettings]  Registers the settings that aren't in the schema.
 */
export function registerSettings(registerInternalSettings = () => {}) {
    const keys = new Set();
    for (const entry of _schemaSettings()) {
        if (keys.has(entry.key)) {
            console.warn(`${MODULE_ID} | Setting "${entry.key}" is listed twice in the dashboard schema`);
            continue;
        }
        keys.add(entry.key);
        game.settings.register(MODULE_ID, entry.key, buildSettingData(entry));
    }

    // A handler without a setting is a typo or a leftover
    for (const key of Object.keys(SETTING_HANDLERS)) {
        if (!keys.has(key)) console.warn(`${MODULE_ID} | onChange handler for "${key}", which isn't in the dashboard schema`);
    }

    // Internal settings the dashboard doesn't show
    registerInternalSettings();
}
