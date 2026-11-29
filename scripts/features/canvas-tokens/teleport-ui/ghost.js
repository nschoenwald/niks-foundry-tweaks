/**
 * Enhanced Teleport Targeting UI: the ghost token preview under the cursor and its footprint indicator.
 * Part of the feature in `../autoanimations-teleport-ui.js`.
 *
 * - Token art: a preview clone of the token drawn by Foundry (like its drag preview), so Dynamic Token Rings, subject
 *   scale, mirroring, rotation and fit look exactly like the token itself. If no clone can be made, a plain sprite of
 *   the token art is used instead.
 * - A BLFX custom image (e.g. Dimension Door's door) replaces the token art, without the ring.
 * - Footprint indicator: cyan frame when valid, red with a slash when out of range, orange with an X when blocked.
 *
 * @introduced v14.24.0 (split out of autoanimations-teleport-ui.js)
 */

/** Token children hidden on the ghost clone: only the token art (with its ring) is shown, not the token's HUD bits. */
const GHOST_HIDDEN_CHILDREN = ["border", "nameplate", "bars", "tooltip", "effects", "targetPips", "targetArrows",
    "levelIndicator", "turnMarker", "ruler"];

/** Opacity of the ghost token, as for Foundry's own drag preview. */
const GHOST_ALPHA = 0.8;

/** Tints of the ghost token art per destination state. */
const GHOST_TINTS = { valid: 0xffffff, outOfRange: 0xff7777, blocked: 0xff9955 };

/**
 * @typedef {object} Ghost
 * @property {PIXI.Container} container  In the controls layer: custom image or fallback sprite, and the indicator
 * @property {Token|null} clone          Foundry-drawn preview clone of the token
 * @property {PIXI.Sprite|null} sprite   Custom image or fallback token art
 * @property {PIXI.Graphics} indicator   Footprint frame
 */

/**
 * Create a preview clone of the token, drawn by Foundry itself like a token drag preview.
 * Our tint and opacity are applied after each render-flag pass, and the clone stays hidden until it is first positioned.
 * @param {Token} sourceToken
 * @returns {Token|null}
 */
function createGhostClone(sourceToken) {
    const previewContainer = canvas.tokens?.preview;
    if (!previewContainer || typeof sourceToken.clone !== "function") return null;
    const clone = sourceToken.clone();
    clone.eventMode = "none";
    clone.interactiveChildren = false;
    clone._nftGhost = { shown: false, tint: GHOST_TINTS.valid };

    const applyRenderFlags = clone._applyRenderFlags;
    clone._applyRenderFlags = function(flags) {
        applyRenderFlags.call(this, flags);
        applyGhostCloneState(this);
    };

    clone.visible = false;
    previewContainer.addChild(clone);
    clone.draw().then(() => {
        if (!clone.destroyed) applyGhostCloneState(clone);
    }).catch(err => {
        console.warn(`Nik's Foundry Tweaks | Teleport UI: could not draw the ghost token: ${err?.message || err}`);
    });
    return clone;
}

/**
 * Apply the ghost look on top of Foundry's rendering of the clone.
 * @param {Token} clone
 */
function applyGhostCloneState(clone) {
    const state = clone._nftGhost;
    if (!state || clone.destroyed) return;
    for (const key of GHOST_HIDDEN_CHILDREN) {
        if (clone[key]) clone[key].visible = false;
    }
    if (!state.shown) clone.visible = false;
    const mesh = clone.mesh;
    if (!mesh || mesh.destroyed) return;
    mesh.visible = state.shown && clone.visible;
    mesh.alpha = GHOST_ALPHA * (clone.document?.alpha ?? 1);
    if (state.tint === GHOST_TINTS.valid) mesh.tint = clone.document?.texture?.tint ?? 0xffffff;
    else mesh.tint = state.tint;
}

/**
 * Move the ghost clone to a destination (top-left corner) and/or change its tint.
 * @param {Token} clone
 * @param {object} changes
 * @param {{x: number, y: number}} [changes.topLeft]
 * @param {number} [changes.tint]
 */
