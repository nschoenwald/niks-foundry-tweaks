/**
 * Feature: Token Picking (API)
 * Description: A canvas mode for add-ons that has the user click tokens one after another, e.g. one per ray or dart
 * of a spell. Shows the teleport UI's banner and range border, a target reticule on the hovered token with the
 * distance, one pip per pick, and handles Enter, Backspace, right-click and ESC. No setting: the add-on feature that starts it has its own.
 *
 * @introduced v14.33.0
 * @updated v14.33.1 (the hovered token gets a target reticule instead of a rounded frame)
 *
 * API (`api.tokenPicking`, API_VERSION 9):
 *   `const picker = api.tokenPicking.start(options)` → a handle, or null when it couldn't start (no canvas).
 *   Options:
 *     - `sourceToken` {Token|null}: origin of the range border and the distance readout.
 *     - `title` {string}: banner title (e.g. the spell name). `img` {string}: image in the banner's icon.
 *     - `hint` {string}: banner subtitle (default "Click a token").
 *     - `count` {number}: picks wanted (default 1). `noun` {{one, other}}: word on the counter ("Ray 2 of 3").
 *     - `range` {number|null}: maximum distance in scene units; null for no limit.
 *     - `distinct` {boolean}: a token can be picked once.
 *     - `mode` {"fire"|"collect"}:
 *         "fire": each click is handled at once by `onPick` (awaited; the mode pauses meanwhile). ESC / Enter stop
 *         early with the picks made so far.
 *         "collect": clicks are gathered (badge "×2" on the token); right-click on a token or Backspace takes one
 *         back; the last pick or Enter finishes, ESC cancels (no picks).
 *     - `measure(sourceToken, token)` → distance in scene units (default: center to center along the grid).
 *     - `canPick(token)` → true, or a reason (string) shown on the banner when the token is refused.
 *     - `onPick(token, { index, event, picker })` ("fire"): return false when the pick shouldn't count (e.g. the
 *       roll dialog was closed).
 *   Handle: `finished` (Promise of `{ status: "complete"|"stopped"|"cancelled", picks: Token[] }`, picks in click
 *   order, a token once per pick), `markPip(index, "hit"|"miss"|"done")`, `setStatus(text|null)`, `end(status)`.
 *
 * One session at a time; starting another ends the running one as cancelled. A scene change, or the deletion of the
 * source token, cancels it. While it runs, left and right clicks on tokens only pick (no selecting, no Token HUD,
 * no sheet); clicks on empty canvas, panning and zooming work as usual.
 */
import { debug } from "../../context.js";
import { attachHudPositioning } from "../../utils/hud-position-helper.js";
import { createRangeGraphics, destroyRangeGraphics, drawRangeBorder } from "./teleport-ui/range-border.js";

/** The running session, or null. */
let active = null;

/**
 * Register the hooks that end a session. Called once in `setup`.
 */
export function initTokenPicking() {
    Hooks.on("canvasTearDown", () => active && endSession(active, "cancelled"));
    Hooks.on("deleteToken", tokenDoc => {
        if (active?.sourceToken?.id === tokenDoc.id) endSession(active, "cancelled");
    });
}

/**
 * Start picking tokens (public API: `api.tokenPicking.start`).
 * @param {object} options  See the file header.
 * @returns {object|null} The handle, or null when no canvas is ready.
 */
