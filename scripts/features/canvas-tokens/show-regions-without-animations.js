/**
 * Feature: Show Regions When Animations Are Off
 * Description: On a client that doesn't draw Sequencer effects (Sequencer's "Enable Effects" off, or Photosensitive
 *              Mode), a region that is hidden from the user but has a Sequencer animation playing on it is shown
 *              anyway, in Foundry's normal region look. Spell areas whose region Automated Animations or Boss Loot FX
 *              hid ("Always for GM", "Only on Region Layer") stay visible to players who turned animations off. The
 *              region shows only while the animation that the other players see is playing.
 *
 * Direct reference to Foundry V14 and Sequencer:
 * - Region#isVisible decides per user from RegionDocument#visibility (CONST.REGION_VISIBILITY), #active and the
 *   region layer; Region#_refreshVisibility copies it to the fill (Region##highlight). The getter is wrapped: when
 *   core says hidden, the region is shown if an effect plays on it, it is active (or the user is GM), not hidden
 *   (templates placed hidden get RegionDocument#hidden), not filtered out and not being edited (hasPreview).
 * - Which effects play here and on which region: scripts/utils/sequencer-effects.js. An effect limited to other users
 *   never plays on this client, so it reveals nothing. Persistent effects play again on every scene load
 *   (Sequencer's EffectManager reads them from the flags), so the hooks see them after a reload too.
 *
 * @introduced v14.38.0
 */
import { debug, isFeatureActive } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";
import { regionOfEffect, sequencerEffectsHidden } from "../../utils/sequencer-effects.js";

/** @type {Map<string, Set<object>>} Region id -> Sequencer effects playing on it */
const playing = new Map();
let initialized = false;

const isActive = () => sequencerEffectsHidden()
    && isFeatureActive("enableShowRegionsWithoutAnimations", "clientEnableShowRegionsWithoutAnimations");

/**
 * Whether core hid this region only through its visibility mode, and an animation plays on it.
 * @param {Region} region
 * @returns {boolean}
 */
function canReveal(region) {
    const doc = region.document;
    if (!playing.get(doc.id)?.size) return false;
    if (region.isPreview || region.hasPreview || region.isFilteredOut || doc.hidden) return false;
    return doc.active || game.user.isGM;
}

function refresh(regionId) {
    const region = canvas.regions?.get(regionId);
    if (region && !region.destroyed) region.renderFlags.set({ refreshVisibility: true });
}

/** Redraw the visibility of every region with an animation, e.g. after a setting changed. */
export function refreshShowRegionsWithoutAnimations() {
    if (!canvas.ready) return;
    for (const regionId of playing.keys()) refresh(regionId);
}

function onCreateEffect(effect) {
    const region = regionOfEffect(effect);
    if (!region) return;
    let effects = playing.get(region.id);
    if (!effects) playing.set(region.id, effects = new Set());
    effects.add(effect);
    debug("Show regions without animations: animation started on region", region.name, effect.data?.file);
    refresh(region.id);
}

function onEndEffect(effect) {
    for (const [regionId, effects] of playing) {
        if (!effects.delete(effect)) continue;
        if (!effects.size) playing.delete(regionId);
        refresh(regionId);
    }
}

export function initShowRegionsWithoutAnimations() {
    if (initialized || !game.modules.get("sequencer")?.active) return;
    initialized = true;

    // Effects are tracked on every client, so turning the setting on works without a reload.
    Hooks.on("createSequencerEffect", onCreateEffect);
    Hooks.on("endedSequencerEffect", onEndEffect);
    Hooks.on("deleteRegion", doc => playing.delete(doc.id));
    Hooks.on("canvasTearDown", () => playing.clear());

    patchMethod(
        "foundry.canvas.placeables.Region.prototype.isVisible#get",
        function (wrapped) {
            const visible = wrapped();
            if (visible || !isActive() || !canReveal(this)) return visible;
            return true;
        },
        "WRAPPER"
    );
}