function updateGhostClone(clone, { topLeft, tint }) {
    if (!clone || clone.destroyed || !clone._nftGhost) return;
    const state = clone._nftGhost;
    if (topLeft) {
        clone.document.updateSource({ x: topLeft.x, y: topLeft.y });
        if (!state.shown) {
            state.shown = true;
            clone.renderFlags.set({ refreshVisibility: true });
        }
        clone.renderFlags.set({ refreshPosition: true });
    }
    if (tint !== undefined) {
        state.tint = tint;
        clone.renderFlags.set({ refreshMesh: true });
    }
}

/**
 * A sprite of the custom image, or of the token art when no clone could be made.
 * @param {Token} sourceToken
 * @param {object} options
 * @param {string} [options.customImg]
 * @param {number} [options.customImgScale=1]
 * @param {number} w  Footprint width
 * @param {number} h  Footprint height
 * @returns {PIXI.Sprite|null}
 */
function createSprite(sourceToken, { customImg, customImgScale = 1 }, w, h) {
    const imgScale = customImg ? Math.max(0.1, Number(customImgScale) || 1) : 1;
    let texture = null;
    if (customImg) {
        try {
            texture = foundry.canvas?.getTexture?.(customImg) || PIXI.Texture.from(customImg);
        } catch {
            texture = null;
        }
    } else if (sourceToken.mesh?.texture?.valid && sourceToken.mesh.texture !== PIXI.Texture.EMPTY) {
        texture = sourceToken.mesh.texture;
    } else if (sourceToken.document?.texture?.src) {
        try {
            texture = foundry.canvas?.getTexture?.(sourceToken.document.texture.src)
                || PIXI.Texture.from(sourceToken.document.texture.src);
        } catch {
            texture = null;
        }
    }
    if (!texture) return null;

    const mirrorX = (!customImg && (sourceToken.document?.texture?.scaleX ?? 1) < 0) ? -1 : 1;
    const mirrorY = (!customImg && (sourceToken.document?.texture?.scaleY ?? 1) < 0) ? -1 : 1;
    const sprite = new PIXI.Sprite(texture);
    sprite.anchor.set(0.5, 0.5);
    sprite.position.set(w / 2, h / 2);

    // Never assign sprite.width while the texture has no size yet (Infinity/NaN scale)
    const applyDimensions = () => {
        if (sprite.destroyed) return false;
        const texW = texture.orig?.width || texture.width || 0;
        const texH = texture.orig?.height || texture.height || 0;
        if (!(texW > 0 && texH > 0)) return false;
        const fitScale = Math.min(w / texW, h / texH) * imgScale;
        const safeScale = (Number.isFinite(fitScale) && fitScale > 0) ? fitScale : 1;
        sprite.scale.set(safeScale * mirrorX, safeScale * mirrorY);
        sprite.visible = true;
        return true;
    };
    if (!applyDimensions()) {
        sprite.visible = false;
        texture.baseTexture?.once?.("loaded", applyDimensions);
        texture.once?.("update", applyDimensions);
    }
    sprite.alpha = customImg ? 1.0 : (sourceToken.document?.alpha ?? 1.0);
    if (!customImg && !sourceToken.document?.lockRotation && sourceToken.document?.rotation) {
        sprite.angle = sourceToken.document.rotation;
    }
    return sprite;
}

/**
 * Create the ghost preview and add it to the canvas.
 * @param {Token} sourceToken
 * @param {object} [options]
 * @param {string} [options.customImg]       Image shown instead of the token (BLFX)
 * @param {number} [options.customImgScale=1]
 * @returns {Ghost|null}
 */
export function createGhost(sourceToken, { customImg, customImgScale = 1 } = {}) {
    if (!sourceToken) return null;
    try {
        const container = new PIXI.Container();
        container.zIndex = 1000;
        container.eventMode = "none";
        container.visible = false;

        const w = sourceToken.w || canvas.grid?.size || 100;
        const h = sourceToken.h || canvas.grid?.size || 100;

        let clone = null;
        if (!customImg) {
            try {
                clone = createGhostClone(sourceToken);
            } catch (err) {
                console.warn(`Nik's Foundry Tweaks | Teleport UI: could not clone the token for the preview: ${err?.message || err}`);
                clone = null;
            }
        }

        const sprite = clone ? null : createSprite(sourceToken, { customImg, customImgScale }, w, h);
        if (sprite) container.addChild(sprite);

        const indicator = new PIXI.Graphics();
        container.addChild(indicator);

        (canvas.controls ?? canvas.stage)?.addChild(container);
        return { container, clone, sprite, indicator };
    } catch (err) {
        console.error(`Nik's Foundry Tweaks | Failed to create ghost token preview: ${err?.message || err}`);
        ui.notifications?.error(`Preview creation error: ${err.message}`);
        return null;
    }
}

