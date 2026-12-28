/**
 * Feature: Adaptive Initial View
 * Description: The initial view of a scene shows the same part of the map on every screen, and scenes without a saved
 * zoom can open with the whole map visible.
 *
 * Foundry saves the camera's center and zoom, and applies that zoom unchanged in every window. "Capture Current View"
 * in the scene configuration therefore also saves the size of the GM's window, in a flag of the scene. The first time
 * a user views the scene, the saved zoom is multiplied by how much smaller or larger their own window is.
 *
 * - Only the window size is stored, not the visible area: everything that rescales a scene (core's autoReposition,
 *   Grid Aligner, Scene Transformations) adjusts `Scene#initial`, so the two stay correct together.
 * - The window size is captured even while the feature is off. Otherwise a new capture would be combined with the
 *   window size of an older one when it is turned on again.
 * - `Canvas#initializeCanvasPosition` prefers `Scene#_viewPosition` (where the user last was) over `Scene#initial`. The
 *   wrapper fills it in before core reads it, so core still applies its zoom limits and calls its hooks.
 *
 * @introduced v14.55.0
 * @updated v14.55.1 (no player opt-out)
 */
import { MODULE_ID, isFeatureActive } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";

const FLAG = "initialViewWindow";

/**
 * The view a scene opens with in a window of a given size.
 * @param {object} data
 * @param {{x: number|null, y: number|null, scale: number|null}} data.initial   The scene's saved initial view
 * @param {{width: number, height: number}} [data.captured]   Window size the view was captured in
 * @param {{width: number, height: number}} data.window       Size of this window
 * @param {{width: number, height: number, sceneRect: {x: number, y: number, width: number, height: number}}} data.dimensions
 * @param {boolean} data.fit   Show the whole map when no zoom is saved
 * @returns {{x: number, y: number, scale: number}|null}   Null leaves the view to Foundry
 */
export function getAdaptedView({ initial, captured, window: { width, height }, dimensions, fit }) {
    if (Number.isFinite(initial.scale)) {
        if (!(captured?.width > 0) || !(captured?.height > 0)) return null;
        return {
            x: initial.x ?? (dimensions.width / 2),
            y: initial.y ?? (dimensions.height / 2),
            scale: initial.scale * Math.min(width / captured.width, height / captured.height)
        };
    }
    if (!fit) return null;

    // A saved center is kept: zoom out until the edge of the map farthest from it is visible too
    const rect = dimensions.sceneRect;
    const x = initial.x ?? (rect.x + (rect.width / 2));
    const y = initial.y ?? (rect.y + (rect.height / 2));
    const reachX = Math.max(Math.abs(x - rect.x), Math.abs(rect.x + rect.width - x));
    const reachY = Math.max(Math.abs(y - rect.y), Math.abs(rect.y + rect.height - y));
    return { x, y, scale: Math.min(width / (2 * reachX), height / (2 * reachY)) };
}

/**
 * Canvas#initializeCanvasPosition: fill in the adapted view, unless the user was already on this scene.
 * @this {Canvas}
 */
function onInitializeCanvasPosition(wrapped, ...args) {
    const { scene, dimensions } = this;
    const position = scene?._viewPosition;
    const visited = !position || ["x", "y", "scale"].some(key => key in position);
    if (!visited && isFeatureActive("enableAdaptiveInitialView")) {
        const view = getAdaptedView({
            initial: scene.initial,
            captured: scene.getFlag(MODULE_ID, FLAG),
            window: { width: window.innerWidth, height: window.innerHeight },
            dimensions,
            fit: isFeatureActive("adaptiveInitialViewFit")
        });
        if (view) scene._viewPosition = { ...view, level: position.level };
    }
    return wrapped(...args);
}

/**
 * renderSceneConfig: "Capture Current View" also puts the window size into the form, so it is saved (or discarded)
 * together with the captured view.
 * @param {SceneConfig} app
 * @param {HTMLFormElement} element
 */
function onRenderSceneConfig(app, element) {
    const button = element.querySelector('button[data-action="capturePosition"]');
    if (!button || button.dataset.nftInitialView) return;
    button.dataset.nftInitialView = "true";
    button.addEventListener("click", () => {
        if (!canvas.ready) return;
        for (const [key, value] of [["width", window.innerWidth], ["height", window.innerHeight]]) {
            const name = `flags.${MODULE_ID}.${FLAG}.${key}`;
            let input = app.form.elements[name];
            if (!input) {
                input = document.createElement("input");
                input.type = "hidden";
                input.name = name;
                input.dataset.dtype = "Number";
                button.after(input);
            }
            input.value = String(value);
        }
    });
}

export function initAdaptiveInitialView() {
    patchMethod("foundry.canvas.Canvas.prototype.initializeCanvasPosition", onInitializeCanvasPosition, "WRAPPER");
    Hooks.on("renderSceneConfig", onRenderSceneConfig);
}
