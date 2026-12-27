/**
 * Feature: Scene Thumbnail Editor
 * Description: "Adjust Thumbnail…" in the right-click menu of the scenes in the sidebar opens a window with the whole
 * scene, where the GM drags and zooms a frame around the part to use as the thumbnail.
 *
 * The picture of the scene comes from core's `Scene#createThumbnail`, asked for the whole scene at a larger size, so
 * it contains the same things as core's own thumbnail (level images and visible tiles). The frame is cut out of it
 * with a plain 2D canvas and saved in `Scene#thumb` as base64, which the server stores as a file, as it does for core.
 *
 * The frame is kept in a flag on the scene, so the window opens with it the next time. Core only creates a thumbnail
 * by itself for a scene without one, for a duplicate and with "Generate Thumbnail Image".
 *
 * @introduced v14.53.0
 */
import { MODULE_ID, log, isFeatureActive } from "../../context.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const FLAG = "thumbnailFrame";

/** Width divided by height, as in core's thumbnails (300 × 100) and the sidebar's entries. */
const ASPECT = 3;

/** Width of a saved thumbnail in px. Smaller frames aren't enlarged, but never get below core's 300 px. */
const MAX_OUTPUT_WIDTH = 600;
const MIN_OUTPUT_WIDTH = 300;

/** Longest side of the picture of the whole scene in px. */
const MAX_PICTURE_SIZE = 4096;

/** Steps of the zoom slider. */
const ZOOM_STEPS = 100;

/**
 * A frame, in fractions of the scene's width (x, width) and height (y). Its height follows from the width.
 * @typedef {{x: number, y: number, width: number}} ThumbnailFrame
 */

class SceneThumbnailEditor extends HandlebarsApplicationMixin(ApplicationV2) {
    /** @param {{scene: Scene}} options */
    constructor({ scene, ...options }) {
        super({ ...options, id: SceneThumbnailEditor.getId(scene) });
        this.#scene = scene;
        const { width, height } = scene.dimensions.sceneRect;
        this.#sceneSize = { width, height };
        const saved = scene.getFlag(MODULE_ID, FLAG);
        this.#levelId = (scene.levels.get(saved?.level) ?? scene.levels.get(scene._view) ?? scene.initialLevel).id;
        const valid = ["x", "y", "width"].every(key => Number.isFinite(saved?.[key]));
        this.#frame = valid ? { x: saved.x, y: saved.y, width: saved.width } : this.#defaultFrame();
    }

    static DEFAULT_OPTIONS = {
        classes: ["nft-thumbnail-editor"],
        window: { icon: "fa-solid fa-crop-simple", contentClasses: ["standard-form"] },
        position: { width: 640, height: "auto" },
        actions: {
            resetFrame: SceneThumbnailEditor.#onReset,
            saveThumbnail: SceneThumbnailEditor.#onSave
        }
    };

    static PARTS = {
        main: { template: "modules/niks-foundry-tweaks/templates/scene-thumbnail-editor.hbs" }
    };

    /** @param {Scene} scene  @returns {string} */
    static getId(scene) {
        return `nft-thumbnail-editor-${scene.id}`;
    }

    /** @type {Scene} */
    #scene;

    /** @type {{width: number, height: number}} */
    #sceneSize;

    /** @type {string} */
    #levelId;

    /** @type {ThumbnailFrame} */
    #frame;

    /** The picture of the whole scene, once it is ready. @type {HTMLImageElement|null} */
    #picture = null;

    /** Counts the requested pictures, so an outdated one is dropped. */
    #request = 0;

    /** Position of the pointer inside the frame while dragging. @type {{x: number, y: number}|null} */
    #grab = null;