export function startTokenPicking(options = {}) {
    if (!canvas?.ready || !canvas.app?.stage) return null;
    if (active) endSession(active, "cancelled");

    const count = Math.max(1, Math.floor(Number(options.count) || 1));
    let resolveFinished;
    const session = {
        sourceToken: options.sourceToken ?? null,
        title: options.title ?? "",
        img: options.img ?? null,
        hint: options.hint ?? game.i18n.localize("NFT.TokenPicking.Hint"),
        noun: options.noun ?? null,
        count,
        range: Number.isFinite(options.range) ? options.range : null,
        distinct: !!options.distinct,
        mode: options.mode === "collect" ? "collect" : "fire",
        measure: typeof options.measure === "function" ? options.measure : defaultMeasure,
        canPick: typeof options.canPick === "function" ? options.canPick : null,
        onPick: typeof options.onPick === "function" ? options.onPick : null,
        picks: [],
        pipStates: [],
        busy: false,
        ended: false,
        hovered: null,
        borderInRange: undefined,
        finished: new Promise(resolve => { resolveFinished = resolve; })
    };
    session.resolve = resolveFinished;

    const handle = {
        finished: session.finished,
        markPip: (index, state) => markPip(session, index, state),
        setStatus: text => setStatus(session, text),
        end: (status = "stopped") => endSession(session, status)
    };
    session.handle = handle;

    try {
        active = session;
        session.hud = createHud(session);
        document.body.appendChild(session.hud);
        session.detachPositioning = attachHudPositioning(session.hud);
        session.rangeGraphics = session.sourceToken && (session.range != null) ? createRangeGraphics() : null;
        session.overlay = new PIXI.Container();
        session.overlay.eventMode = "none";
        session.overlay.zIndex = 1000;
        (canvas.controls ?? canvas.stage).addChild(session.overlay);
        session.ring = session.overlay.addChild(new PIXI.Graphics());
        session.badges = session.overlay.addChild(new PIXI.Container());

        session.onPointerMove = () => scheduleHover(session);
        session.onPointerDown = event => onPointerDown(session, event);
        session.onKeyDown = event => onKeyDown(session, event);
        window.addEventListener("pointermove", session.onPointerMove, { passive: true });
        canvas.app.stage.addEventListener("pointerdown", session.onPointerDown, { capture: true });
        window.addEventListener("keydown", session.onKeyDown, true);

        const view = canvas.app.canvas ?? canvas.app.view;
        if (view) view.style.cursor = "crosshair";
        document.body.classList.add("nft-token-picking");

        drawRangeBorder(session, true);
        refreshHud(session);
        updateHover(session);
        debug(`Token Picking: started "${session.title}" (${session.mode}, ${count}).`);
        return handle;
    } catch (err) {
        console.error(`Nik's Foundry Tweaks | Token Picking failed to start: ${err?.message || err}`);
        endSession(session, "cancelled");
        return null;
    }
}

/* -------------------------------------------- */
/*  Measuring and picking                       */
/* -------------------------------------------- */

/**
 * Center to center along the grid (the add-on usually passes its own rules).
 * @param {Token} source
 * @param {Token} token
 * @returns {number}
 */
function defaultMeasure(source, token) {
    try {
        return canvas.grid.measurePath([source.center, token.center]).distance;
    } catch {
        return Infinity;
    }
}

/**
 * The topmost visible token under the cursor.
 * @returns {Token|null}
 */
function tokenAtCursor() {
    const point = canvas.mousePosition;
    if (!point) return null;
    let best = null;
    for (const token of canvas.tokens?.placeables ?? []) {
        if (!token.visible || !token.actor || !token.bounds?.contains(point.x, point.y)) continue;
        if (!best || (token.zIndex ?? 0) >= (best.zIndex ?? 0)) best = token;
    }
    return best;
}

/**
 * Whether a token can be picked now.
 * @param {object} session
 * @param {Token} token
 * @returns {{ ok: boolean, distance: number|null, inRange: boolean, reason: string|null }}
 */
function evaluate(session, token) {
    let distance = null;
    if (session.sourceToken) {
        const measured = session.measure(session.sourceToken, token);
        distance = Number.isFinite(measured) ? Math.round(measured * 10) / 10 : null;
    }
    const inRange = (session.range == null) || ((distance != null) && (distance <= session.range));
    let reason = null;
    if (!inRange) reason = game.i18n.localize("NFT.TokenPicking.OutOfRange");
    else if (session.distinct && session.picks.includes(token)) reason = game.i18n.localize("NFT.TokenPicking.AlreadyPicked");
    else if (session.canPick) {
        let result = true;
        try {
            result = session.canPick(token);
        } catch (err) {
            console.warn(`Nik's Foundry Tweaks | Token Picking: canPick failed: ${err?.message || err}`);
        }
        if (result !== true) reason = (typeof result === "string") ? result : game.i18n.localize("NFT.TokenPicking.NotAllowed");
    }
    return { ok: !reason, distance, inRange, reason };
}

