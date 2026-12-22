/**
 * Feature: Dice So Nice Fixes & Performance Improvements
 * Description: Makes Dice So Nice render and simulate only what is needed, and fixes bugs that block rolls, lose
 * persistent dice or play the wrong sounds. One setting for everything (`enableDiceSoNiceFixes`, reload to apply).
 *
 * @introduced v14.48.0
 * @updated v14.49.0 (dice are prepared before their first roll)
 * @updated v14.50.0 (a throw starts only once its dice are ready; a missing shadow map no longer breaks the board:
 *   that fix was skipped because another one wraps the same method)
 */
import { MODULE_ID, debug, isFeatureActive, log } from "../../context.js";
import { heightToNormalCanvas } from "./dice-so-nice-normal-map.js";
import { preloadDice, prepareThrow, watchDiceChanges } from "./dice-so-nice-preload.js";

/**
 * How it hooks in
 * ---------------------------------------------------------------------------
 * Dice So Nice (DSN) ships one bundle without exports, so its classes aren't global and neither libWrapper nor
 * `patchMethod` can address them. They are reached through the live objects instead: the `diceSoNiceInit` hook passes
 * the new Dice3D, whose `_buildDiceBox` creates the factory, the box, its scene and (once `box.ready` resolves) the
 * throw engine, input handler and persistent dice manager. Their prototypes are patched once, by `wrap()`.
 *
 * Every fix is applied by `attempt()`: one that doesn't find what it expects is skipped with a warning, the others
 * still work. Written for DSN 6.4.6; not applied to versions outside `SUPPORTED`.
 *
 * Three.js isn't imported (DSN bundles its own copy), so its constants are written as numbers.
 */

const DSN_ID = "dice-so-nice";

/** DSN versions these fixes are written for: from `min`, below `below`. */
const SUPPORTED = Object.freeze({ min: "6.4.6", below: "6.5.0" });

/** THREE.FloatType and THREE.HalfFloatType */
const FLOAT_TYPE = 1015;
const HALF_FLOAT_TYPE = 1016;

/** Shadow map sizes by DSN's shadow quality setting. */
const SHADOW_SIZES = Object.freeze({ high: 4096, medium: 2048, low: 1024 });

/** A resting board is still rendered this often (ms), for changes the scene watcher can't see. */
const IDLE_RENDER_INTERVAL = 500;

/** Keep rendering this long (ms) after persistent dice started special effects. */
const PERSISTENT_SFX_TIME = 20_000;

/** Seconds without any movement after which physics steps stop. Longer than the dice's own sleep limit (0.9 s). */
const QUIET_TIME = 1.2;

/** Longest time (s) one frame may advance the live physics and the held dice. */
const MAX_FRAME_TIME = 0.25;
const DEFAULT_FRAME_TIME = 1 / 60;

/** How long (ms) the worker of a replaced board keeps answering. */
const OLD_WORKER_TIME = 10_000;

/** Worker operations that don't change the simulation. */
const READ_ONLY_OPERATIONS = new Set(["createShape", "getDiceValue", "getBodyQuaternion", "getWorldInfo"]);

const WRAPPED = Symbol(`${MODULE_ID}.diceSoNice`);

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

/** The fix being applied by `attempt()`. */
let currentFix = "";

/**
 * Wrap a method once per fix. Several fixes can wrap the same method; the last one runs first.
 * @param {object} target     Prototype or object that has (or inherits) the method.
 * @param {string} name
 * @param {(wrapped: Function, ...args: any[]) => any} fn   Called with the bound original and the arguments.
 */
function wrap(target, name, fn) {
    const original = target?.[name];
    if (typeof original !== "function") throw new Error(`"${name}" not found`);
    const fixes = original[WRAPPED] ?? [];
    if (fixes.includes(currentFix)) return;
    const wrapper = function(...args) {
        return fn.call(this, (...inner) => original.apply(this, inner), ...args);
    };
    wrapper[WRAPPED] = [...fixes, currentFix];
    target[name] = wrapper;
}

/**
 * Apply one fix; a failure only skips this one.
 * @param {string} label
 * @param {() => void} fn
 */
function attempt(label, fn) {
    const outerFix = currentFix;
    currentFix = label;
    try {
        fn();
        debug(`Dice So Nice fixes | ${label} applied`);
    } catch (err) {
        console.warn(`${MODULE_ID} | Dice So Nice fix "${label}" skipped:`, err);
    } finally {
        currentFix = outerFix;
    }
}

/**
 * @param {object} instance
 * @returns {object} The prototype its class methods live on.
 */
function classOf(instance) {
    if (!instance) throw new Error("object not found");
    return Object.getPrototypeOf(instance);
}

/**
 * @param {object} object   A three.js object.
 * @returns {object[]}
 */
