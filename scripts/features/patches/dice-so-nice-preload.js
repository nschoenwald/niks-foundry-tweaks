/**
 * Helper of the Dice So Nice patch (dice-so-nice.js): prepares dice before they are first rolled.
 *
 * Dice So Nice (DSN) loads images and 3D models at startup, but draws a die's surface, compiles its shaders and uploads
 * its textures in the first frames of the first throw. The throw's clock is already running then, so the picture froze
 * for more than half a second and the dice jumped ahead. Dice are now built and drawn once beforehand, and removed again
 * before the browser shows it. DSN keeps the material in its own cache, so the animation finds everything ready.
 *
 * - Before a throw (`prepareThrow`): dice that were never drawn are prepared after the throw was calculated and before
 *   its clock starts. Always on, for every die that is really thrown.
 * - In the background (`preloadDice`): so that the first throw doesn't have to wait either. Foundry's Performance Mode
 *   of this client decides whose dice: Low nobody's, Medium the own, High and Maximum everyone's. One die at a time,
 *   with pauses, and never while dice are rolling.
 *
 * @introduced v14.49.0
 * @updated v14.50.0 (dice are also prepared right before a throw; background preloading follows the Performance Mode;
 *   the memory estimate only counts textures DSN still keeps)
 */
import { MODULE_ID, debug } from "../../context.js";

/** Dice to prepare, the most common first. A d100 roll also throws a d10. */
const DICE_TYPES = ["d20", "d6", "d8", "d10", "d4", "d12", "d100"];

/** Pause (ms) between two dice, and between two checks whether dice are still rolling. */
const PAUSE = 50;
const ROLLING_PAUSE = 500;

/** Longest time (ms) a throw waits for its dice. After that it starts anyway. */
const THROW_LIMIT = 3000;

/** Pause (ms) between two dice of a waiting throw, so that the browser can draw a frame. */
const THROW_PAUSE = 10;

/** Stop preparing other users' dice once DSN's dice textures take this much graphics memory (bytes). */
const MEMORY_LIMIT = 768 * 1024 * 1024;

/** Wait this long (ms) after a user changed their dice: DSN saves in several steps and loads new images meanwhile. */
const CHANGE_DELAY = 3000;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** @type {WeakSet<object>} Materials that were drawn once */
const prepared = new WeakSet();

/** Runs one after the other */
let queue = Promise.resolve();

/**
 * The dice designs of a user, exactly as their roll would get them. DSN's settings class isn't reachable, but its
 * pipeline hands the resolved designs to its queue, so it is called with a queue that only keeps them.
 * @param {object} dice3d
 * @param {User} user
 * @param {Actor} [actor]   Character the user rolls for; it can have its own dice.
 * @returns {{appearance: object, roleContext: object, diceLibrary: object[]}|null}
 */
function getDesigns(dice3d, user, actor) {
    const { pipeline } = dice3d;
    let designs = null;
    const keep = async (data, config) => {
        designs = config;
        return false;
    };
    const standIn = Object.create(pipeline, { queue: { value: { enqueue: keep, deferHidden: keep } } });
    const speaker = actor ? { actor: actor.id } : {};
    pipeline.show.call(standIn, { throws: [{ dice: [] }] }, user, false, null, false, speaker)
        .catch(err => debug("Dice So Nice preload | no designs", err));
    return designs;
}

/**
 * @param {object} mesh
 * @returns {object[]}
 */
function getMaterials(mesh) {
    const materials = new Set();
    mesh.traverse(object => {
        for (const material of [object.material].flat()) {
            if (material) materials.add(material);
        }
    });
    return [...materials];
}

/**
 * Estimated graphics memory of the textures DSN drew for the dice it keeps (shared image textures not included). Read
 * from its cache each time, since DSN also empties it (settings, dice editor).
 * @param {object} box
 * @returns {number}
 */
function getTextureBytes(box) {
    const textures = new Set();
    for (const material of Object.values(box.dicefactory.baseMaterialCache)) {
        for (const value of [...Object.values(material), ...Object.values(material.userData)]) {
            if (value?.isTexture && (value.image instanceof HTMLCanvasElement)) textures.add(value);
        }
    }
    // 4 bytes per pixel, a third more for the mipmaps
    return [...textures].reduce((sum, { image }) => sum + (image.width * image.height * 4 * 4 / 3), 0);
}

/**
 * Compile a die's shaders in the background, so that drawing it doesn't have to wait for them.
 * @param {object} diceScene
 * @param {object} mesh
 */
async function compileShaders(diceScene, mesh) {
    const { renderer, scene, camera, finalComposer } = diceScene;
    const previous = renderer.getRenderTarget();
    let compiling;
    // Shaders depend on the target they draw to
    renderer.setRenderTarget(finalComposer?.renderTarget1 ?? null);
    try {
        compiling = renderer.compileAsync(mesh, camera, scene);
    } finally {
        renderer.setRenderTarget(previous);
    }
    await compiling;
}

/**
 * Draw a die once. Drawn and removed in one go: the browser only ever shows the second image.
 * @param {object} box
 * @param {object} object   The die, or the group that contains it. Not in the scene.
 */
function drawOnce(box, object) {
    const { scene } = box.diceScene;
    scene.add(object);
    try {
        box.renderScene();
    } finally {
        scene.remove(object);
        box.renderScene();
    }
    for (const material of getMaterials(object)) prepared.add(material);
}

/**
 * Prepare the dice of a throw that is about to start. Returns at once when all of them were drawn before.
 * @param {object} box
 * @param {() => boolean} isCurrent   False once the board was replaced.
 * @returns {Promise<void>}
 */
