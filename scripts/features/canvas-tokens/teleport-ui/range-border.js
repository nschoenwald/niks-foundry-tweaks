/**
 * Enhanced Teleport Targeting UI: our range border around the caster (BLFX and API sessions; Automated Animations
 * draws its own). Part of the feature in `../autoanimations-teleport-ui.js`.
 *
 * @introduced v14.24.0 (split out of autoanimations-teleport-ui.js)
 */

/**
 * Create the PIXI graphics of the range border, below the ghost preview.
 * @returns {PIXI.Graphics|null}
 */
export function createRangeGraphics() {
    const parent = canvas.controls ?? canvas.stage;
    if (!parent) return null;
    const graphics = new PIXI.Graphics();
    graphics.eventMode = "none";
    graphics.zIndex = 999;
    parent.addChild(graphics);
    return graphics;
}

/**
 * Draw the range border around the caster, cyan in range, red out of range. Redraws only when that changes.
 * The shape follows the grid type and diagonal rule (`BaseGrid#getCircle`: a square for 5/5/5 diagonals, an octagon
 * for 5/10/5, a hexagon on hex grids, a circle when gridless). It is pushed out by half the caster's size so it
 * wraps the outer edge of the furthest space the teleported token can cover.
 * @param {object} session  The active session (`rangeGraphics`, `range`, `sourceToken`, `borderInRange`)
 * @param {boolean} inRange
 */
export function drawRangeBorder(session, inRange) {
    const graphics = session?.rangeGraphics;
    if (!graphics || graphics.destroyed) return;
    if (session.range == null) {
        graphics.clear();
        return;
    }
    if (session.borderInRange === inRange) return;
    session.borderInRange = inRange;

    const { sourceToken, range } = session;
    const grid = canvas.grid;
    const center = sourceToken.center;
    const sizeInSpaces = Math.max(sourceToken.document?.width ?? 1, sourceToken.document?.height ?? 1);
    const padding = grid?.isGridless ? 0 : ((grid?.distance || 5) * sizeInSpaces / 2);

    const color = inRange ? 0x00ffee : 0xff3344;
    graphics.clear();
    graphics.lineStyle(3, color, inRange ? 0.75 : 0.85);
    graphics.beginFill(color, inRange ? 0.05 : 0.08);
    let points = null;
    try {
        points = grid?.getCircle?.(center, range + padding);
    } catch {
        points = null;
    }
    if (points?.length) {
        graphics.drawPolygon(points.flatMap(p => [p.x, p.y]));
    } else {
        const radius = ((range + padding) / (grid?.distance || 5)) * (grid?.size || 100);
        graphics.drawCircle(center.x, center.y, radius);
    }
    graphics.endFill();
}

/**
 * Remove the range border from the canvas.
 * @param {PIXI.Graphics|null} graphics
 */
export function destroyRangeGraphics(graphics) {
    if (!graphics || graphics.destroyed) return;
    try {
        graphics.parent?.removeChild(graphics);
        graphics.destroy();
    } catch (err) {
        console.warn(`Nik's Foundry Tweaks | Failed to remove teleport range border: ${err?.message || err}`);
    }
}
