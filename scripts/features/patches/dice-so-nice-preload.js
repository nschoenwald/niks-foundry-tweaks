/**
 * Helper of the Dice So Nice patch (dice-so-nice.js): prepares dice before they are first rolled.
 *
 * Dice So Nice (DSN) loads images and 3D models at startup, but draws a die's surface, compiles its shaders and uploads
 * its textures when the die is first thrown, which froze the first roll for more than half a second. Here every die
 * of the connected users is built and drawn once beforehand, and removed again before the browser shows it. DSN keeps
 * the material in its own cache, so the first roll finds everything ready.
 *
 * One die at a time, with pauses, and never while dice are rolling.
 *
 * @introduced v14.49.0
 */
import { MODULE_ID, debug } from "../../context.js";

/** Dice to prepare, the most common first. A d100 roll also throws a d10. */
const DICE_TYPES = ["d20", "d6", "d8", "d10", "d4", "d12", "d100"];

/** Pause (ms) between two dice, and between two checks whether dice are still rolling. */
const PAUSE = 50;
const ROLLING_PAUSE = 500;

/** Stop preparing other users' dice once the prepared textures take this much graphics memory (bytes). */
const MEMORY_LIMIT = 768 * 1024 * 1024;

/** Wait this long (ms) after a user changed their dice: DSN saves in several steps and loads new images meanwhile. */
const CHANGE_DELAY = 3000;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** @type {WeakSet<object>} Materials that were drawn once */
const prepared = new WeakSet();

/** @type {WeakMap<object, number>} Dice box → estimated bytes of its prepared textures */
const memory = new WeakMap();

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
 * Estimated graphics memory of the textures DSN drew for these materials (shared image textures not included).
 * @param {object[]} materials
 * @returns {number}
 */
function getTextureBytes(materials) {
    const textures = new Set();
    for (const material of materials) {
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
    const materials = getMaterials(dicemesh);
    if (materials.every(material => prepared.has(material))) return;

    await compileShaders(box.diceScene, dicemesh);
    if (!await canContinue()) return;

    // Drawn and removed in one go: the browser only ever shows the second image
    const { scene } = box.diceScene;
    scene.add(dicemesh);
    try {
        box.renderScene();
    } finally {
        scene.remove(dicemesh);
        box.renderScene();
    }
    for (const material of materials) prepared.add(material);
    memory.set(box, (memory.get(box) ?? 0) + getTextureBytes(materials));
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
                if (!user.isSelf && ((memory.get(box) ?? 0) > MEMORY_LIMIT)) {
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
    debug(`Dice So Nice preload | done, about ${Math.round((memory.get(box) ?? 0) / (1024 * 1024))} MB of textures`);
}

/**
 * Prepare the dice of some users in the background. Dice that are ready already are skipped.
 * @param {object} dice3d
 * @param {object} [options]
 * @param {User[]} [options.users]             Default: everyone connected, the own dice first.
 * @param {boolean} [options.withLibraryDice]  Also dice made in the dice editor; needs their images to be loaded.
 * @returns {Promise<void>}
 */
export function preloadDice(dice3d, { users, withLibraryDice = false } = {}) {
    queue = queue
        .then(() => prepareUsers(dice3d, users ?? [game.user, ...game.users.filter(u => u.active && !u.isSelf)], withLibraryDice))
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
