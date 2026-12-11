/**
 * Feature: Token Picking (API)
 * Description: A canvas mode for add-ons that has the user click tokens one after another, e.g. one per ray or dart
 * of a spell. Shows the teleport UI's banner and range border, a label at the cursor, a targeting arrow from the source,
 * target arrows on the hovered token and faint ones on the likely targets, one pip per pick, and handles Enter,
 * Backspace, right-click and ESC. No setting: the add-on feature that starts it has its own.
 *
 * @introduced v14.33.0
 * @updated v14.33.1 (the hovered token gets a target reticule instead of a rounded frame)
 * @updated v14.34.0 (cursor label, aiming line, likely targets marked, sheet minimized, pan to the source, start cue)
 * @updated v14.34.1 (the aiming line is a curved targeting arrow; hidden while a pick is being handled)
 * @updated v14.35.0 (animated target arrows; `initialPicks`)
 * @updated v14.36.0 (`onSkip` / `skipLabel`: a button and Backspace that use the current pick without a token)
 * @updated v14.40.1 (collect mode: a picked token that is deleted gives its picks back)
 *
 * API (`api.tokenPicking`, API_VERSION 9; the options marked 10 need API_VERSION 10):
 *   `const picker = api.tokenPicking.start(options)` → a handle, or null when it couldn't start (no canvas).
 *   Options:
 *     - `sourceToken` {Token|null}: origin of the range border, the aiming line and the distance readout. The canvas
 *       pans to it when it is off-screen.
 *     - `title` {string}: banner title (e.g. the spell name). `img` {string}: image in the banner's icon.
 *     - `hint` {string}: banner subtitle (default "Click a token").
 *     - `cursorHint` {string} (10): the cursor label's second line while no token is hovered (default "Click a token").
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
 *     - `prefer(token)` (10) → true for a likely target (marked with faint arrows from the start), or false / a note
 *       (string, e.g. "Ally") for a token that can still be picked but isn't one: amber arrows, the note at the cursor.
 *       Default: every pickable token is a likely target.
 *     - `minimize` {Application[]|false} (10): windows to minimize while picking (restored afterwards). Default: the
 *       source token's actor sheet. Windows that aren't open are skipped.
 *     - `cue` {boolean} (10): a short sound and a pulse of the banner and range border at the start (default true).
 *     - `onSkip(index, { event, picker })` (12, "fire"): offers a banner button (and Backspace) that uses the current
 *       pick without a token, e.g. to roll without a target. Awaited like `onPick` (mode paused); return false when it
 *       shouldn't count. Its pip is "skipped" unless the add-on marked it (`markPip`). Without it there is no button.
 *     - `skipLabel` {string} (12): the button's text (default "Skip"); `skipIcon` {string}: Font Awesome class
 *       (default "fa-forward").
 *     - `initialPicks` {Token[]} (11): tokens picked right after the start, as if clicked in order (e.g. the token the
 *       user had targeted before). "fire" hands each to `onPick` (with no event); tokens that can't be picked are
 *       skipped with their reason on the banner.
 *     - `onPick(token, { index, event, picker })` ("fire"): return false when the pick shouldn't count (e.g. the
 *       roll dialog was closed).
 *   Handle: `finished` (Promise of `{ status: "complete"|"stopped"|"cancelled", picks: Token[], skipped: number }`,
 *   picks in click order, a token once per pick), `markPip(index, "hit"|"miss"|"done")`, `setStatus(text|null)`, `end(status)`.
 *
 * One session at a time; starting another ends the running one as cancelled. A scene change, or the deletion of the
 * source token, cancels it. While it runs, left and right clicks on tokens only pick (no selecting, no Token HUD,
 * no sheet); clicks on empty canvas, panning and zooming work as usual.
 */
import { debug } from "../../context.js";