    /** @override */
    get title() {
        return game.i18n.format("NFT.ThumbnailEditor.Title", { name: this.#scene.name });
    }

    /* -------------------------------------------- */
    /*  Frame                                       */
    /* -------------------------------------------- */

    /** Widest frame that fits into the scene. */
    get #maxWidth() {
        return Math.min(1, (ASPECT * this.#sceneSize.height) / this.#sceneSize.width);
    }

    /** Narrowest frame: one that still has enough pixels for a thumbnail. */
    get #minWidth() {
        const pixels = this.#picture?.naturalWidth ?? MAX_PICTURE_SIZE;
        return Math.min(this.#maxWidth, MIN_OUTPUT_WIDTH / pixels);
    }

    /** @param {number} width  @returns {number} The height that belongs to a width. */
    #heightOf(width) {
        return (width * this.#sceneSize.width) / (ASPECT * this.#sceneSize.height);
    }

    /** The part core's own thumbnail shows: as large as possible, in the middle. @returns {ThumbnailFrame} */
    #defaultFrame() {
        const width = this.#maxWidth;
        return { x: (1 - width) / 2, y: (1 - this.#heightOf(width)) / 2, width };
    }

    /** Move the frame, keeping it inside the scene. */
    #moveTo(x, y) {
        const { width } = this.#frame;
        this.#frame.x = Math.clamp(x, 0, Math.max(1 - width, 0));
        this.#frame.y = Math.clamp(y, 0, Math.max(1 - this.#heightOf(width), 0));
        this.#showFrame();
    }

    /** Change the frame's size around its center. */
    #resizeTo(newWidth) {
        const { x, y, width } = this.#frame;
        const centerX = x + (width / 2);
        const centerY = y + (this.#heightOf(width) / 2);
        const next = this.#frame.width = Math.clamp(newWidth, this.#minWidth, this.#maxWidth);
        this.#moveTo(centerX - (next / 2), centerY - (this.#heightOf(next) / 2));
    }

    /* -------------------------------------------- */
    /*  Rendering                                   */
    /* -------------------------------------------- */

    /** @override */
    async _prepareContext() {
        const levels = this.#scene.levels.contents
            .sort((a, b) => a.sort - b.sort)
            .map(({ id, name }) => ({ id, name, selected: id === this.#levelId }));
        return {
            ...this.#sceneSize,
            levels: levels.length > 1 ? levels : null,
            zoomSteps: ZOOM_STEPS,
            previewWidth: MAX_OUTPUT_WIDTH,
            previewHeight: MAX_OUTPUT_WIDTH / ASPECT
        };
    }

    /** @inheritDoc */
    async _onRender(context, options) {
        await super._onRender(context, options);
        const stage = this.element.querySelector(".nft-thumbnail-stage");
        stage.addEventListener("pointerdown", event => this.#onPointerDown(event, stage));
        stage.addEventListener("pointermove", event => this.#onPointerMove(event, stage));
        for (const type of ["pointerup", "pointercancel"]) stage.addEventListener(type, () => { this.#grab = null; });
        stage.addEventListener("wheel", event => this.#onWheel(event), { passive: false });
        stage.addEventListener("keydown", event => this.#onKeyDown(event));

        const zoom = this.element.querySelector("[name=zoom]");
        zoom.addEventListener("input", () => this.#resizeTo(this.#widthAt(zoom.valueAsNumber / ZOOM_STEPS)));
        this.element.querySelector("[name=level]")?.addEventListener("change", event => {
            this.#levelId = event.currentTarget.value;
            this.loadPicture();
        });

        this.#showPicture();
    }

    /** @inheritDoc */
    _onClose(options) {
        super._onClose(options);
        this.#request++;
        this.#picture = null;
    }

    /**
     * Create the picture of the whole scene and show it. Called after the first render has finished, because an
     * application can't be closed (on an error) while it renders.
     */
    async loadPicture() {
        const request = ++this.#request;
        this.#picture = null;
        this.#showPicture();
        try {
            const { width, height } = this.#sceneSize;
            const scale = Math.min(MAX_PICTURE_SIZE / Math.max(width, height), 1);
            const { thumb } = await this.#scene.createThumbnail({
                level: this.#levelId,
                width: Math.max(Math.round(width * scale), 1),
                height: Math.max(Math.round(height * scale), 1),
                quality: 0.92
            });
            const picture = new Image();
            picture.src = thumb;
            await picture.decode();
            if (request !== this.#request) return;
            this.#picture = picture;
            this.#showPicture();
        }
        catch (error) {
            if (request !== this.#request) return;
            log("Could not create the picture of the scene", error);
            ui.notifications.error(error.message);
            this.close();
        }
    }

    /** Show the picture, or that it is being created. */
    #showPicture() {
        const stage = this.element.querySelector(".nft-thumbnail-stage");
        const ready = !!this.#picture;
        stage.classList.toggle("loading", !ready);
        stage.querySelector("img")?.remove();
        if (ready) {
            this.#picture.alt = "";
            this.#picture.draggable = false;
            stage.prepend(this.#picture);
        }
        this.element.querySelector("[name=zoom]").disabled = !ready || (this.#minWidth >= this.#maxWidth);
        this.element.querySelector("[data-action=saveThumbnail]").disabled = !ready;
        // The scene may have changed its size since the frame was saved
        if (ready) this.#resizeTo(this.#frame.width);
        else this.#showFrame();
    }

    /** Show the frame's place, the zoom and the preview. */
    #showFrame() {
        const { x, y, width } = this.#frame;
        const { style } = this.element.querySelector(".nft-thumbnail-frame");
        style.left = `${x * 100}%`;
        style.top = `${y * 100}%`;
        style.width = `${width * 100}%`;
        style.height = `${this.#heightOf(width) * 100}%`;
        this.element.querySelector("[name=zoom]").value = Math.round(this.#zoomOf(width) * ZOOM_STEPS);
        this.#draw(this.element.querySelector(".nft-thumbnail-preview"));
    }

    /** Draw the framed part of the picture into a canvas, filling it. */
    #draw(canvas) {
        const context = canvas.getContext("2d");
        context.clearRect(0, 0, canvas.width, canvas.height);
        if (!this.#picture) return;
        const { naturalWidth, naturalHeight } = this.#picture;
        const { x, y, width } = this.#frame;
        context.imageSmoothingQuality = "high";
        context.drawImage(
            this.#picture,
            x * naturalWidth, y * naturalHeight, width * naturalWidth, this.#heightOf(width) * naturalHeight,
            0, 0, canvas.width, canvas.height
        );
    }

    /* -------------------------------------------- */
    /*  Zoom (0 = widest frame, 1 = narrowest)      */
    /* -------------------------------------------- */

    /** Even steps of the slider change the size by the same factor. */
    #widthAt(zoom) {
        return this.#maxWidth * ((this.#minWidth / this.#maxWidth) ** zoom);
    }

    #zoomOf(width) {
        const range = Math.log(this.#minWidth / this.#maxWidth);
        return range ? Math.log(width / this.#maxWidth) / range : 0;
    }

    /* -------------------------------------------- */
    /*  Input                                       */
    /* -------------------------------------------- */

    /** @returns {{x: number, y: number}} The pointer's place in the scene, in fractions. */
    #locate(event, stage) {
        const { left, top, width, height } = stage.getBoundingClientRect();
        return { x: (event.clientX - left) / width, y: (event.clientY - top) / height };
    }

    #onPointerDown(event, stage) {
        if ((event.button !== 0) || !this.#picture) return;
        const point = this.#locate(event, stage);
        const { x, y, width } = this.#frame;
        const height = this.#heightOf(width);
        const inside = (point.x >= x) && (point.x <= x + width) && (point.y >= y) && (point.y <= y + height);
        // Outside of the frame, the frame jumps to the pointer
        this.#grab = inside ? { x: point.x - x, y: point.y - y } : { x: width / 2, y: height / 2 };
        stage.setPointerCapture(event.pointerId);
        this.#moveTo(point.x - this.#grab.x, point.y - this.#grab.y);
    }

    #onPointerMove(event, stage) {
        if (!this.#grab) return;
        const point = this.#locate(event, stage);
        this.#moveTo(point.x - this.#grab.x, point.y - this.#grab.y);
    }

    #onWheel(event) {
        event.preventDefault();
        event.stopPropagation(); // not the canvas behind the window
        if (!this.#picture || !event.deltaY) return;
        const lines = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 33;
        const delta = Math.clamp(event.deltaY * lines, -100, 100);
        this.#resizeTo(this.#frame.width * Math.exp(delta * 0.0015));
    }

    #onKeyDown(event) {
        if (!this.#picture || event.ctrlKey || event.metaKey || event.altKey) return;
        const { x, y, width } = this.#frame;
        const step = width * (event.shiftKey ? 0.1 : 0.02);
        const stepY = (step * this.#sceneSize.width) / this.#sceneSize.height;
        switch (event.key) {
            case "ArrowLeft": this.#moveTo(x - step, y); break;
            case "ArrowRight": this.#moveTo(x + step, y); break;
            case "ArrowUp": this.#moveTo(x, y - stepY); break;
            case "ArrowDown": this.#moveTo(x, y + stepY); break;
            case "+": this.#resizeTo(width / 1.1); break;
            case "-": this.#resizeTo(width * 1.1); break;
            default: return;
        }
        event.preventDefault();
        event.stopPropagation(); // Foundry would move tokens or the canvas
    }

    /** @this {SceneThumbnailEditor} */
    static #onReset() {
        this.#frame = this.#defaultFrame();
        this.#showFrame();
    }

    /** @this {SceneThumbnailEditor} */
    static async #onSave(_event, button) {
        if (!this.#picture) return;
        button.disabled = true;
        try {
            const pixels = Math.round(this.#frame.width * this.#picture.naturalWidth);
            const canvas = document.createElement("canvas");
            canvas.width = Math.clamp(pixels, MIN_OUTPUT_WIDTH, MAX_OUTPUT_WIDTH);
            canvas.height = Math.round(canvas.width / ASPECT);
            this.#draw(canvas);
            const thumb = await foundry.helpers.media.ImageHelper.canvasToBase64(canvas, "image/webp", 0.85);
            const frame = { ...this.#frame, level: this.#levelId };
            // Without a diff, as core does: the file's path stays the same
            await this.#scene.update({ thumb, [`flags.${MODULE_ID}.${FLAG}`]: frame }, { diff: false });
            await this.close();
        }
        catch (error) {
            log("Could not save the thumbnail", error);
            ui.notifications.error(error.message);
            button.disabled = false;
        }
    }
}

/* -------------------------------------------- */

/** @param {string} sceneId */
async function openEditor(sceneId) {
    const scene = game.scenes.get(sceneId);
    if (!scene) return;
    const open = foundry.applications.instances.get(SceneThumbnailEditor.getId(scene));
    if (open) return open.bringToFront();
    const editor = new SceneThumbnailEditor({ scene });
    await editor.render({ force: true });
    if (editor.rendered) await editor.loadPicture();
}

/**
 * Also called for the navigation bar and for compendiums, which don't get the entry.
 * @param {ApplicationV2} app
 * @param {ContextMenuEntry[]} menuItems
 */
function addEntry(app, menuItems) {
    if (app.collection !== game.scenes) return;
    const index = menuItems.findIndex(item => item.label === "SCENE.GenerateThumb");
    menuItems.splice(index < 0 ? menuItems.length : index + 1, 0, {
        label: "NFT.ThumbnailEditor.Menu",
        icon: "fa-solid fa-crop-simple",
        visible: () => game.user.isGM && isFeatureActive("enableSceneThumbnailEditor")
            && !game.settings.get("core", "noCanvas") && game.user.can("FILES_UPLOAD"),
        onClick: (_event, li) => openEditor(li.dataset.entryId)
    });
}

export function initSceneThumbnailEditor() {
    Hooks.on("getSceneContextOptions", addEntry);
}
