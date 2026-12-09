/**
 * Feature: Turn Marker Layering Patch
 * Description: Combat turn markers are drawn below all tokens instead of at their token's sort order, and Secret
 * tokens no longer cut their outline into them (foundryvtt/foundryvtt#15057).
 *
 * @introduced v14.36.1
 */
import { MODULE_ID, log } from "../../context.js";

/**
 * Fix: Turn Markers Follow Their Token's Sort Order (foundryvtt/foundryvtt#15057)
 * ---------------------------------------------------------------------------
 * Token images are `PrimarySpriteMesh`es in the primary group, but everything else of a token (border, bars,
 * effects, nameplate, and the `TokenTurnMarker`, added at child index 0 with `zIndex = -Infinity`) is a child of the
 * Token placeable in `canvas.tokens.objects`, in the interface group above the primary group. `objects` is sorted by
 * elevation and `document.sort` (`PlaceablesLayer.#sortObjectsByElevationAndSort`). To make a token's image hide the
 * interface content of the tokens below it, each Token has a `voidMesh` child that renders its image with ERASE
 * blending (`PrimarySpriteMesh#_renderVoid`). So:
 * - A turn marker is erased by the images of tokens sorted above its token, but drawn over the images (and bars,
 *   names) of tokens sorted below it: Bring to Front makes it cover neighbours.
 * - A token with Secret disposition (`TokenDocument#isSecret`: Secret and the user isn't an Observer) sorted above
 *   the active token cuts its silhouette out of the marker, which shows players that the "map feature" is a token.
 *
 * This adds a container to the token layer right below `objects` that renders, each frame:
 * 1. the void of every visible Secret token (so it erases the lower interface layers as before, but nothing of the
 *    tokens),
 * 2. every turn marker of a token in `objects`, in sort order; a Secret token's own marker is followed by its void,
 *    so its marker still sits around it rather than over it.
 * In the normal `objects` pass the markers and the Secret tokens' voids are skipped (their `render` is wrapped per
 * instance the first time the pass sees them). Every other token's void then erases the markers below its image:
 * markers sit below all tokens, Secret tokens excepted. Side effect, intended: a Secret token no longer cuts its
 * outline into the bars and names of tokens sorted below it either. GMs (Observers of every token) see no Secret
 * tokens, so for them markers sit below every token. Drag previews keep core's drawing.
 *
 * Not fixed upstream as of Foundry 14.371. Add a FIXED_IN_VERSION gate once it is.
 */

const WRAPPED = Symbol(`${MODULE_ID}.turnMarkerLayering`);

/** Whether the token layer's marker pass is rendering (the wrapped render functions only draw then). */
let inPass = false;

/** Tokens found Secret by this frame's marker pass; their voids are skipped in the `objects` pass. */
const secretTokens = new Set();

/**
 * Whether a token placeable is drawn this frame.
 * @param {Token} token
 * @returns {boolean}
 */
function isRendered(token) {
    return token.visible && token.renderable && (token.worldAlpha > 0) && !token.destroyed;
}

/**
 * Wrap a token's turn marker and void so the `objects` pass skips them where the marker pass draws them.
 * @param {Token} token
 */
function wrapToken(token) {
    const marker = token.turnMarker;
    if (marker && !marker[WRAPPED]) {
        const render = marker.render;
        marker.render = function(renderer) {
            if (inPass) render.call(this, renderer);
        };
        marker[WRAPPED] = true;
    }
    const voidMesh = token.voidMesh;
    if (voidMesh && !voidMesh[WRAPPED]) {
        const render = voidMesh.render;
        voidMesh.render = function(renderer) {
            if (inPass || !secretTokens.has(token)) render.call(this, renderer);
        };
        voidMesh[WRAPPED] = true;
    }
}

/**
 * Render the Secret tokens' voids and the turn markers, below the token layer's `objects`.
 * @param {TokenLayer} layer
 * @param {PIXI.Renderer} renderer
 */
function renderPass(layer, renderer) {
    secretTokens.clear();
    const objects = layer.objects;
    if (!objects?.visible || !objects.renderable || !(objects.worldAlpha > 0)) return;
    const tokens = objects.children;
    inPass = true;
    try {
        for (const token of tokens) {
            if (!token.document?.isSecret) continue;
            secretTokens.add(token);
            wrapToken(token);
            if (isRendered(token) && token.voidMesh?.visible) token.voidMesh.render(renderer);
        }
        for (const token of tokens) {
            if (!token.turnMarker) continue;
            wrapToken(token);
            if (!isRendered(token)) continue;
            token.turnMarker.render(renderer);
            if (secretTokens.has(token) && token.voidMesh?.visible) token.voidMesh.render(renderer);
        }
    } finally {
        inPass = false;
    }
}

/**
 * Add the marker pass to a drawn token layer, right below its `objects`.
 * @param {TokenLayer} layer
 */
function addPass(layer) {
    const objects = layer?.objects;
    if (!objects || layer.children.some(c => c[WRAPPED])) return;
    const pass = new PIXI.Container();
    pass[WRAPPED] = true;
    pass.eventMode = "none";
    pass.render = renderer => renderPass(layer, renderer);
    layer.addChildAt(pass, layer.getChildIndex(objects));
}

export function initFixTurnMarkerLayering() {
    // The layer's children (the pass included) are destroyed by CanvasLayer#_tearDown on every redraw
    Hooks.on("drawTokenLayer", addPass);
    if (canvas?.tokens?.objects) addPass(canvas.tokens);
    log("Fix: Turn Marker Layering | Turn markers are drawn below all tokens.");
}