function materialsOf(object) {
    if (!object.material) return [];
    return Array.isArray(object.material) ? object.material : [object.material];
}

/* -------------------------------------------- */
/*  Scene watcher                               */
/* -------------------------------------------- */

/**
 * Remembers what a DiceScene looked like and tells whether it changed: `shadowDirty` for anything that moves a
 * shadow, `dirty` for anything visible. Both stay set until the matching render resets them.
 */
class SceneWatcher {

    dirty = true;
    shadowDirty = true;

    /** Scanned for the render that is about to happen. */
    scanned = false;

    /** The scene has content that changes without the watcher noticing (videos). */
    selfAnimated = false;

    #transforms = [];
    #looks = [];
    #t = 0;
    #l = 0;
    #transformsChanged = false;
    #looksChanged = false;

    #transform(value) {
        if (this.#transforms[this.#t] !== value) {
            this.#transforms[this.#t] = value;
            this.#transformsChanged = true;
        }
        this.#t++;
    }

    #look(value) {
        if (this.#looks[this.#l] !== value) {
            this.#looks[this.#l] = value;
            this.#looksChanged = true;
        }
        this.#l++;
    }

    #visit(object) {
        if (!object.visible) return;
        const { position: p, quaternion: q, scale: s } = object;
        this.#transform(object.id);
        this.#transform(object.castShadow);
        this.#transform(p.x);
        this.#transform(p.y);
        this.#transform(p.z);
        this.#transform(q.x);
        this.#transform(q.y);
        this.#transform(q.z);
        this.#transform(q.w);
        this.#transform(s.x);
        this.#transform(s.y);
        this.#transform(s.z);
        if (object.isLight) {
            this.#look(object.intensity);
            this.#look(object.color.getHex());
        }
        for (const material of materialsOf(object)) this.#visitMaterial(material);
        for (const child of object.children) this.#visit(child);
    }

    #visitMaterial(material) {
        this.#look(material.id);
        this.#look(material.version);
        this.#look(material.visible);
        this.#look(material.transparent);
        this.#look(material.opacity);
        this.#look(material.rotation);
        this.#look(material.emissiveIntensity);
        for (const color of [material.color, material.emissive]) {
            this.#look(color?.r);
            this.#look(color?.g);
            this.#look(color?.b);
        }
        for (const map of [material.map, material.emissiveMap]) {
            this.#look(map?.id);
            this.#look(map?.version);
            if (map?.isVideoTexture) this.selfAnimated = true;
        }
    }

    /**
     * Compare the scene with the last scan.
     * @param {object} diceScene
     */
    scan(diceScene) {
        this.#t = this.#l = 0;
        this.#transformsChanged = this.#looksChanged = false;
        this.selfAnimated = false;

        this.#visit(diceScene.scene);
        this.#transform(diceScene.light?.shadow?.mapSize.width);
        const { camera, renderer } = diceScene;
        if (camera) {
            this.#look(camera.position.x);
            this.#look(camera.position.y);
            this.#look(camera.position.z);
            this.#look(camera.aspect);
        }
        this.#look(renderer?.domElement.width);
        this.#look(renderer?.domElement.height);

        // Fewer objects than last time
        if (this.#transforms.length !== this.#t) {
            this.#transforms.length = this.#t;
            this.#transformsChanged = true;
        }
        if (this.#looks.length !== this.#l) {
            this.#looks.length = this.#l;
            this.#looksChanged = true;
        }

        if (this.#transformsChanged || diceScene.animatedDiceDetected) this.shadowDirty = true;
        if (this.#transformsChanged || this.#looksChanged) this.dirty = true;
        this.scanned = true;
    }
}

/** @type {WeakMap<object, SceneWatcher>} DiceScene → watcher */
const watchers = new WeakMap();

/**
 * @param {object} diceScene
 * @returns {SceneWatcher}
 */
function watcherOf(diceScene) {
    let watcher = watchers.get(diceScene);
    if (!watcher) watchers.set(diceScene, watcher = new SceneWatcher());
    return watcher;
}

/* -------------------------------------------- */
/*  Rendering                                   */
/* -------------------------------------------- */

/**
 * Render buffers: DSN asks for 32-bit float buffers with 4x MSAA in full resolution. 16-bit floats look the same and
 * cost a fraction (its own fallback for GPUs that can't filter 32-bit floats). The type is read when three.js first
 * uses a target, so changing it right after the setup is enough.
 *
 * Shadows: three.js redraws the shadow map on every render of the scene, and one frame renders it up to four times
 * (bloom, final image, two for outlines). Now it is redrawn once, in the final image, and only if something moved.
 * The bloom render shows glow only, so it needs no shadows.
 * @param {object} DiceScene   Prototype.
 */
function patchSceneRendering(DiceScene) {
    wrap(DiceScene, "setupBloomPipeline", function(wrapped) {
        const result = wrapped();
        const { bloomComposer, finalComposer, composerTarget } = this;
        if (!finalComposer) return result;
        const targets = [composerTarget, bloomComposer?.renderTarget1, bloomComposer?.renderTarget2,
            finalComposer.renderTarget1, finalComposer.renderTarget2];
        for (const target of targets) {
            if (target?.texture?.type === FLOAT_TYPE) target.texture.type = HALF_FLOAT_TYPE;
        }

        wrap(finalComposer, "render", (wrappedRender, ...args) => {
            const watcher = watcherOf(this);
            if (watcher.shadowDirty) {
                this.renderer.shadowMap.needsUpdate = true;
                watcher.shadowDirty = false;
            }
            return wrappedRender(...args);
        });
        return result;
    });

    wrap(DiceScene, "renderScene", function(wrapped) {
        const shadowMap = this.renderer?.shadowMap;
        if (!shadowMap || !this.scene) return wrapped();
        const watcher = watcherOf(this);
        if (!watcher.scanned) watcher.scan(this);
        watcher.scanned = false;
        watcher.dirty = false;

        const { autoUpdate } = shadowMap;
        shadowMap.autoUpdate = false;
        if (!this.compositorRender && watcher.shadowDirty) {
            shadowMap.needsUpdate = true;
            watcher.shadowDirty = false;
        }
        try {
            return wrapped();
        } finally {
            shadowMap.autoUpdate = autoUpdate;
        }
    });

    // It disposes the shadow map unconditionally, which can be missing after a shadow quality change
    wrap(DiceScene, "clearScene", function(wrapped) {
        const shadow = this.light?.shadow;
        if (!shadow || shadow.map) return wrapped();
        shadow.map = { dispose() {} };
        try {
            return wrapped();
        } finally {
            shadow.map = null;
        }
    });
}

/**
 * Whether the board has to be rendered although the scene watcher sees no change.
 * @param {object} box
 * @returns {boolean}
 */
function isBoardAnimated(box) {
    const { diceScene, throwEngine: engine, dicefactory } = box;
    if (!engine || engine.rolling || box.fadingDice.length || diceScene.animatedDiceDetected) return true;
    if (performance.now() < (box[WRAPPED]?.effectsUntil ?? 0)) return true;

    // Outlines pulse
    if (diceScene.finalComposer?.passes.some(pass => pass.selectedObjects?.length)) return true;

    // Shaders of other modules may be animated
    if (Hooks.events.diceSoNiceShaderOnBeforeCompile?.length || Hooks.events.diceSoNiceOnMaterialReady?.length) return true;

    const board = new Set([diceScene.light, diceScene.light_amb, diceScene.light_rect, diceScene.light?.target, diceScene.desk, diceScene.camera]);
    for (const child of diceScene.scene.children) {
        if (board.has(child)) continue;
        const die = child.children[0];
        // Not a die: part of a special effect
        if (!die?.notation || (child.children.length > 1)) return true;
        if (die.specialEffects?.length) return true;
        const system = dicefactory.systems.get(die.userData.system);
        if (system?._registeredBeforeShaderCompileCallbacks?.length || system?._registeredProcessMaterialCallbacks?.length
            || Object.keys(system?._listeners ?? {}).length) return true;
    }
    return false;
}

/** Seconds since the last board frame, for the features driven by it. */
let frameTime = DEFAULT_FRAME_TIME;

/**
 * Resting dice: DSN renders the board every frame as long as dice lie on it. Frames in which nothing changed are
 * skipped, the canvas keeps its last image. Renders outside the ticker (dice added, removed…) always happen.
 *
 * Outline effect: PlayAnimationOutline adds dice to the outline pass and never removes them, so the pass (two more
 * scene renders) ran until a reload. Dice that left the scene are now dropped before each render.
 * @param {object} DiceBox   Prototype.
 */
function patchBoardRendering(DiceBox) {
    wrap(DiceBox, "animateThrow", function(wrapped) {
        const state = this[WRAPPED] ??= {};
        const now = performance.now();
        const elapsed = (now - (state.lastFrame ?? 0)) / 1000;
        frameTime = elapsed > MAX_FRAME_TIME ? DEFAULT_FRAME_TIME : elapsed;
        state.lastFrame = now;
        state.inTicker = true;
        try {
            return wrapped();
        } finally {
            state.inTicker = false;
        }
    });

    wrap(DiceBox, "renderScene", function(wrapped) {
        const state = this[WRAPPED] ??= {};
        const { diceScene, outlinePass } = this;
        if (!diceScene?.scene) return wrapped();

        if (outlinePass?.selectedObjects.length) {
            outlinePass.selectedObjects = outlinePass.selectedObjects.filter(mesh => isInScene(mesh, diceScene.scene));
        }

        const now = performance.now();
        if (state.inTicker) {
            const watcher = watcherOf(diceScene);
            watcher.scan(diceScene);
            if (!watcher.dirty && !watcher.selfAnimated && (now - (state.lastRender ?? 0) < IDLE_RENDER_INTERVAL)
                && !isBoardAnimated(this)) {
                watcher.scanned = false;
                return;
            }
        }
        state.lastRender = now;
        return wrapped();
    });
}

/**
 * @param {object} object
 * @param {object} scene
 * @returns {boolean}
 */
function isInScene(object, scene) {
    while (object.parent) object = object.parent;
    return object === scene;
}

/**
 * Shadow quality: the setting was only read when the board was built.
 * @param {object} DiceBox   Prototype.
 */
function patchShadowQuality(DiceBox) {
    wrap(DiceBox, "update", async function(wrapped, ...args) {
        const result = await wrapped(...args);
        const shadow = this.light?.shadow;
        const size = SHADOW_SIZES[this.dicefactory.shadowQuality];
        if (!shadow || !size || (shadow.mapSize.width === size)) return result;
        shadow.mapSize.set(size, size);
        shadow.map?.dispose();
        shadow.map = null;
        this.renderScene();
        return result;
    });
}

/* -------------------------------------------- */
/*  Physics                                     */
/* -------------------------------------------- */

/**
 * @param {ArrayBuffer} a
 * @param {ArrayBuffer} b
 * @returns {boolean}
 */
function isSameBuffer(a, b) {
    if (a?.byteLength !== b?.byteLength) return false;
    const x = new Uint32Array(a);
    const y = new Uint32Array(b);
    for (let i = 0; i < x.length; i++) {
        if (x[i] !== y[i]) return false;
    }
    return true;
}

/**
 * The physics worker. Its code can't be patched, the calls to it can:
 *
 * - `playStep` (live physics of dice on the table): DSN passes the time since its last full 1/60 s step on every
 *   frame, so leftover time counts again and again and dice moved 1.5 (60 Hz) to 3 times (240 Hz) too fast. The real
 *   time since the last step is passed instead.
 * - Its sleep check includes the table and the walls, which never sleep, so it simulated forever. Once no die has
 *   moved for a while, steps stop until another call changes something.
 * - While a step is still being computed no second one is sent; its time is added to the next.
 * - `createShape` is sent and awaited for every die. The same shape in the same size is sent once.
 * @param {object} worker   WebworkerPromise
 */
function patchWorker(worker) {
    const shapes = new Map();
    let lastStep = null;
    let lastResult = null;
    let pending = false;
    let quiet = 0;
    let changes = 0;

    const step = (wrapped, operation, data, ...rest) => {
        if (pending || (quiet >= QUIET_TIME)) return Promise.resolve(null);
        const now = performance.now();
        let time = lastStep === null ? DEFAULT_FRAME_TIME : (now - lastStep) / 1000;
        if (time > MAX_FRAME_TIME) time = DEFAULT_FRAME_TIME;
        lastStep = now;
        pending = true;
        const changesBefore = changes;
        return wrapped(operation, { ...data, time_diff: time }, ...rest).then(result => {
            if (changesBefore === changes) {
                const isSame = result?.ids && lastResult && (result.ids.length === lastResult.ids.length)
                    && result.ids.every((id, i) => id === lastResult.ids[i])
                    && isSameBuffer(result.positionsBuffers, lastResult.positionsBuffers)
                    && isSameBuffer(result.quaternionsBuffers, lastResult.quaternionsBuffers);
                quiet = isSame ? quiet + time : 0;
                lastResult = result?.ids ? result : null;
            }
            return result;
        }).finally(() => pending = false);
    };

    const createShape = (wrapped, operation, data, ...rest) => {
        const known = shapes.get(data.name);
        const definition = JSON.stringify(data.definition);
        if (known && (known.radius === data.radius) && (known.definition === definition)) return known.promise;
        const promise = wrapped(operation, data, ...rest);
        const entry = { radius: data.radius, definition, promise };
        shapes.set(data.name, entry);
        promise.catch(() => {
            if (shapes.get(data.name) === entry) shapes.delete(data.name);
        });
        return promise;
    };

    wrap(worker, "exec", (wrapped, operation, ...args) => {
        if (operation === "playStep") return step(wrapped, operation, ...args);
        if (operation === "createShape") return createShape(wrapped, operation, ...args);
        if (!READ_ONLY_OPERATIONS.has(operation)) {
            if (quiet >= QUIET_TIME) lastStep = null;
            quiet = 0;
            lastResult = null;
            changes++;
        }
        return wrapped(operation, ...args);
    });
}

/**
 * Dice held by you or other players spin with the same wrong time as `playStep` (see above).
 * @param {object} box
 */
function patchHeldDiceSpeed(box) {
    wrap(classOf(box.inputHandler), "updatePreRoll", wrapped => wrapped(frameTime));
    wrap(classOf(box.persistentDiceManager), "updateRemoteAnimations", wrapped => wrapped(frameTime));
}

/* -------------------------------------------- */
/*  Throws                                      */
/* -------------------------------------------- */

/**
 * Blocked rolls: an error while a throw is prepared left `rolling` set. Every later throw then returned without
 * calling back, so animations stopped and their chat messages stayed hidden. The throw is now taken back; DSN's queue
 * catches the rethrown error and shows the result without dice.
 * @param {object} DiceBox   Prototype.
 */
function patchThrowRecovery(DiceBox) {
    wrap(DiceBox, "startUnifiedBatch", async function(wrapped, throws, persistentThrow, callback) {
        const heldDice = persistentThrow?.heldDice ?? [];

        // Outline effects of their previous throw
        if (heldDice.length && this.outlinePass?.selectedObjects.length) {
            this.outlinePass.selectedObjects = this.outlinePass.selectedObjects
                .filter(mesh => this._highlightedSelectionMeshes.has(mesh) || !heldDice.includes(mesh));
        }

        try {
            return await wrapped(throws, persistentThrow, callback);
        } catch (err) {
            this.throwEngine.rolling = false;
            this._preparingThrow = false;
            for (const mesh of heldDice) {
                delete mesh.userData.pendingReplay;
                this.persistentDiceManager._forwardPendingBind(mesh);
            }
            const ghosts = this.throwEngine._ghostifiedIds;
            try {
                if (ghosts?.length) {
                    await this.physicsWorker.exec("setCollisionResponse", { ids: ghosts, enabled: true });
                    this.throwEngine._ghostifiedIds = [];
                }
                await this.clearAll();
            } catch (cleanupError) {
                console.error(`${MODULE_ID} | Could not clear the dice of a failed throw:`, cleanupError);
            }
            throw err;
        }
    });
}

/**
 * First throw of a die: DSN started the throw's clock and only then compiled the die's shaders and uploaded its
 * textures, so the picture froze and the dice jumped ahead. The engine's part of the start ends right before the clock
 * starts (`DiceBox#startUnifiedBatch`), so the dice are prepared there.
 * @param {object} dice3d
 */
function patchThrowStart(dice3d) {
    wrap(classOf(dice3d.box.throwEngine), "startUnifiedBatch", async function(wrapped, ...args) {
        const result = await wrapped(...args);
        const { box } = dice3d;
        if (!this.rolling || (box?.throwEngine !== this)) return result;
        try {
            await prepareThrow(box, () => dice3d.box === box);
        } catch (err) {
            console.warn(`${MODULE_ID} | Could not prepare dice before their throw:`, err);
        }
        return result;
    });
}

/**
 * Effects on persistent dice: their list is deleted when they start, so remember to keep rendering for a while.
 * @param {object} box
 */
function patchPersistentEffects(box) {
    wrap(classOf(box.throwEngine), "handlePersistentThrowCompletion", function(wrapped) {
        if (this.persistentDiceList.some(mesh => mesh.persistentThrow && mesh.specialEffects?.length)) {
            const state = this.sfxContext[WRAPPED] ??= {};
            state.effectsUntil = performance.now() + PERSISTENT_SFX_TIME;
        }
        return wrapped();
    });
}

/**
 * Collision sounds of dragged dice: the worker sends `type` and `material`, the sound manager reads `diceType` and
 * `diceMaterial`, so every die sounded like plastic.
 * @param {object} box
 */
function patchCollisionSounds(box) {
    wrap(classOf(box.soundManager), "eventCollide", (wrapped, data) => wrapped({
        ...data,
        diceType: data.diceType ?? data.type,
        diceMaterial: data.diceMaterial ?? data.material
    }));
}

/**
 * Hide timer: every finished roll starts one, but only the last one was remembered, so an older timer could hide the
 * dice of a newer roll too early.
 * @param {object} Dice3D   Prototype.
 */
function patchHideTimer(Dice3D) {
    wrap(Dice3D, "_afterShow", function(wrapped) {
        clearTimeout(this.timeoutHandle);
        return wrapped();
    });
}

/* -------------------------------------------- */
/*  Fading                                      */
/* -------------------------------------------- */

/**
 * Copy a die's material, sharing its textures. `Material#clone` turns `userData` into JSON, which breaks the textures
 * and uniforms DSN keeps there, and doesn't copy the shader callbacks.
 * @param {object} material
 * @returns {object}
 */
function cloneMaterial(material) {
    const { userData } = material;
    let clone;
    material.userData = {};
    try {
        clone = material.clone();
    } finally {
        material.userData = userData;
    }
    clone.userData = { ...userData };
    clone.onBeforeCompile = material.onBeforeCompile;
    clone.customProgramCacheKey = material.customProgramCacheKey;
    return clone;
}

/**
 * Fading: dice of the same look share one material, so fading out one persistent die faded them all. It gets its own
 * copy first. Several fading dice with one material also remembered its half-faded state as the original one.
 * @param {object} DiceBox   Prototype.
 */
function patchFading(DiceBox) {
    wrap(DiceBox, "_startMeshFade", function(wrapped, mesh, ...args) {
        if (mesh.userData?.persistent) {
            const clones = new Map();
            const replace = material => {
                // Animated materials are driven by a mixer bound to the original
                if (!material || material.mixer) return material;
                if (!clones.has(material)) clones.set(material, cloneMaterial(material));
                return clones.get(material);
            };
            (mesh.parent ?? mesh).traverse(object => {
                if (!object.material) return;
                object.material = Array.isArray(object.material) ? object.material.map(replace) : replace(object.material);
            });
        }

        const earlier = new Map();
        for (const entry of this.fadingDice) {
            for (const original of entry.originals) {
                if (!earlier.has(original.material)) earlier.set(original.material, original);
            }
        }
        const result = wrapped(mesh, ...args);
        for (const original of this.fadingDice.at(-1)?.originals ?? []) {
            const first = earlier.get(original.material);
            if (!first) continue;
            original.transparent = first.transparent;
            original.opacity = first.opacity;
        }
        return result;
    });
}

/* -------------------------------------------- */
/*  Loading                                     */
/* -------------------------------------------- */

/** @type {Map<string, Promise<boolean>>} Image path → whether it loads */
const imageChecks = new Map();

/**
 * @param {string} src
 * @returns {Promise<boolean>}
 */
function canLoadImage(src) {
    let check = imageChecks.get(src);
    if (!check) {
        check = new Promise(resolve => {
            const image = new Image();
            image.crossOrigin = "Anonymous";
            image.onload = () => resolve(true);
            image.onerror = () => {
                // Try again next time, the file may be there by then
                imageChecks.delete(src);
                resolve(false);
            };
            image.src = src;
        });
        imageChecks.set(src, check);
    }
    return check;
}

/**
 * Missing dice textures: `loadTextures` has no error handling, so one missing image meant its callback never ran.
 * During startup that left all dice unloaded. Images outside DSN's own atlases are checked first; a texture whose
 * image is missing is left out.
 * @param {object} DiceColors   The class itself (its methods are static).
 */
function patchMissingTextures(DiceColors) {
    wrap(DiceColors, "loadTextures", async (wrapped, sources, callback) => {
        const usable = {};
        await Promise.all(Object.entries(sources).map(async ([key, texture]) => {
            let entry = texture;
            if (!texture.atlas) {
                const [source, bump] = await Promise.all([texture.source, texture.bump]
                    .map(src => src ? canLoadImage(src) : true));
                if (!source) {
                    console.warn(`${MODULE_ID} | Dice So Nice texture "${key}" left out, its image is missing: ${texture.source}`);
                    return;
                }
                if (!bump) entry = { ...texture, bump: "" };
            }
            usable[key] = entry;
        }));
        return wrapped(usable, callback);
    });
}

/**
 * Give a preset whose files are missing its values as plain text.
 * @param {object} preset
 * @param {Error} err
 */
function useTextFaces(preset, err) {
    console.warn(`${MODULE_ID} | Dice So Nice: files of the "${preset.system}" ${preset.type} are missing, it is shown with plain numbers:`, err);
    preset.modelFile = null;
    preset.model = null;
    preset.bumps = [];
    preset.emissiveMaps = [];
    preset.registerFaces({ labels: preset.values.map(String) });
    preset.modelLoaded = true;
}

/**
 * Missing dice files: a missing 3D model left its promise pending forever (no error callback), a missing face image
 * rejected it for good. Either stopped startup before persistent dice were restored, and any throw with that die.
 * @param {object} DicePreset   Prototype.
 */
function patchMissingDiceFiles(DicePreset) {
    wrap(DicePreset, "loadModel", function(wrapped, loader, ...args) {
        if (this.modelLoaded || (this.modelLoading !== false)) return wrapped(loader, ...args);
        let fail;
        const failed = new Promise(resolve => fail = resolve);
        const reportingLoader = {
            load: (url, onLoad, onProgress, onError) => loader.load(url, onLoad, onProgress, err => {
                onError?.(err);
                fail(err);
            })
        };
        const loading = wrapped(reportingLoader, ...args);
        this.modelLoading = Promise.race([loading, failed.then(err => useTextFaces(this, err))]);
        return this.modelLoading;
    });

    wrap(DicePreset, "loadTextures", function(wrapped, ...args) {
        if (this.modelLoaded || (this.modelLoading !== false)) return wrapped(...args);
        const loading = wrapped(...args);
        if (!loading?.catch) return loading;
        this.modelLoading = loading.catch(err => useTextFaces(this, err));
        return this.modelLoading;
    });
}

/**
 * Normal maps of new dice looks took up to 150 ms each on the main thread (see dice-so-nice-normal-map.js).
 * @param {object} DiceFactory   Prototype.
 */
function patchNormalMaps(DiceFactory) {
    wrap(DiceFactory, "heightCanvasToNormalCanvas", function(wrapped, canvas, strength = this.normalMapStrength) {
        return heightToNormalCanvas(canvas, strength);
    });
}

/* -------------------------------------------- */
/*  Window resize                               */
/* -------------------------------------------- */

/** @returns {string} The window size the board is built for. */
const windowSize = () => `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}`;

/**
 * Remember where persistent dice lie, and everything about guest dice (those of a pending interactive throw, which
 * DSN doesn't save).
 * @param {object} box
 * @returns {{ positions: Map<string, {x: number, y: number}>, guests: object[] }}
 */
function snapshotPersistentDice(box) {
    const positions = new Map();
    const guests = [];
    for (const { parent, notation, userData } of box.persistentDiceList) {
        const position = box.toPositionPct(parent.position.x, parent.position.z);
        positions.set(userData.persistentId, position);
        if (!userData.guest) continue;
        guests.push({
            type: notation.type,
            position,
            options: {
                ownerUserId: userData.ownerUserId,
                remotePersistentId: userData.persistentId,
                linkGroupId: userData.linkGroupId,
                linkGroupSecondary: userData.linkGroupSecondary,
                digitPlace: userData.digitPlace ?? null,
                role: notation.role,
                guest: { pendingId: userData.guestPendingId, reservedForUserId: userData.reservedForUserId }
            }
        });
    }
    return { positions, guests };
}

/**
 * Put the persistent dice back on a rebuilt board, where they were.
 * @param {object} dice3d
 * @param {ReturnType<typeof snapshotPersistentDice>} snapshot
 */
async function restorePersistentDice(dice3d, { positions, guests }) {
    const { box, persistent } = dice3d;
    await box.ready;
    if (dice3d.box !== box) return;
    await persistent.restoreAll();
    for (const { type, position, options } of guests) {
        if (!dice3d.pendingThrows.isPending(options.guest.pendingId)) continue;
        await persistent.spawn(type, position, options, false);
    }
    if (dice3d.box !== box) return;

    const updates = [];
    for (const mesh of box.persistentDiceList) {
        const position = positions.get(mesh.userData.persistentId);
        if (!position || !mesh.parent || mesh.userData.constrained) continue;
        const { x, z } = box.fromPositionPct(position);
        mesh.parent.position.x = x;
        mesh.parent.position.z = z;
        updates.push({ id: mesh.id, position: { x, y: mesh.parent.position.y, z } });
    }
    if (updates.length) await box.physicsWorker.exec("setBodyPositions", { updates });
    dice3d.pendingThrows.refreshEligibility();
}

/**
 * Window resize: DSN rebuilds the whole board. Persistent dice were only restored at startup, so they disappeared; the
 * old physics worker kept running and the old WebGL context stayed around. Also skips the rebuild if the window is
 * back at the size the board was built for.
 * @param {object} Dice3D   Prototype.
 */
function patchResize(Dice3D) {
    wrap(Dice3D, "resizeAndRebuild", function(wrapped) {
        const oldBox = this.box;
        if (!oldBox?.initialized) return wrapped();
        if (this[WRAPPED]?.builtFor === windowSize()) return;

        const oldWorker = this.DiceFactory._physicsWorker;
        const oldRenderer = this.dice3dRenderers.board;
        const snapshot = snapshotPersistentDice(oldBox);
        const result = wrapped();
        if (this.box === oldBox) return result;

        // Calls the old board still makes would never return without their worker
        if (oldWorker) setTimeout(() => oldWorker.terminate(), OLD_WORKER_TIME);
        oldRenderer?.forceContextLoss();
        // Restoring them also prepares all dice for the new board (see patchPreloading)
        const restored = restorePersistentDice(this, snapshot);
        restored.catch(err => console.error(`${MODULE_ID} | Could not restore persistent dice after a resize:`, err));
        return result;
    });
}

/* -------------------------------------------- */
/*  Dice editor                                 */
/* -------------------------------------------- */

/**
 * Dice editor: every opening adds mouse listeners to the one canvas all previews share. The old ones kept running and
 * failed on their closed preview. They are now removed when a preview closes.
 * @param {object} DiceScene   Prototype.
 */
function patchEditorListeners(DiceScene) {
    const isEditor = scene => scene.config?.rendererCacheKey === "editor";

    wrap(DiceScene, "initialize", async function(wrapped) {
        const result = await wrapped();
        const canvas = isEditor(this) ? this.renderer?.domElement : null;
        if (!canvas || canvas[WRAPPED]) return result;
        const listeners = canvas[WRAPPED] = [];
        const { addEventListener } = canvas;
        canvas.addEventListener = function(...args) {
            listeners.push(args);
            return addEventListener.apply(this, args);
        };
        return result;
    });

    wrap(DiceScene, "clearScene", function(wrapped) {
        const canvas = isEditor(this) ? this.renderer?.domElement : null;
        for (const args of canvas?.[WRAPPED]?.splice(0) ?? []) canvas.removeEventListener(...args);
        return wrapped();
    });
}

/* -------------------------------------------- */
/*  Preloading                                  */
/* -------------------------------------------- */

/**
 * Prepare dice in the background when DSN has finished starting. Restoring persistent dice is its last step, also after a
 * resize; images and fonts are loaded by then.
 * @param {object} PersistentDice   Prototype.
 * @param {object} dice3d
 */
function patchPreloading(PersistentDice, dice3d) {
    wrap(PersistentDice, "restoreAll", async wrapped => {
        try {
            return await wrapped();
        } finally {
            preloadDice(dice3d, { withLibraryDice: true });
        }
    });
    watchDiceChanges();
}

/* -------------------------------------------- */
/*  Setup                                       */
/* -------------------------------------------- */

/**
 * Patch what exists as soon as the dice box is created. Runs again for every rebuilt box (a new worker each time;
 * prototypes are only patched once).
 * @param {object} dice3d
 */
function patchDiceBox(dice3d) {
    const { box, DiceFactory: factory } = dice3d;
    (dice3d[WRAPPED] ??= {}).builtFor = windowSize();

    attempt("missing textures", () => patchMissingTextures(dice3d.exports.DiceColors));
    attempt("missing dice files", () => {
        const preset = factory.systems.get("standard").dice.values().next().value;
        patchMissingDiceFiles(classOf(preset));
    });
    attempt("normal maps", () => patchNormalMaps(classOf(factory)));

    // 3D dice hidden: no board
    if (!box.diceScene) return;

    const DiceBox = classOf(box);
    const DiceScene = classOf(box.diceScene);
    attempt("dice editor", () => patchEditorListeners(DiceScene));
    attempt("scene rendering", () => patchSceneRendering(DiceScene));
    attempt("board rendering", () => patchBoardRendering(DiceBox));
    attempt("shadow quality", () => patchShadowQuality(DiceBox));
    attempt("throw recovery", () => patchThrowRecovery(DiceBox));
    attempt("fading", () => patchFading(DiceBox));
    attempt("collision sounds", () => patchCollisionSounds(box));
    attempt("physics worker", () => patchWorker(factory.physicsWorker));

    box.ready.then(() => {
        attempt("throw start", () => patchThrowStart(dice3d));
        attempt("held dice speed", () => patchHeldDiceSpeed(box));
        attempt("persistent dice effects", () => patchPersistentEffects(box));
    });
}

/**
 * Whether the installed Dice So Nice version is one these fixes were written for.
 * @returns {boolean}
 */
function isSupportedVersion() {
    const { version } = game.modules.get(DSN_ID);
    const { isNewerVersion } = foundry.utils;
    if (!isNewerVersion(SUPPORTED.min, version) && isNewerVersion(SUPPORTED.below, version)) return true;
    log(`Dice So Nice fixes are not applied: they are made for versions ${SUPPORTED.min} up to (not including) ${SUPPORTED.below}, installed is ${version}.`);
    return false;
}

/**
 * Wait for Dice So Nice to start. Called once from main.js during "setup" (Dice So Nice starts in "ready").
 */
export function initDiceSoNiceFixes() {
    if (!game.modules.get(DSN_ID)?.active) return;
    if (!isFeatureActive("enableDiceSoNiceFixes") || !isSupportedVersion()) return;

    Hooks.once("diceSoNiceInit", dice3d => {
        const Dice3D = classOf(dice3d);
        attempt("hide timer", () => patchHideTimer(Dice3D));
        attempt("window resize", () => patchResize(Dice3D));
        attempt("preloading", () => patchPreloading(classOf(dice3d.persistent), dice3d));
        attempt("dice box", () => wrap(Dice3D, "_buildDiceBox", function(wrapped) {
            const result = wrapped();
            attempt("dice box contents", () => patchDiceBox(this));
            return result;
        }));
    });
}