/**
 * Left click on a token picks it, right click on a token takes a collected pick back. Clicks on tokens never reach
 * Foundry (capture phase), clicks on empty canvas do.
 * @param {object} session
 * @param {PIXI.FederatedPointerEvent} event
 */
function onPointerDown(session, event) {
    if (session.ended) return;
    const token = tokenAtCursor();
    if (!token) return;
    const button = event.button ?? event.data?.button;
    if ((button !== 0) && (button !== 2)) return;
    event.stopPropagation();
    if (session.busy) return;

    if (button === 2) {
        if (session.mode === "collect") unpick(session, token);
        return;
    }
    const { ok, reason } = evaluate(session, token);
    if (!ok) {
        flashStatus(session, reason);
        return;
    }
    if (session.mode === "collect") collect(session, token);
    else fire(session, token, event);
}

/**
 * Collect mode: add a pick; the last one finishes.
 * @param {object} session
 * @param {Token} token
 */
function collect(session, token) {
    session.picks.push(token);
    refreshBadges(session);
    refreshHud(session);
    updateHover(session, true);
    if (session.picks.length >= session.count) endSession(session, "complete");
}

/**
 * Collect mode: take one pick of a token back (or the last pick when no token is given).
 * @param {object} session
 * @param {Token} [token]
 */
function unpick(session, token) {
    const index = token ? session.picks.lastIndexOf(token) : session.picks.length - 1;
    if (index < 0) return;
    session.picks.splice(index, 1);
    refreshBadges(session);
    refreshHud(session);
    updateHover(session, true);
}

/**
 * Fire mode: hand the pick to the add-on and wait for it.
 * @param {object} session
 * @param {Token} token
 * @param {PIXI.FederatedPointerEvent} event
 */
async function fire(session, token, event) {
    const index = session.picks.length;
    session.busy = true;
    session.hud.classList.add("nft-picking-busy");
    setStatus(session, game.i18n.localize("NFT.TokenPicking.Busy"));
    let counted = true;
    try {
        // The DOM event carries the modifier keys (Shift / Alt / Ctrl) roll dialogs look at
        const result = await session.onPick?.(token, { index, event: event.nativeEvent ?? event, picker: session.handle });
        counted = result !== false;
    } catch (err) {
        console.error(`Nik's Foundry Tweaks | Token Picking: onPick failed: ${err?.message || err}`);
        counted = false;
    }
    if (session.ended) return;
    session.busy = false;
    session.hud.classList.remove("nft-picking-busy");
    setStatus(session, null);
    if (counted) {
        session.picks.push(token);
        if (!session.pipStates[index]) session.pipStates[index] = "done";
    }
    refreshHud(session);
    updateHover(session, true);
    if (session.picks.length >= session.count) endSession(session, "complete");
}

/**
 * ESC: cancel (collect) or stop (fire). Enter: finish with the picks so far. Backspace: take the last pick back.
 * Ignored while typing in a field or while a pick is being handled.
 * @param {object} session
 * @param {KeyboardEvent} event
 */
function onKeyDown(session, event) {
    if (session.ended) return;
    const target = event.target;
    if (target?.closest?.("input, textarea, select, [contenteditable]")) return;
    const key = event.key;
    if (!["Escape", "Enter", "Backspace"].includes(key)) return;
    if (session.busy) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (key === "Escape") endSession(session, session.mode === "collect" ? "cancelled" : "stopped");
    else if (key === "Enter") {
        if (session.mode === "collect" && !session.picks.length) return;
        endSession(session, session.mode === "collect" ? "complete" : "stopped");
    } else if (session.mode === "collect") unpick(session);
}