const COLOR_OK = 0x00ffee;
const COLOR_NOTE = 0xffb020;
const COLOR_REFUSED = 0xff3344;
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
        if (!active) return;
        if (active.sourceToken?.id === tokenDoc.id) endSession(active, "cancelled");
        else if (active.mode === "collect") dropDeletedPicks(active, tokenDoc);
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
        prefer: typeof options.prefer === "function" ? options.prefer : null,
        cursorHint: options.cursorHint ?? game.i18n.localize("NFT.TokenPicking.Hint"),
        minimizeApps: (options.minimize === false) ? [] : (Array.isArray(options.minimize) ? options.minimize : null),
        cue: options.cue !== false,
        initialPicks: Array.isArray(options.initialPicks) ? options.initialPicks.filter(Boolean) : [],
        // Target arrows move unless the user's system asks for reduced motion
        animate: !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
        hoverSince: 0,
        minimized: [],
        onPick: typeof options.onPick === "function" ? options.onPick : null,
        onSkip: ((options.mode !== "collect") && (typeof options.onSkip === "function")) ? options.onSkip : null,
        skipLabel: options.skipLabel ?? game.i18n.localize("NFT.TokenPicking.Skip"),
        skipIcon: options.skipIcon ?? "fa-forward",
        skipped: 0,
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
        session.aim = session.overlay.addChild(new PIXI.Graphics());
        session.candidates = session.overlay.addChild(new PIXI.Graphics());
        session.ring = session.overlay.addChild(new PIXI.Graphics());
        session.badges = session.overlay.addChild(new PIXI.Container());
        session.label = createCursorLabel();
        document.body.appendChild(session.label);

        session.onPointerMove = event => {
            session.pointer = event;
            scheduleHover(session);
        };
        // Tokens moving, appearing or disappearing change the likely targets (redrawn once per frame at most)
        session.tokenHooks = ["refreshToken", "createToken", "deleteToken"].map(name => [
            name, Hooks.on(name, () => scheduleCandidates(session))
        ]);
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
        refreshCandidates(session);
        updateHover(session);
        minimizeWindows(session);
        panToSource(session);
        if (session.cue) playCue(session);
        if (session.animate) {
            session.onTick = () => animateIndicators(session);
            canvas.app.ticker.add(session.onTick);
        }
        // After the handle is returned, so the add-on can use it in `onPick`
        if (session.initialPicks.length) setTimeout(() => applyInitialPicks(session), 0);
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
    refreshCandidates(session);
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
    refreshCandidates(session);
    updateHover(session, true);
}

/**
 * Collect mode: a picked token was deleted. Its picks are given back, so they can go to another token instead of
 * vanishing when the session ends.
 * @param {object} session
 * @param {TokenDocument} tokenDoc
 */
function dropDeletedPicks(session, tokenDoc) {
    const kept = session.picks.filter(t => (t.document?.id !== tokenDoc.id) && !t.destroyed);
    if (kept.length === session.picks.length) return;
    session.picks.splice(0, session.picks.length, ...kept);
    refreshBadges(session);
    refreshHud(session);
    refreshCandidates(session);
    updateHover(session, true);
}

/**
 * Fire mode: hand the pick to the add-on and wait for it.
 * @param {object} session
 * @param {Token} token
 * @param {PIXI.FederatedPointerEvent} event
 */
