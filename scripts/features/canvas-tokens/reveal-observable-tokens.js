/**
 * Feature: Reveal Observable Tokens
 * Description: Players always see the tokens of actors they have Observer (or Owner) permission for, even where their
 * vision doesn't reach. Tokens they wouldn't see otherwise get a hatched overlay.
 *
 * Based on Reveal Observable Tokens by dev7355608 (MIT license, https://github.com/dev7355608/reveal-observable-tokens).
 * Rewritten for this module:
 *   - Wraps `Token#isVisible` (libWrapper when present) instead of replacing `CONFIG.Token.objectClass` with a
 *     subclass in `setup`, so the setting applies without a reload and other modules' token classes are kept.
 *   - Core decides first; only a token core hides because of vision is revealed. The original ran its own test
 *     before core and then cleared the token's detection filter, so a token seen through another token's detection
 *     mode (tremorsense, see invisibility) lost that mode's outline.
 *   - The original token stays hidden while Token Config shows its preview (the original checked
 *     `_preview.previewType`, which doesn't exist, and showed the token twice).
 *   - Hidden tokens, filtered-out tokens and tokens culled on other levels stay hidden, as before.
 *
 * @introduced v14.28.0
 */
import { getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";
import { patchMethod } from "../../utils/patch-helper.js";

/** @type {PIXI.Filter|null} */
let _hatchFilter = null;

/**
 * Hatched overlay for revealed tokens, drawn by core through `Token#detectionFilter`.
 * Shader from Reveal Observable Tokens. Created on first use, after the canvas renderer exists.
 * @returns {PIXI.Filter}
 */
function getHatchFilter() {
    if (_hatchFilter) return _hatchFilter;
    const AbstractBaseFilter = foundry.canvas.rendering.filters.AbstractBaseFilter;

    class HatchFilter extends AbstractBaseFilter {
        /** @override */
        static _createVertexShader() {
            return `
                attribute vec2 aVertexPosition;

                uniform vec4 inputSize;
                uniform vec4 outputFrame;
                uniform mat3 projectionMatrix;
                uniform vec2 origin;
                uniform mediump float thickness;

                varying vec2 vTextureCoord;
                varying float vOffset;

                void main() {
                    vTextureCoord = (aVertexPosition * outputFrame.zw) * inputSize.zw;
                    vec2 position = aVertexPosition * max(outputFrame.zw, vec2(0.0)) + outputFrame.xy;
                    vec2 offset = position - origin;
                    vOffset = (offset.x + offset.y) / (1.414213562373095 * 2.0 * thickness);
                    gl_Position = vec4((projectionMatrix * vec3(position, 1.0)).xy, 0.0, 1.0);
                }
            `;
        }

        /** @override */
        static _createFragmentShader() {
            return `
                varying vec2 vTextureCoord;
                varying float vOffset;

                uniform sampler2D uSampler;
                uniform mediump float thickness;

                void main() {
                    float x = abs(vOffset - floor(vOffset + 0.5)) * 2.0;
                    float y0 = clamp((x + 0.5) * thickness + 0.5, 0.0, 1.0);
                    float y1 = clamp((x - 0.5) * thickness + 0.5, 0.0, 1.0);
                    float y = y0 - y1;
                    float alpha = texture2D(uSampler, vTextureCoord).a * 0.25;
                    gl_FragColor = vec4(y, y, y, 1.0) * alpha;
                }
            `;
        }

        /** @override */
        static defaultUniforms = {
            origin: { x: 0.0, y: 0.0 },
            thickness: 1.0
        };

        /** @override */
        apply(filterManager, input, output, clearMode, currentState) {
            const uniforms = this.uniforms;
            const worldTransform = currentState.target.worldTransform;
            uniforms.origin.x = worldTransform.tx;
            uniforms.origin.y = worldTransform.ty;
            uniforms.thickness = 4 * canvas.dimensions.uiScale * canvas.stage.scale.x;
            super.apply(filterManager, input, output, clearMode, currentState);
        }
    }

    _hatchFilter = HatchFilter.create();
    return _hatchFilter;
}

/**
 * @returns {boolean} Whether the feature is on (players only).
 */
function isActive() {
    if (game.user.isGM) return false;
    if (getUnavailableWith("reveal-observable-tokens")?.isActive()) return false;
    return Boolean(getSetting("enableRevealObservableTokens"));
}

/**
 * Whether core hid this token only because this user's vision doesn't reach it, and the user may observe its actor.
 * @param {Token} token
 * @returns {boolean}
 */
function canReveal(token) {
    if (token.isPreview || (token._preview?._previewType === "config") || token.isFilteredOut) return false;
    if (token.document.hidden || !canvas.visibility.tokenVision) return false;
    const level = (getSetting("revealObservableTokensLevel") === "OWNER") ? "OWNER" : "OBSERVER";
    if (!token.actor?.testUserPermission(game.user, level)) return false;
    return !token._testCulled();
}

/**
 * Redraw the visibility of every token, after a setting change.
 */
export function refreshRevealObservableTokens() {
    if (!canvas.ready) return;
    for (const token of canvas.tokens.placeables) token.renderFlags.set({ refreshVisibility: true });
}

/**
 * Wrap `Token#isVisible`. The setting is read on each call, so it applies without a reload.
 */
export function initRevealObservableTokens() {
    patchMethod(
        "foundry.canvas.placeables.Token.prototype.isVisible#get",
        function (wrapped) {
            const visible = wrapped();
            if (visible || !isActive() || !canReveal(this)) return visible;
            this.detectionFilter = getHatchFilter();
            return true;
        },
        "WRAPPER"
    );
}
