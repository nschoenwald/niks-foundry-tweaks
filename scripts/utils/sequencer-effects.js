/**
 * Helpers for features that react to Sequencer effects placed on regions.
 *
 * Direct reference to Sequencer (FoundryVTT-Sequencer 4.3.2):
 * - CanvasEffect#play calls the createSequencerEffect hook, and CanvasEffect#endEffect endedSequencerEffect, on every
 *   client that plays the effect (CanvasEffect#shouldPlay: viewed scene, `users`, `local`). Neither checks the client
 *   setting "Enable Effects" or Photosensitive Mode: those only make the effect invisible
 *   (CanvasEffect#shouldPlayVisible), so the hooks also run on clients that don't see the effect.
 * - CanvasEffect#sourceDocument / #targetDocument resolve .atLocation(region), .attachTo(region) and
 *   .stretchTo(region) to the RegionDocument.
 *
 * @introduced v14.38.0
 */

/**
 * The RegionDocument a Sequencer effect is placed on, if any. Effects placed at a point return null.
 * @param {object} effect   A Sequencer CanvasEffect.
 * @returns {RegionDocument|null}
 */
export function regionOfEffect(effect) {
    for (const key of ["sourceDocument", "targetDocument"]) {
        try {
            const doc = effect?.[key];
            if (doc?.documentName === "Region" && doc.id) return doc;
        } catch {
            // A source that can't be resolved is not a region.
        }
    }
    return null;
}

/**
 * Whether this client doesn't draw Sequencer's visual effects (Sequencer's "Enable Effects" off, or core
 * Photosensitive Mode on; both reload Foundry when changed). False without Sequencer.
 * @returns {boolean}
 */
export function sequencerEffectsHidden() {
    if (!game.modules.get("sequencer")?.active) return false;
    if (game.settings.get("core", "photosensitiveMode")) return true;
    try {
        return game.settings.get("sequencer", "effectsEnabled") === false;
    } catch {
        return false;
    }
}