/**
 * Move the ghost to a destination (top-left corner).
 * @param {Ghost} ghost
 * @param {{x: number, y: number}} topLeft
 */
export function moveGhost(ghost, topLeft) {
    if (!ghost?.container) return;
    ghost.container.visible = true;
    ghost.container.position.set(topLeft.x, topLeft.y);
    if (ghost.clone) updateGhostClone(ghost.clone, { topLeft });
}

/**
 * Draw the footprint indicator and tint the token art by destination state.
 * The clone's art renders in the primary canvas group, below the indicator in the controls layer, so the valid
 * state's fill is kept faint there to leave the token's colors (and its ring's) readable.
 * @param {Ghost} ghost
 * @param {object} state
 * @param {boolean} state.isValid
 * @param {boolean} state.inRange
 * @param {boolean} state.isBlocked
 * @param {Token} state.sourceToken
 */
export function updateGhostVisuals(ghost, { isValid, inRange, isBlocked, sourceToken }) {
    const { clone, sprite, indicator } = ghost ?? {};
    if (!indicator) return;

    indicator.clear();
    const w = sourceToken.w || canvas.grid?.size || 100;
    const h = sourceToken.h || canvas.grid?.size || 100;
    const tint = isValid ? GHOST_TINTS.valid : (!inRange ? GHOST_TINTS.outOfRange : GHOST_TINTS.blocked);
    if (sprite) sprite.tint = tint;
    if (clone) updateGhostClone(clone, { tint });

    if (isValid) {
        indicator.lineStyle(3, 0x00ffee, 0.9);
        indicator.beginFill(0x00c8bb, clone ? 0.06 : 0.18);
        indicator.drawRoundedRect(0, 0, w, h, 6);
        indicator.endFill();
    } else if (!inRange) {
        indicator.lineStyle(3, 0xff3344, 0.9);
        indicator.beginFill(0xcc1122, 0.25);
        indicator.drawRoundedRect(0, 0, w, h, 6);
        indicator.endFill();
        indicator.lineStyle(2.5, 0xff3344, 0.85);
        indicator.moveTo(w * 0.2, h * 0.2);
        indicator.lineTo(w * 0.8, h * 0.8);
    } else if (isBlocked) {
        indicator.lineStyle(3, 0xff6600, 0.9);
        indicator.beginFill(0xbb4400, 0.25);
        indicator.drawRoundedRect(0, 0, w, h, 6);
        indicator.endFill();
        indicator.lineStyle(2.5, 0xff6600, 0.85);
        indicator.moveTo(w * 0.25, h * 0.25);
        indicator.lineTo(w * 0.75, h * 0.75);
        indicator.moveTo(w * 0.75, h * 0.25);
        indicator.lineTo(w * 0.25, h * 0.75);
    }
}

/**
 * Remove the ghost from the canvas.
 * @param {Ghost} ghost
 */
export function destroyGhost(ghost) {
    // Destroying the clone also removes its mesh from the primary group and the source token's preview link
    if (ghost?.clone && !ghost.clone.destroyed) {
        try {
            ghost.clone.destroy({ children: true });
        } catch (err) {
            console.warn(`Nik's Foundry Tweaks | Failed to destroy ghost token clone: ${err?.message || err}`);
        }
    }
    if (ghost?.container) {
        try {
            ghost.container.parent?.removeChild(ghost.container);
            ghost.container.destroy({ children: true, texture: false, baseTexture: false });
        } catch (err) {
            console.warn(`Nik's Foundry Tweaks | Failed to destroy ghost token container: ${err?.message || err}`);
        }
    }
}