/* -------------------------------------------- */
/*  Hover ring and badges                       */
/* -------------------------------------------- */

/**
 * One hover update per frame.
 * @param {object} session
 */
function scheduleHover(session) {
    if (session.ended || session.hoverFrame) return;
    session.hoverFrame = requestAnimationFrame(() => {
        session.hoverFrame = null;
        if (!session.ended) updateHover(session);
    });
}

/**
 * Target reticule around the hovered token (cyan when it can be picked, red when not), the distance on the banner, the range
 * border's color.
 * @param {object} session
 * @param {boolean} [force]  Redraw even when the hovered token didn't change.
 */
function updateHover(session, force = false) {
    const token = tokenAtCursor();
    if ((token === session.hovered) && !force) return;
    session.hovered = token;
    const ring = session.ring;
    ring.clear();
    if (!token) {
        setDistance(session, null);
        drawRangeBorder(session, true);
        return;
    }
    const state = evaluate(session, token);
    drawReticule(ring, token, state.ok ? 0x00ffee : 0xff3344);
    setDistance(session, token, state);
    drawRangeBorder(session, state.inRange);
}

/**
 * A target reticule around a token, like Foundry's own (`Token#_drawTargetArrows`): four corner arrows, larger and
 * set slightly outside the token. Drawn on the overlay, not as a real target, so nobody else sees it.
 * @param {PIXI.Graphics} graphics
 * @param {Token} token
 * @param {number} color
 */
function drawReticule(graphics, token, color) {
    const { x, y, width: w, height: h } = token.bounds;
    const uiScale = canvas.dimensions?.uiScale ?? 1;
    // Side length: Foundry's (scaled up a little), and at least a quarter of the token, so it shows when zoomed out
    const l = Math.max((CONFIG.Canvas.targeting?.size ?? 0.15) * 125 * uiScale, Math.min(w, h) * 0.25);
    const m = l * 0.25;    // offset outside the token
    graphics.lineStyle({ color: 0x000000, alpha: 0.9, width: 2 * uiScale, cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.BEVEL });
    graphics.beginFill(color, 1)
        .drawPolygon([x - m, y - m, x - m - l, y - m, x - m, y - m - l])                         // top left
        .drawPolygon([x + w + m, y - m, x + w + m + l, y - m, x + w + m, y - m - l])             // top right
        .drawPolygon([x - m, y + h + m, x - m - l, y + h + m, x - m, y + h + m + l])             // bottom left
        .drawPolygon([x + w + m, y + h + m, x + w + m + l, y + h + m, x + w + m, y + h + m + l]) // bottom right
        .endFill();
}

/**
 * Collect mode: a "×n" badge on every picked token.
 * @param {object} session
 */
function refreshBadges(session) {
    const container = session.badges;
    for (const child of container.removeChildren()) child.destroy({ children: true });
    const counts = new Map();
    for (const token of session.picks) counts.set(token, (counts.get(token) ?? 0) + 1);
    const PreciseText = foundry.canvas.containers.PreciseText;
    for (const [token, n] of counts) {
        if (token.destroyed) continue;
        const size = Math.max(22, Math.round((canvas.grid?.size ?? 100) * 0.32));
        const badge = new PIXI.Container();
        const bg = badge.addChild(new PIXI.Graphics());
        bg.lineStyle(2, 0xffffff, 0.9).beginFill(0x00a896, 0.95).drawCircle(0, 0, size / 2).endFill();
        const style = PreciseText.getTextStyle({ fontSize: Math.round(size * 0.5), fill: 0xffffff, fontWeight: "bold" });
        const text = badge.addChild(new PreciseText(`×${n}`, style));
        text.anchor.set(0.5);
        badge.position.set(token.bounds.right - (size * 0.15), token.bounds.top + (size * 0.15));
        container.addChild(badge);
    }
}