async function fire(session, token, event = null) {
    const index = resolvedCount(session);
    session.busy = true;
    session.hud.classList.add("nft-picking-busy");
    setStatus(session, game.i18n.localize("NFT.TokenPicking.Busy"));
    updateHover(session, true);
    let counted = true;
    try {
        // The DOM event carries the modifier keys (Shift / Alt / Ctrl) roll dialogs look at
        const result = await session.onPick?.(token, { index, event: event?.nativeEvent ?? event ?? undefined, picker: session.handle });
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
    refreshCandidates(session);
    updateHover(session, true);
    if (resolvedCount(session) >= session.count) endSession(session, "complete");
}

/**
 * Picks made plus picks skipped: the index of the next pick.
 * @param {object} session
 * @returns {number}
 */
function resolvedCount(session) {
    return session.picks.length + session.skipped;
}

/**
 * Fire mode with `onSkip`: use the current pick without a token (the add-on may roll, like `onPick`).
 * @param {object} session
 * @param {Event} [event]  The button click (modifier keys for roll dialogs); none for Backspace.
 * @returns {Promise<void>}
 */
async function skip(session, event) {
    if (!session.onSkip || session.busy || session.ended) return;
    const index = resolvedCount(session);
    if (index >= session.count) return;
    session.busy = true;
    session.hud.classList.add("nft-picking-busy");
    setStatus(session, game.i18n.localize("NFT.TokenPicking.Busy"));
    updateHover(session, true);
    let counted = true;
    try {
        counted = (await session.onSkip(index, { event: event ?? undefined, picker: session.handle })) !== false;
    } catch (err) {
        console.error(`Nik's Foundry Tweaks | Token Picking: onSkip failed: ${err?.message || err}`);
        counted = false;
    }
    if (session.ended) return;
    session.busy = false;
    session.hud.classList.remove("nft-picking-busy");
    setStatus(session, null);
    if (counted) {
        session.skipped++;
        if (!session.pipStates[index]) session.pipStates[index] = "skipped";
    }
    refreshHud(session);
    updateHover(session, true);
    if (resolvedCount(session) >= session.count) endSession(session, "complete");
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
    if ((key === "Backspace") && (session.mode === "fire") && !session.onSkip) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (key === "Escape") endSession(session, session.mode === "collect" ? "cancelled" : "stopped");
    else if (key === "Enter") {
        if (session.mode === "collect" && !session.picks.length) return;
        endSession(session, session.mode === "collect" ? "complete" : "stopped");
    } else if (session.mode === "collect") unpick(session);
    else skip(session);
}

/* -------------------------------------------- */
/*  Hover, cursor label, aiming line            */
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
 * How a token looks under the cursor: picked or refused, a likely target or not (with the add-on's note).
 * @param {object} session
 * @param {Token} token
 * @returns {{ ok: boolean, distance: number|null, inRange: boolean, reason: string|null, preferred: boolean,
 *   note: string|null, color: number }}
 */
function describe(session, token) {
    const state = evaluate(session, token);
    const { preferred, note } = state.ok ? preference(session, token) : { preferred: false, note: null };
    const color = !state.ok ? COLOR_REFUSED : (preferred ? COLOR_OK : COLOR_NOTE);
    return { ...state, preferred, note, color };
}

/**
 * The add-on's `prefer(token)`: true → likely target; false or a note → pickable, but not one.
 * @param {object} session
 * @param {Token} token
 * @returns {{ preferred: boolean, note: string|null }}
 */
function preference(session, token) {
    if (!session.prefer) return { preferred: true, note: null };
    let result = true;
    try {
        result = session.prefer(token);
    } catch (err) {
        console.warn(`Nik's Foundry Tweaks | Token Picking: prefer failed: ${err?.message || err}`);
    }
    if (result === true) return { preferred: true, note: null };
    return { preferred: false, note: (typeof result === "string") && result ? result : null };
}

/**
 * The hovered token's arrows (cyan: likely target, amber: pickable but not one, red: refused), the aiming line, the
 * cursor label and the range border's color. The arrows and range border are redrawn only when the hovered token
 * changes (or `force`); the line and label follow the cursor every frame.
 * @param {object} session
 * @param {boolean} [force]  Redraw even when the hovered token didn't change.
 */
function updateHover(session, force = false) {
    const view = canvas.app?.canvas ?? canvas.app?.view;
    session.pointerOnCanvas = !!session.pointer && (session.pointer.target === view);
    const token = session.pointerOnCanvas ? tokenAtCursor() : null;
    if ((token !== session.hovered) || force) {
        if (token !== session.hovered) session.hoverSince = performance.now();
        session.hovered = token;
        session.hoverState = token ? describe(session, token) : null;
        session.ring.clear();
        if (token) drawReticule(session.ring, token, session.hoverState.color, 1, 1, hoverSpread(session));
        drawRangeBorder(session, session.hoverState?.inRange ?? true);
        drawCandidates(session);
    }
    drawAim(session);
    updateCursorLabel(session);
}

/**
 * The aiming arrow from the source token to the hovered token (or the cursor), in the hover color. Hidden while a
 * pick is being handled.
 * @param {object} session
 */
function drawAim(session) {
    const graphics = session.aim;
    graphics.clear();
    const source = session.sourceToken;
    const point = canvas.mousePosition;
    // Not while a pick is being handled (fire mode: the roll dialog is open)
    if (!source || source.destroyed || !point || !session.pointerOnCanvas || session.busy) return;
    const token = session.hovered;
    if (token === source) return;
    let color = session.hoverState?.color ?? COLOR_OK;
    if (!token && (session.range != null)) {
        // Over empty canvas: red past the range
        const distance = canvas.grid.measurePath([source.center, point]).distance;
        if (distance > session.range) color = COLOR_REFUSED;
    }
    drawTargetingArrow(graphics, source, token ? token : null, token ? token.center : point, color);
}

/**
 * A curved, tapering arrow (a card game's targeting arrow): from the edge of the source token, bowed to one side,
 * ending just outside the target's arrows (or at the cursor) in an arrowhead. Black outline for contrast on any map.
 * @param {PIXI.Graphics} graphics
 * @param {Token} source
 * @param {Token|null} target
 * @param {{x: number, y: number}} to  The target's center or the cursor.
 * @param {number} color
 */
function drawTargetingArrow(graphics, source, target, to, color) {
    const from = source.center;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const uiScale = canvas.dimensions?.uiScale ?? 1;
    const gridSize = canvas.grid?.size ?? 100;
    const head = Math.max(22 * uiScale, gridSize * 0.28);    // arrowhead length
    const startGap = Math.min(source.w, source.h) * 0.45;
    const endGap = target ? (Math.min(target.w, target.h) * 0.5) + (head * 0.35) : 0;
    if (length <= startGap + endGap + head) return;

    // Quadratic curve bowed sideways by 18% of the length (always to the same side of the direction of travel)
    const ux = dx / length;
    const uy = dy / length;
    const bow = length * 0.18;
    const control = { x: ((from.x + to.x) / 2) + (uy * bow), y: ((from.y + to.y) / 2) - (ux * bow) };
    const at = t => ({
        x: ((1 - t) ** 2 * from.x) + (2 * (1 - t) * t * control.x) + (t ** 2 * to.x),
        y: ((1 - t) ** 2 * from.y) + (2 * (1 - t) * t * control.y) + (t ** 2 * to.y)
    });
    // Curve parameters where the arrow starts and where its head ends (gaps measured roughly along the chord)
    const t0 = startGap / length;
    const tEnd = 1 - (endGap / length);
    const tHead = Math.max(t0, tEnd - (head / length));

    // Shaft: tapering from thin at the source to the arrowhead's base
    const steps = 24;
    const minWidth = 2 * uiScale;
    const maxWidth = Math.max(6 * uiScale, head * 0.3);
    const points = Array.from({ length: steps + 1 }, (_, i) => at(t0 + ((tHead - t0) * (i / steps))));
    const stroke = (extra, strokeColor, alpha) => {
        for (let i = 0; i < steps; i++) {
            const width = minWidth + ((maxWidth - minWidth) * ((i + 1) / steps)) + extra;
            graphics.lineStyle({ color: strokeColor, alpha, width, cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND })
                .moveTo(points[i].x, points[i].y).lineTo(points[i + 1].x, points[i + 1].y);
        }
    };
    stroke(3 * uiScale, 0x000000, 0.45);
    stroke(0, color, 0.95);

    // Arrowhead along the curve's direction at its end
    const base = at(tHead);
    const tip = at(tEnd);
    const hx = tip.x - base.x;
    const hy = tip.y - base.y;
    const hl = Math.hypot(hx, hy) || 1;
    const nx = -hy / hl;
    const ny = hx / hl;
    const half = head * 0.6;
    const polygon = [
        tip.x, tip.y,
        base.x + (nx * half), base.y + (ny * half),
        base.x - (hx * 0.18), base.y - (hy * 0.18),
        base.x - (nx * half), base.y - (ny * half)
    ];
    graphics.lineStyle({ color: 0x000000, alpha: 0.6, width: 2 * uiScale, join: PIXI.LINE_JOIN.ROUND })
        .beginFill(color, 1).drawPolygon(polygon).endFill();
    // A small ring on the source
    graphics.lineStyle({ color, alpha: 0.9, width: 2 * uiScale }).drawCircle(from.x, from.y, startGap * 0.35);
}

/**
 * The label that follows the cursor.
 * @returns {HTMLElement}
 */
function createCursorLabel() {
    const label = document.createElement("div");
    label.className = "nft-picking-cursor";
    label.hidden = true;
    label.innerHTML = `<span class="nft-picking-cursor-counter"></span><span class="nft-picking-cursor-text"></span>`;
    return label;
}

/**
 * Cursor label: what to do ("Dart 2 of 4" and "Click a creature"), or about the hovered token ("Goblin · 45 / 120 ft",
 * the add-on's note, or why it can't be picked). Hidden while the cursor isn't over the canvas.
 * @param {object} session
 */
function updateCursorLabel(session) {
    const label = session.label;
    if (!label) return;
    const event = session.pointer;
    label.hidden = !session.pointerOnCanvas;
    if (label.hidden) return;
    label.style.transform = `translate(${Math.round(event.clientX + 18)}px, ${Math.round(event.clientY + 20)}px)`;

    const token = session.hovered;
    const state = session.hoverState;
    let text = session.cursorHint;
    let tone = "hint";
    if (session.busy) {
        text = game.i18n.localize("NFT.TokenPicking.Busy");
    } else if (token && state) {
        const parts = [token.name];
        if (!state.ok) parts.push(state.reason);
        else {
            if (state.distance != null) {
                const unit = sceneUnit();
                parts.push((session.range == null) ? `${state.distance} ${unit}` : `${state.distance} / ${session.range} ${unit}`);
            }
            if (state.note) parts.push(state.note);
        }
        text = parts.filter(Boolean).join(" · ");
        tone = !state.ok ? "refused" : (state.preferred ? "ok" : "note");
    }
    label.querySelector(".nft-picking-cursor-counter").textContent = counterText(session);
    const element = label.querySelector(".nft-picking-cursor-text");
    element.textContent = text;
    label.dataset.tone = tone;
}

/* -------------------------------------------- */
/*  Likely targets                              */
/* -------------------------------------------- */

/**
 * Recompute the likely targets at most once per frame (tokens moving, created or deleted).
 * @param {object} session
 */
function scheduleCandidates(session) {
    if (session.ended || session.candidateFrame) return;
    session.candidateFrame = requestAnimationFrame(() => {
        session.candidateFrame = null;
        if (session.ended) return;
        refreshCandidates(session);
        updateHover(session, true);
    });
}

/**
 * The visible tokens that can be picked now and are likely targets (`prefer`).
 * @param {object} session
 */
function refreshCandidates(session) {
    session.candidateTokens = (canvas.tokens?.placeables ?? []).filter(token => {
        if (!token.visible || !token.actor || token.destroyed || (token === session.sourceToken)) return false;
        return evaluate(session, token).ok && preference(session, token).preferred;
    });
    drawCandidates(session);
}

/**
 * Faint arrows on the likely targets (the hovered one gets the full arrows instead).
 * @param {object} session
 */
function drawCandidates(session) {
    const graphics = session.candidates;
    if (!graphics || graphics.destroyed) return;
    graphics.clear();
    for (const token of session.candidateTokens ?? []) {
        if ((token === session.hovered) || token.destroyed) continue;
        drawReticule(graphics, token, COLOR_OK, 0.45, 0.8);
    }
}

/**
 * A target reticule around a token, like Foundry's own (`Token#_drawTargetArrows`): four corner arrows, larger and
 * set slightly outside the token. Drawn on the overlay, not as a real target, so nobody else sees it.
 * @param {PIXI.Graphics} graphics
 * @param {Token} token
 * @param {number} color
 * @param {number} [alpha]   1 for the hovered token, fainter for the likely targets.
 * @param {number} [scale]   Size factor.
 * @param {number} [spread]  Extra distance from the token, in arrow lengths (the animation).
 */
function drawReticule(graphics, token, color, alpha = 1, scale = 1, spread = 0) {
    const { x, y, width: w, height: h } = token.bounds;
    const uiScale = canvas.dimensions?.uiScale ?? 1;
    // Side length: Foundry's (scaled up a little), and at least a quarter of the token, so it shows when zoomed out
    const l = Math.max((CONFIG.Canvas.targeting?.size ?? 0.15) * 125 * uiScale, Math.min(w, h) * 0.25) * scale;
    const m = l * (0.25 + spread);    // offset outside the token
    graphics.lineStyle({ color: 0x000000, alpha: 0.9 * alpha, width: 2 * uiScale, cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.BEVEL });
    graphics.beginFill(color, alpha)
        .drawPolygon([x - m, y - m, x - m - l, y - m, x - m, y - m - l])                         // top left
        .drawPolygon([x + w + m, y - m, x + w + m + l, y - m, x + w + m, y - m - l])             // top right
        .drawPolygon([x - m, y + h + m, x - m - l, y + h + m, x - m, y + h + m + l])             // bottom left
        .drawPolygon([x + w + m, y + h + m, x + w + m + l, y + h + m, x + w + m, y + h + m + l]) // bottom right
        .endFill();
}

/**
 * How far the hovered token's arrows stand out (in arrow lengths): they close in from further out when a token is
 * hovered (0.2 s), then breathe slowly. 0 without animation.
 * @param {object} session
 * @returns {number}
 */
function hoverSpread(session) {
    if (!session.animate) return 0;
    const now = performance.now();
    const elapsed = now - session.hoverSince;
    const intro = (elapsed < 200) ? (1 - (1 - (elapsed / 200)) ** 3) : 1;    // ease out
    const breathe = (Math.sin((now / 1200) * Math.PI * 2) + 1) / 2;
    return ((1 - intro) * 1.2) + (breathe * 0.18);
}

/**
 * Every canvas frame: redraw the hovered token's arrows (closing in, then breathing) and let the likely targets'
 * arrows pulse gently (alpha only, no redraw).
 * @param {object} session
 */
function animateIndicators(session) {
    if (session.ended) return;
    const token = session.hovered;
    if (token && !token.destroyed && session.hoverState && !session.ring.destroyed) {
        session.ring.clear();
        drawReticule(session.ring, token, session.hoverState.color, 1, 1, hoverSpread(session));
    }
    if (session.candidates && !session.candidates.destroyed) {
        session.candidates.alpha = 0.7 + (0.3 * Math.sin((performance.now() / 1600) * Math.PI * 2));
    }
}

/**
 * `initialPicks`: pick each token as if clicked, in order; ones that can't be picked are skipped.
 * @param {object} session
 * @returns {Promise<void>}
 */
async function applyInitialPicks(session) {
    for (const token of session.initialPicks) {
        if (session.ended || (resolvedCount(session) >= session.count)) return;
        if (!token || token.destroyed || !token.actor) continue;
        const { ok, reason } = evaluate(session, token);
        if (!ok) {
            flashStatus(session, `${token.name}: ${reason}`);
            continue;
        }
        if (session.mode === "collect") collect(session, token);
        else await fire(session, token);
    }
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
        : `<kbd class="nft-teleport-kbd">${escape(game.i18n.localize("NFT.TokenPicking.KeyEnter"))}</kbd>
           ${session.onSkip ? `<button type="button" class="nft-teleport-cancel-btn nft-picking-skip-btn">
               <i class="fa-solid ${escape(session.skipIcon)}"></i><span>⌫ ${escape(session.skipLabel)}</span>
           </button>` : ""}`;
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
    hud.querySelector(".nft-picking-skip-btn")?.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        skip(session, event);
    });
    hud.querySelector(".nft-teleport-cancel-btn:not(.nft-picking-skip-btn)")?.addEventListener("click", event => {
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
    const done = (session.mode === "fire") ? resolvedCount(session) : session.picks.length;
    const noun = session.noun ? (session.count === 1 ? session.noun.one : session.noun.other) : null;
    const counter = (session.mode === "collect")
        ? game.i18n.format("NFT.TokenPicking.Collected", { done, count: session.count, noun: noun ?? "" })
        : counterText(session);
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
 * "Ray 2 of 3": the pick the next click makes.
 * @param {object} session
 * @returns {string}
 */
function counterText(session) {
    const index = Math.min(resolvedCount(session) + 1, session.count);
    return game.i18n.format("NFT.TokenPicking.Counter", {
        noun: session.noun?.one ?? game.i18n.localize("NFT.TokenPicking.Pick"), index, count: session.count
    }).trim();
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

/* -------------------------------------------- */
/*  Windows, panning, start cue                 */
/* -------------------------------------------- */

/**
 * Minimize the windows that would cover the canvas (default: the source token's actor sheet), like D&D 5e does
 * while an area template is placed. Restored in `endSession`.
 * @param {object} session
 */
function minimizeWindows(session) {
    const apps = session.minimizeApps ?? [session.sourceToken?.actor?.sheet];
    for (const app of new Set(apps)) {
        if (!app?.rendered || app.minimized || (typeof app.minimize !== "function")) continue;
        session.minimized.push(app);
        app.minimize().catch(() => null);
    }
}

/**
 * Restore the windows `minimizeWindows` minimized (unless the user closed or restored them meanwhile).
 * @param {object} session
 */
function restoreWindows(session) {
    for (const app of session.minimized) {
        if (app.rendered && app.minimized) app.maximize().catch(() => null);
    }
    session.minimized = [];
}

/**
 * Pan to the source token when its center isn't on screen.
 * @param {object} session
 */
function panToSource(session) {
    const token = session.sourceToken;
    if (!token || token.destroyed) return;
    const { x, y } = token.center;
    const screen = canvas.stage.toGlobal(new PIXI.Point(x, y));
    const margin = 80;
    const visible = (screen.x > margin) && (screen.y > margin)
        && (screen.x < window.innerWidth - margin) && (screen.y < window.innerHeight - margin);
    if (!visible) canvas.animatePan({ x, y, duration: 400 });
}

/**
 * The start cue: a short sound (interface volume) and a pulse of the banner and the range border.
 * @param {object} session
 */
function playCue(session) {
    try {
        game.audio?.play?.(CONFIG.sounds?.notification ?? "sounds/notify.wav", { context: game.audio.interface, volume: 0.6 })
            ?.catch?.(() => null);
    } catch { /* audio locked or unavailable */ }
    session.hud?.classList.add("nft-picking-intro");
    setTimeout(() => session.hud?.classList.remove("nft-picking-intro"), 1600);

    const graphics = session.rangeGraphics;
    if (!graphics) return;
    const started = performance.now();
    const duration = 1200;
    const step = now => {
        if (session.ended || graphics.destroyed) return;
        const t = Math.min(1, (now - started) / duration);
        // Two pulses that settle on full opacity
        graphics.alpha = 1 - (0.7 * Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t));
        if (t < 1) requestAnimationFrame(step);
        else graphics.alpha = 1;
    };
    requestAnimationFrame(step);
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
    if (session.candidateFrame) cancelAnimationFrame(session.candidateFrame);
    clearTimeout(session.flashTimer);
    for (const [name, id] of session.tokenHooks ?? []) Hooks.off(name, id);
    if (session.onTick) canvas.app?.ticker?.remove(session.onTick);
    session.label?.remove();
    restoreWindows(session);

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
    debug(`Token Picking: "${session.title}" ended (${status}, ${picks.length} picks, ${session.skipped} skipped).`);
    session.resolve({ status, picks, skipped: session.skipped });
}
