/**
 * Feature: Token HUD Size
 * Description: Keeps the Token HUD (and the Tile and Drawing HUDs) at a usable size on screen. Core scales them with
 *              the canvas zoom, so they get tiny when zoomed out and huge when zoomed in.
 *
 * Direct reference to Foundry V14 (14.371):
 * - HeadsUpDisplayContainer#align gives the whole `#hud` layer `transform: scale(canvas.stage.scale.x)`, again on
 *   every pan and zoom (Canvas#pan → this.hud.align()).
 * - BasePlaceableHUD#_updatePosition sets `position.scale = canvas.dimensions.uiScale` (grid size / 100 × core
 *   uiConfig.uiScale) and width/height = object bounds / that scale, so the HUD's box covers the object.
 * - The contents use fixed CSS pixels (`--control-size: 35px`), so a button is 35px × zoom × uiScale on screen.
 *
 * Here: a WRAPPER on BasePlaceableHUD#_updatePosition clamps zoom × uiScale between the player's minimum and maximum
 * (percent of 1:1, times core's interface scale) and recomputes position.scale and width/height from it. The box still
 * covers the object exactly; only buttons, palettes and spacing change size. Core sets the scale only when the HUD is
 * rendered or positioned, so a `canvasPan` hook positions open HUDs again when the zoom changes.
 *
 * @introduced v14.39.0
 */
import { getSetting, isFeatureActive } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";

const BODY_CLASS = "nft-token-hud-size";

/** Zoom level the open HUDs were last positioned for. */
let lastZoom = null;

const isActive = () => isFeatureActive("enableTokenHudSize", "clientEnableTokenHudSize");

/**
 * The allowed range of the HUD's size on screen, as a factor of its 1:1 size.
 * @returns {{ min: number, max: number }}
 */
function sizeRange() {
    const coreScale = Number(game.settings.get("core", "uiConfig")?.uiScale) || 1;
    const min = Math.max(Number(getSetting("tokenHudSizeMin")) || 75, 10) / 100;
    const max = Math.max(Number(getSetting("tokenHudSizeMax")) || 125, min * 100) / 100;
    return { min: min * coreScale, max: max * coreScale };
}

/**
 * Clamp the HUD's scale after core computed it.
 * @this {foundry.applications.hud.BasePlaceableHUD}
 */
function wrapUpdatePosition(wrapped, ...args) {
    const position = wrapped(...args);
    const zoom = canvas.stage?.scale?.x;
    const bounds = this.object?.bounds;
    if (!isActive() || !zoom || !bounds || !position?.scale) return position;
    const { min, max } = sizeRange();
    const scale = Math.clamp(zoom * position.scale, min, max) / zoom;
    Object.assign(position, { scale, width: bounds.width / scale, height: bounds.height / scale });
    return position;
}

/** The HUDs of the canvas that are open. */
function openHuds() {
    const hud = canvas.hud;
    return [hud?.token, hud?.tile, hud?.drawing].filter(app => app?.rendered && app.object);
}

/** Position the open HUDs again, e.g. after the zoom or a setting changed. */
export function refreshTokenHudSize() {
    document.body.classList.toggle(BODY_CLASS, isActive());
    if (!canvas?.ready) return;
    lastZoom = canvas.stage.scale.x;
    for (const app of openHuds()) app.setPosition();
}

/** Canvas#pan: only a zoom changes the HUD's size; core moves the HUD layer itself. */
function onCanvasPan(_canvas, { scale }) {
    if (scale === lastZoom) return;
    lastZoom = scale;
    if (!isActive()) return;
    for (const app of openHuds()) app.setPosition();
}

export function initTokenHudSize() {
    patchMethod("foundry.applications.hud.BasePlaceableHUD.prototype._updatePosition", wrapUpdatePosition, "WRAPPER");
    Hooks.on("canvasPan", onCanvasPan);
    document.body.classList.toggle(BODY_CLASS, isActive());
}