/* -------------------------------------------- */
/*  Banner                                      */
/* -------------------------------------------- */

/**
 * Create the banner (the teleport banner's look, with a counter, pips and the key hints).
 * @param {object} session
 * @returns {HTMLElement}
 */
function createHud(session) {
    const escape = foundry.utils.escapeHTML;
    const hud = document.createElement("div");
    hud.id = "nft-token-picking-hud";
    hud.className = "nft-teleport-hud nft-token-picking-hud";
    const icon = session.img
        ? `<img src="${escape(session.img)}" alt="">`
        : `<i class="fa-solid fa-crosshairs"></i>`;
    const keys = (session.mode === "collect")
        ? `<kbd class="nft-teleport-kbd">${escape(game.i18n.localize("NFT.TokenPicking.KeyEnter"))}</kbd>
           <kbd class="nft-teleport-kbd">${escape(game.i18n.localize("NFT.TokenPicking.KeyUndo"))}</kbd>`
        : `<kbd class="nft-teleport-kbd">${escape(game.i18n.localize("NFT.TokenPicking.KeyEnter"))}</kbd>`;
    const button = game.i18n.localize(session.mode === "collect" ? "NFT.TokenPicking.Cancel" : "NFT.TokenPicking.Stop");
    hud.innerHTML = `
        <div class="nft-teleport-hud-content">
            <div class="nft-teleport-badge-icon nft-picking-icon" aria-hidden="true">${icon}</div>
            <div class="nft-teleport-info">
                <span class="nft-teleport-title">${escape(session.title)}</span>
                <span class="nft-teleport-subtitle nft-picking-hint">${escape(session.hint)}</span>
            </div>
            <div class="nft-teleport-divider" aria-hidden="true"></div>
            <div class="nft-picking-progress">
                <span class="nft-picking-counter"></span>
                <span class="nft-picking-pips"></span>
            </div>
            <div class="nft-teleport-divider" aria-hidden="true"></div>
            <div class="nft-teleport-status-badge in-range nft-picking-distance">
                <i class="fa-solid fa-location-dot"></i><span></span>
            </div>
            <div class="nft-teleport-divider" aria-hidden="true"></div>
            <div class="nft-teleport-actions">
                ${keys}
                <kbd class="nft-teleport-kbd">ESC</kbd>
                <button type="button" class="nft-teleport-cancel-btn">
                    <i class="fa-solid fa-xmark"></i><span>${escape(button)}</span>
                </button>
            </div>
        </div>
    `;
    hud.addEventListener("pointerdown", event => event.stopPropagation());
    hud.querySelector(".nft-teleport-cancel-btn")?.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        if (!session.busy) endSession(session, session.mode === "collect" ? "cancelled" : "stopped");
    });
    return hud;
}

/**
 * The scene's unit.
 * @returns {string}
 */
function sceneUnit() {
    return canvas.scene?.grid?.units || "ft";
}

/**
 * Counter ("Ray 2 of 3") and pips.
 * @param {object} session
 */
function refreshHud(session) {
    const hud = session.hud;
    if (!hud) return;
    const done = session.picks.length;
    const current = Math.min(done + (session.mode === "fire" ? 1 : 0), session.count);
    const noun = session.noun ? (session.count === 1 ? session.noun.one : session.noun.other) : null;
    const counter = (session.mode === "collect")
        ? game.i18n.format("NFT.TokenPicking.Collected", { done, count: session.count, noun: noun ?? "" })
        : game.i18n.format("NFT.TokenPicking.Counter", {
            noun: session.noun?.one ?? game.i18n.localize("NFT.TokenPicking.Pick"), index: current, count: session.count
        });
    hud.querySelector(".nft-picking-counter").textContent = counter.trim();
    const pips = hud.querySelector(".nft-picking-pips");
    pips.replaceChildren(...Array.from({ length: session.count }, (_, i) => {
        const pip = document.createElement("span");
        pip.className = "nft-picking-pip";
        const state = session.pipStates[i] ?? ((i < done) ? "done" : null);
        if (state) pip.classList.add(state);
        if ((session.mode === "fire") && (i === done) && !session.ended) pip.classList.add("current");
        return pip;
    }));
}

