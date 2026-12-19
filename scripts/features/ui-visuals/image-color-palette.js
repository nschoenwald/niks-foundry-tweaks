/**
 * Feature: Colors from Image
 * Description: A palette button next to the background color of a scene (or scene level) and next to a user's color
 * offers colors picked from the scene's background image or the user's avatar.
 *
 * The image is drawn into a small canvas and its pixels are sorted into coarse color bins. The offered colors are the
 * most common bins that differ clearly from the ones already offered. For maps the first color is the average of the
 * image's outer edge, which blends the map into the canvas around it.
 *
 * @introduced v14.41.0
 * @updated v14.47.1 (swatches show their color with Carolingian UI)
 */
import { MODULE_ID, getSetting } from "../../context.js";
import { getUnavailableWith } from "../../settings-registry.js";

/** Longest side of the canvas the image is sampled from. */
const SAMPLE_SIZE = 120;

/** Number of colors offered from the whole image. */
const COLOR_COUNT = 6;

/** The sheets with a color that fits an image: the fields' names in each form. */
const SHEETS = Object.freeze({
    SceneConfig: { color: "backgroundColor", image: "background.src", edge: true },
    LevelConfig: { color: "background.color", image: "background.src", edge: true },
    UserConfig: { color: "color", image: "avatar", edge: false }
});

/**
 * Load an image, or the first frame of a video.
 * @param {string} src
 * @returns {Promise<HTMLImageElement>}
 */
async function loadImage(src) {
    const { VideoHelper } = foundry.helpers.media;
    if (VideoHelper.hasVideoExtension(src)) {
        src = await game.video.createThumbnail(src, { width: SAMPLE_SIZE, height: SAMPLE_SIZE });
    }
    const image = new Image();
    image.crossOrigin = "anonymous"; // files on another host (S3) must allow reading their pixels
    image.src = src;
    await image.decode();
    return image;
}

/** @param {number[]} rgb  @returns {string} "#rrggbb" */
function toHex(rgb) {
    return `#${rgb.map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The colors of an image.
 * @param {HTMLImageElement} image
 * @param {boolean} withEdge  Offer the average color of the outer edge first.
 * @returns {{ color: string, edge: boolean }[]}
 */
function extractColors(image, withEdge) {
    const scale = Math.min(SAMPLE_SIZE / Math.max(image.naturalWidth, image.naturalHeight), 1);
    const width = Math.max(Math.round(image.naturalWidth * scale), 1);
    const height = Math.max(Math.round(image.naturalHeight * scale), 1);
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width, height });
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);

    const edge = [0, 0, 0, 0];
    const bins = new Map();
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue; // transparent
        const rgb = [data[i], data[i + 1], data[i + 2]];
        const key = ((rgb[0] >> 4) << 8) | ((rgb[1] >> 4) << 4) | (rgb[2] >> 4);
        let bin = bins.get(key);
        if (!bin) bins.set(key, bin = [0, 0, 0, 0]);
        const x = (i / 4) % width;
        const y = Math.floor(i / 4 / width);
        const onEdge = (x === 0) || (y === 0) || (x === width - 1) || (y === height - 1);
        for (const sums of onEdge ? [bin, edge] : [bin]) {
            for (let c = 0; c < 3; c++) sums[c] += rgb[c];
            sums[3]++;
        }
    }

    const average = ([r, g, b, count]) => [r / count, g / count, b / count];
    const candidates = Array.from(bins.values(), sums => ({ rgb: average(sums), weight: Math.sqrt(sums[3]) }));
    const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const picked = [];
    while ((picked.length < COLOR_COUNT) && candidates.length) {
        let best = null;
        let bestScore = 0;
        for (const candidate of candidates) {
            const nearest = picked.length ? Math.min(...picked.map(rgb => distance(rgb, candidate.rgb))) : 1;
            if (picked.length && (nearest < 24)) continue; // looks like one that's offered already
            const score = candidate.weight * nearest;
            if (score > bestScore) [best, bestScore] = [candidate, score];
        }
        if (!best) break;
        picked.push(best.rgb);
    }

    const colors = picked.map(rgb => ({ color: toHex(rgb), edge: false }));
    if (withEdge && edge[3]) colors.unshift({ color: toHex(average(edge)), edge: true });
    return colors;
}

/**
 * The palette row below the color field.
 * @param {{ color: string, edge: boolean }[]} colors
 * @param {HTMLElement} picker  The `<color-picker>` element.
 * @returns {HTMLElement}
 */
function buildPalette(colors, picker) {
    const palette = document.createElement("div");
    palette.className = "nft-image-palette";
    for (const { color, edge } of colors) {
        const swatch = document.createElement("button");
        swatch.type = "button";
        swatch.className = "nft-image-palette-swatch";
        swatch.classList.toggle("nft-edge", edge);
        swatch.style.setProperty("--nft-swatch", color);
        const label = edge ? game.i18n.format("NFT.ImagePalette.Edge", { color }) : color;
        swatch.ariaLabel = label;
        swatch.dataset.tooltipText = label;
        swatch.addEventListener("click", () => {
            picker.value = color; // the element reports the change to its form itself
            palette.remove();
        });
        palette.append(swatch);
    }
    return palette;
}

/**
 * @param {HTMLElement} element  The rendered sheet.
 * @param {{ color: string, image: string, edge: boolean }} fields
 */
function addButton(element, fields) {
    if (!getSetting("enableImageColorPalette") || getUnavailableWith("monksLittleDetails")?.isActive()) return;
    const picker = element.querySelector(`color-picker[name="${fields.color}"]`);
    const group = picker?.closest(".form-group");
    if (!group || picker.disabled || group.querySelector(".nft-image-palette-button")) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "nft-image-palette-button icon fa-solid fa-palette";
    button.ariaLabel = game.i18n.localize("NFT.ImagePalette.Button");
    button.dataset.tooltip = "";
    button.addEventListener("click", async () => {
        const open = group.querySelector(".nft-image-palette");
        if (open) {
            open.remove();
            return;
        }
        // The path in the form, which may not be saved yet
        const src = element.querySelector(`[name="${fields.image}"]`)?.value;
        if (!src) {
            ui.notifications.warn("NFT.ImagePalette.NoImage", { localize: true });
            return;
        }
        button.disabled = true;
        try {
            const colors = extractColors(await loadImage(src), fields.edge);
            if (button.isConnected && !group.querySelector(".nft-image-palette")) group.append(buildPalette(colors, picker));
        } catch (err) {
            console.warn(`${MODULE_ID} | Colors from Image: could not read "${src}"`, err);
            ui.notifications.warn("NFT.ImagePalette.Failed", { localize: true });
        } finally {
            button.disabled = false;
        }
    });
    picker.after(button);
}

export function initImageColorPalette() {
    for (const [name, fields] of Object.entries(SHEETS)) {
        Hooks.on(`render${name}`, (_app, element) => addButton(element, fields));
    }
}
