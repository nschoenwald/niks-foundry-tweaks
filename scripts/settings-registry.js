/**
 * Settings registry
 * -----------------
 * Holds what the settings dashboard shows: the registered modules, their merged tabs / sections / settings,
 * and the "handled by another module" rules. The dashboard renders only from here.
 *
 * Schema entries keep the module's own key as `settingKey` and get `module` plus a unique `key`
 * ("<module>.<settingKey>", the full setting id). `parentKey` and `pairedWith` are qualified the same way,
 * unless they already are, so they can point into another module.
 *
 * Also holds feature extensions: system add-ons hand core features their system-specific parts
 * (labels, predicates) through `extend(featureId, data)`.
 *
 * @introduced v14.0.0 (moved from Nik's DnD5e Tweaks 14.69.0)
 * @updated v14.28.1 (Select `choices` given as an object are converted to the array form)
 */

/** @type {Map<string, {id: string, title: string, docsUrl: string, badge: string}>} */
const _modules = new Map();

/** Order of a tab that doesn't set one: after core's topic tabs, before "Utilities & Debug" (100). */
const DEFAULT_TAB_ORDER = 90;

/** @type {object[]} Merged tabs, in registration order (see getTabs for display order). */
const _tabs = [];

/** @type {Map<string, object>} Every registered entry by full setting id. */
const _settings = new Map();

/** @type {Record<string, {label: string, isActive: () => boolean}>} */
const _unavailableWith = {};

/**
 * Register a module that contributes settings to the dashboard.
 * @param {object} data
 * @param {string} data.id        Package id; the settings namespace.
 * @param {string} data.title     Display name.
 * @param {string} [data.docsUrl] README base URL; an entry's `docs` anchor is appended.
 * @param {string} [data.badge]   Short label shown on this module's entries (e.g. "5e"). Core's own entries have none.
 */
export function registerModule({ id, title, docsUrl = "", badge = "" }) {
    _modules.set(id, { id, title, docsUrl, badge });
}

/**
 * @param {string} id
 * @returns {{id: string, title: string, docsUrl: string, badge: string}|undefined}
 */
export function getModule(id) {
    return _modules.get(id);
}

/** @returns {string[]} Ids of all registered modules. */
export function getModuleIds() {
    return [..._modules.keys()];
}

/**
 * Register modules that can take over a feature completely. Entries tagged `unavailableWith: "<id>"` are
 * locked in the dashboard while `isActive()` returns true.
 * @param {Record<string, {label: string, isActive: () => boolean}>} rules
 */
export function registerUnavailableWith(rules) {
    Object.assign(_unavailableWith, rules);
}

/**
 * @param {string} [id]
 * @returns {{label: string, isActive: () => boolean}|null}
 */
export function getUnavailableWith(id) {
    return (id && _unavailableWith[id]) || null;
}

/**
 * Full setting id of a key: kept when it already contains the namespace.
 * @param {string} moduleId
 * @param {string} key
 */
function qualify(moduleId, key) {
    if (!key) return key;
    return key.includes(".") ? key : `${moduleId}.${key}`;
}

/**
 * Dashboard choices are `[{ value, label }]`. Also accept the `{ value: label }` object that
 * `game.settings.register` uses, so one add-on entry in that form can't break the whole dashboard.
 * @param {*} choices
 * @returns {{value: string, label: string}[]}
 */
function normalizeChoices(choices) {
    if (Array.isArray(choices)) return choices;
    if (choices && (typeof choices === "object")) {
        return Object.entries(choices).map(([value, label]) => ({ value, label: String(label) }));
    }
    return [];
}

/**
 * Add a module's schema. Tabs and sections with the same id as existing ones are merged into them; the first
 * registration keeps its label, icon, description and `order`. Tabs are shown by `order` (core: Personal
 * Preferences 0, UI & Visuals 10, Canvas & Tokens 20, Combat Flow 30, Utilities & Debug 100).
 * @param {string} moduleId
 * @param {object[]} schema  Tabs → sections → settings.
 */
export function registerSettings(moduleId, schema) {
    if (!_modules.has(moduleId)) throw new Error(`Settings registry: register module "${moduleId}" first.`);
    for (const tabData of schema) {
        let tab = _tabs.find(t => t.id === tabData.id);
        if (!tab) {
            tab = { ...tabData, order: tabData.order ?? DEFAULT_TAB_ORDER, sections: [] };
            _tabs.push(tab);
        }
        for (const secData of tabData.sections ?? []) {
            let section = tab.sections.find(s => s.id === secData.id);
            if (!section) {
                section = { ...secData, settings: [] };
                tab.sections.push(section);
            }
            for (const data of secData.settings ?? []) {
                const entry = {
                    ...data,
                    ...(("choices" in data) ? { choices: normalizeChoices(data.choices) } : {}),
                    module: moduleId,
                    settingKey: data.key,
                    key: qualify(moduleId, data.key),
                    parentKey: qualify(moduleId, data.parentKey),
                    pairedWith: qualify(moduleId, data.pairedWith)
                };
                if (_settings.has(entry.key)) {
                    console.warn(`Settings registry: "${entry.key}" is registered twice; keeping the first.`);
                    continue;
                }
                _settings.set(entry.key, entry);
                section.settings.push(entry);
            }
        }
    }
}

/** @returns {object[]} The merged tabs, by `order` (registration order for equal values). */
export function getTabs() {
    return [..._tabs].sort((a, b) => a.order - b.order);
}

/** @returns {object[]} Every registered entry. */
export function getAllSettings() {
    return [..._settings.values()];
}

/**
 * Find the full setting id for a key. Accepts a full id, or a bare key (preferring `preferModule`).
 * @param {string} key
 * @param {string} [preferModule]
 * @returns {string|null}
 */
export function resolveSettingId(key, preferModule) {
    if (!key) return null;
    if (_settings.has(key)) return key;
    if (preferModule && _settings.has(`${preferModule}.${key}`)) return `${preferModule}.${key}`;
    for (const entry of _settings.values()) {
        if (entry.settingKey === key) return entry.key;
    }
    return null;
}

/** @type {Map<string, object[]>} Extension data per core feature id. */
const _extensions = new Map();

/**
 * Hand a core feature system-specific data. What a feature reads is documented in its file header.
 * @param {string} featureId  e.g. "contextMenuStyling"
 * @param {object} data
 */
export function extend(featureId, data) {
    if (!data || (typeof data !== "object")) return;
    if (!_extensions.has(featureId)) _extensions.set(featureId, []);
    _extensions.get(featureId).push(data);
}

/**
 * @param {string} featureId
 * @returns {object[]} Every extension registered for the feature, in registration order.
 */
export function getExtensions(featureId) {
    return _extensions.get(featureId) ?? [];
}