/**
 * Mark a pip (fire mode: the add-on reports a hit or a miss).
 * @param {object} session
 * @param {number} index
 * @param {"hit"|"miss"|"done"} state
 */
function markPip(session, index, state) {
    if (!Number.isInteger(index) || (index < 0) || (index >= session.count)) return;
    session.pipStates[index] = state;
    refreshHud(session);
}

/**
 * Replace the subtitle with a status text (null restores the hint).
 * @param {object} session
 * @param {string|null} text
 */
function setStatus(session, text) {
    const element = session.hud?.querySelector(".nft-picking-hint");
    if (element) element.textContent = text ?? session.hint;
}

/**
 * Show a refusal for a moment.
 * @param {object} session
 * @param {string} text
 */
function flashStatus(session, text) {
    setStatus(session, text);
    session.hud?.classList.add("nft-picking-refused");
    clearTimeout(session.flashTimer);
    session.flashTimer = setTimeout(() => {
        session.hud?.classList.remove("nft-picking-refused");
        if (!session.busy && !session.ended) setStatus(session, null);
    }, 1600);
}

/**
 * The distance badge: "Goblin · 45 / 120 ft", red when the token can't be picked.
 * @param {object} session
 * @param {Token|null} token
 * @param {object} [state]
 */
function setDistance(session, token, state) {
    const badge = session.hud?.querySelector(".nft-picking-distance");
    if (!badge) return;
    badge.hidden = !token;
    if (!token) return;
    const unit = sceneUnit();
    let text = token.name;
    if (state.distance != null) {
        text += ` · ${(session.range == null) ? `${state.distance} ${unit}` : `${state.distance} / ${session.range} ${unit}`}`;
    }
    badge.classList.toggle("in-range", state.ok);
    badge.classList.toggle("out-of-range", !state.ok);
    badge.querySelector("i").className = state.ok ? "fa-solid fa-location-dot" : "fa-solid fa-triangle-exclamation";
    badge.querySelector("span").textContent = text;
}

/* -------------------------------------------- */
/*  Ending                                      */
/* -------------------------------------------- */

/**
 * End a session: remove the banner, overlay and listeners, and resolve `finished`.
 * @param {object} session
 * @param {"complete"|"stopped"|"cancelled"} status
 */
function endSession(session, status) {
    if (!session || session.ended) return;
    session.ended = true;
    if (active === session) active = null;
    if (session.hoverFrame) cancelAnimationFrame(session.hoverFrame);
    clearTimeout(session.flashTimer);

    window.removeEventListener("pointermove", session.onPointerMove);
    window.removeEventListener("keydown", session.onKeyDown, true);
    try {
        canvas.app?.stage?.removeEventListener("pointerdown", session.onPointerDown, { capture: true });
    } catch { /* stage gone */ }
    const view = canvas.app?.canvas ?? canvas.app?.view;
    if (view) view.style.cursor = "";
    document.body.classList.remove("nft-token-picking");

    session.detachPositioning?.();
    if (session.hud?.parentNode) {
        session.hud.classList.add("nft-teleport-fade-out");
        const hud = session.hud;
        setTimeout(() => hud.remove(), 220);
    }
    destroyRangeGraphics(session.rangeGraphics);
    try {
        if (session.overlay && !session.overlay.destroyed) {
            session.overlay.parent?.removeChild(session.overlay);
            session.overlay.destroy({ children: true });
        }
    } catch { /* canvas gone */ }

    const picks = (status === "cancelled" && session.mode === "collect") ? [] : session.picks.filter(t => !t.destroyed);
    debug(`Token Picking: "${session.title}" ended (${status}, ${picks.length} picks).`);
    session.resolve({ status, picks });
}
