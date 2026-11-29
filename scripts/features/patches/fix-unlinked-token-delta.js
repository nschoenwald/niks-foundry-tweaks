/**
 * Feature: Unlinked Token Delta Patch
 * Description: Fixes an upstream Foundry V14 core bug where changes to an unlinked token's actor (e.g. damage) are lost
 * after a reload once the token gets its first Active Effect.
 *
 * @introduced v14.24.2
 */
import { log } from "../../context.js";

const FLAG_SCOPE = "niks-foundry-tweaks";

/**
 * Fix: First Active Effect on an Unlinked Token Drops Earlier Delta Data
 * ---------------------------------------------------------------------------
 * Since V14 an unlinked token is created with `delta: null`, and its ActorDelta
 * is only materialized when needed (lazy materialization).
 *
 *  1. Updates to the token actor (`ActorDelta` updates) are saved correctly.
 *  2. The first embedded document operation on the synthetic actor (an Active
 *     Effect: a status from the Token HUD, or dnd5e's automatic "Bloodied")
 *     makes the server save the ActorDelta without the data written before it.
 *  3. Connected clients keep the correct values, so nothing shows until a
 *     reload: then the token is back at the base actor's values, the effect stays.
 *
 * It happens only once per token: after that first embedded operation the
 * delta stays bound. A delta present in the token's creation data avoids the
 * bug (same as writing to the delta through a Token update before anything
 * else, which the bug report tested). Core already creates tokens that way when
 * their name differs from the actor's (`TokenDocument#_preCreate` writes
 * `delta.name`). This patch does the same for every other unlinked token, with
 * a flag instead of the name so that renaming the base actor still carries over.
 *
 * Runs on the creating client in `preCreateToken`, so no extra database update
 * is needed. Tokens placed before this patch are not covered: the client can't
 * tell which of them the server has not bound yet.
 *
 * Not fixed upstream as of Foundry 14.371. Harmless once fixed (unlinked tokens
 * then simply start with a small delta, as in V13); add a FIXED_IN_VERSION gate
 * once it is.
 */
export function initFixUnlinkedTokenDelta() {
    Hooks.on("preCreateToken", (tokenDoc) => {
        try {
            if (tokenDoc.actorLink || !tokenDoc.actorId || tokenDoc._source.delta) return;
            if (!game.actors.has(tokenDoc.actorId)) return;
            tokenDoc.updateSource({ delta: { flags: { [FLAG_SCOPE]: { deltaBound: true } } } });
        } catch (err) {
            console.error("niks-foundry-tweaks | Unlinked token delta:", err);
        }
    });

    log("Registered preCreateToken hook to create unlinked tokens with a bound ActorDelta");
}