export async function prepareThrow(box, isCurrent) {
    // Nobody sees the animation, and timers are slow
    if (document.hidden) return;
    const seen = new Set();
    const dice = [];
    for (const mesh of box.throwEngine.diceList) {
        const object = mesh.parent ?? mesh;
        const fresh = getMaterials(object).filter(material => !prepared.has(material) && !seen.has(material));
        if (!fresh.length) continue;
        for (const material of fresh) seen.add(material);
        dice.push(object);
    }
    if (!dice.length) return;

    const start = performance.now();
    await Promise.race([Promise.all(dice.map(object => compileShaders(box.diceScene, object))), wait(THROW_LIMIT)]);
    for (const object of dice) {
        if (!isCurrent() || (performance.now() - start > THROW_LIMIT)) break;
        drawOnce(box, object);
        await wait(THROW_PAUSE);
    }
    debug(`Dice So Nice preload | ${dice.length} new dice prepared before the throw in ${Math.round(performance.now() - start)} ms`);
}

/**
 * Build one die and draw it once.
 * @param {object} box
 * @param {string} type
 * @param {object} appearance
 * @param {object[]} diceLibrary
 * @param {() => Promise<boolean>} canContinue
 */
async function prepareDie(box, type, appearance, diceLibrary, canContinue) {
    const result = await box.throwEngine.createDiceMesh(type, appearance, diceLibrary);
    if (!result) return;
    const { dicemesh } = result;
    if (getMaterials(dicemesh).every(material => prepared.has(material))) return;

    await compileShaders(box.diceScene, dicemesh);
    if (await canContinue()) drawOnce(box, dicemesh);
}

/**
 * @param {object} dice3d
 * @param {User[]} users
 * @param {boolean} withLibraryDice
 */
async function prepareUsers(dice3d, users, withLibraryDice) {
    const { box } = dice3d;
    if (!box?.ready) return;
    await box.ready;

    /** Waits for rolling dice. False once the board was replaced. */
    const canContinue = async () => {
        while ((dice3d.box === box) && (box.rolling || box._preparingThrow || box.fadingDice.length)) await wait(ROLLING_PAUSE);
        return dice3d.box === box;
    };

    // DSN can skip rolls in hidden tabs, and then doesn't resolve any designs either
    while (document.hidden && !getDesigns(dice3d, game.user)) await wait(ROLLING_PAUSE);

    for (const user of users) {
        const { character } = user;
        const looks = [null];
        if (character?.flags["dice-so-nice"]?.appearance) looks.push(character);
        for (const actor of looks) {
            const designs = getDesigns(dice3d, user, actor);
            if (!designs) continue;
            const { appearance, roleContext, diceLibrary } = designs;
            const { dice } = box.dicefactory.systems.get("standard");
            const extra = Object.keys(appearance).filter(type => dice.has(type) && !DICE_TYPES.includes(type));
            for (const type of [...DICE_TYPES, ...extra]) {
                if (!dice.has(type)) continue;
                if (!await canContinue()) return;
                if (!user.isSelf && (getTextureBytes(box) > MEMORY_LIMIT)) {
                    debug("Dice So Nice preload | memory limit reached");
                    return;
                }
                const design = box.dicefactory.getAppearanceForDice(appearance, type, null, roleContext);
                // Without its images a library die would be kept with an incomplete look
                if (design.libraryDieId && (actor || !withLibraryDice)) continue;
                try {
                    await prepareDie(box, type, design, diceLibrary, canContinue);
                } catch (err) {
                    console.warn(`${MODULE_ID} | Could not prepare the ${type} of ${user.name} for Dice So Nice:`, err);
                }
                await wait(PAUSE);
            }
        }
    }
    debug(`Dice So Nice preload | done, about ${Math.round(getTextureBytes(box) / (1024 * 1024))} MB of textures`);
}

/**
 * Whether a user's dice are prepared in the background on this client, by Foundry's Performance Mode.
 * @param {User} user
 * @returns {boolean}
 */
function isPreloaded(user) {
    const { MED, HIGH } = CONST.CANVAS_PERFORMANCE_MODES;
    // Null until a client's first canvas; Foundry then picks a mode
    const mode = canvas.performance?.mode ?? game.settings.get("core", "performanceMode") ?? MED;
    return mode >= (user.isSelf ? MED : HIGH);
}

/**
 * Prepare the dice of some users in the background, as far as the Performance Mode allows. Dice that are ready already
 * are skipped.
 * @param {object} dice3d
 * @param {object} [options]
 * @param {User[]} [options.users]             Default: everyone connected, the own dice first.
 * @param {boolean} [options.withLibraryDice]  Also dice made in the dice editor; needs their images to be loaded.
 * @returns {Promise<void>}
 */
export function preloadDice(dice3d, { users, withLibraryDice = false } = {}) {
    const wanted = (users ?? [game.user, ...game.users.filter(u => u.active && !u.isSelf)]).filter(isPreloaded);
    if (!wanted.length) return queue;
    queue = queue
        .then(() => prepareUsers(dice3d, wanted, withLibraryDice))
        .catch(err => console.warn(`${MODULE_ID} | Could not prepare dice for Dice So Nice:`, err));
    return queue;
}

/**
 * Prepare the dice of users who connect or change them.
 */
export function watchDiceChanges() {
    const timers = new Map();
    const schedule = user => {
        clearTimeout(timers.get(user.id));
        timers.set(user.id, setTimeout(() => {
            timers.delete(user.id);
            if (user.active && game.dice3d) preloadDice(game.dice3d, { users: [user] });
        }, CHANGE_DELAY));
    };
    Hooks.on("userConnected", (user, connected) => {
        if (connected) schedule(user);
    });
    Hooks.on("updateUser", (user, changes) => {
        const flags = changes.flags?.["dice-so-nice"];
        if (flags && Object.keys(flags).some(key => key.includes("appearance"))) schedule(user);
    });
}
