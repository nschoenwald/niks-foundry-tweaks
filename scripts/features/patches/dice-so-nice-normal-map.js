/**
 * Helper of the Dice So Nice patch (dice-so-nice.js): height canvas → normal map canvas.
 *
 * Same result as Dice So Nice's own version (three 1-2-1 blur passes, then Sobel), which takes about 140 ms for a
 * d20's 2048² texture on the main thread. Faster because:
 * - it works in small tiles that stay in the CPU cache, and tiles of a single height (the unused part, empty space
 *   between the numbers) are filled with the flat normal right away,
 * - the three horizontal passes are one 7-tap filter (1 6 15 20 15 6 1).
 *
 * The first two vertical passes of the original overwrite the rows they read from, so each row also contains the
 * blurred row above it. That is kept, as it is part of how the dice look. The influence of a row shrinks to a quarter
 * with every row below it, so a few rows above a tile are enough (PAD_TOP).
 *
 * @introduced v14.48.0
 */

const TILE = 64;
/** Pixels needed left, right and below a tile: 3 for the blur, 1 for Sobel. */
const PAD = 4;
const PAD_TOP = 14;
/** The encoded normal (0, 0, 1) as RGBA bytes 128, 128, 255, 255 (little endian). */
const FLAT = 0xFFFF8080;

/** Row length of the tile buffers. */
const STRIDE = TILE + (2 * PAD);
const line = new Float64Array(STRIDE);
const passes = new Float64Array(STRIDE * (TILE + PAD + PAD_TOP));
const blurred = new Float64Array(passes.length);

/**
 * Whether a block of the source has one color only.
 * @param {Uint32Array} source
 * @param {number} w
 * @param {number} left
 * @param {number} right
 * @param {number} top
 * @param {number} bottom
 * @returns {boolean}
 */
function isUniform(source, w, left, right, top, bottom) {
    const first = source[(top * w) + left];
    for (let y = top; y < bottom; y++) {
        for (let i = (y * w) + left, end = (y * w) + right; i < end; i++) {
            if (source[i] !== first) return false;
        }
    }
    return true;
}

/**
 * Compute normals from RGBA pixels whose red channel is the height.
 * @param {Uint8ClampedArray} data     Source pixels (4 bytes each).
 * @param {Uint8ClampedArray} out      Target pixels, same size.
 * @param {number} w
 * @param {number} h
 * @param {number} strength
 */
export function computeNormals(data, out, w, h, strength) {
    const source = new Uint32Array(data.buffer, data.byteOffset, w * h);
    new Uint32Array(out.buffer, out.byteOffset, w * h).fill(FLAT);

    // Heights of 0–255, horizontal weights adding up to 64
    const scale = strength / (255 * 64);

    for (let y0 = 0; y0 < h; y0 += TILE) {
        const y1 = Math.min(y0 + TILE, h);
        const top = Math.max(y0 - PAD_TOP, 0);
        const bottom = Math.min(y1 + PAD, h);
        const rows = bottom - top;
        const lastRow = (rows - 1) * STRIDE;

        for (let x0 = 0; x0 < w; x0 += TILE) {
            const x1 = Math.min(x0 + TILE, w);
            if (isUniform(source, w, Math.max(x0 - PAD, 0), Math.min(x1 + PAD, w), top, bottom)) continue;
            const width = (x1 - x0) + (2 * PAD);

            // Horizontal passes. Mirrored at the texture's edges, the same as repeating the edge pixel in each pass.
            for (let j = 0; j < rows; j++) {
                const y = (top + j) * w;
                for (let i = 0; i < width; i++) {
                    let x = x0 - PAD + i;
                    if (x < 0) x = Math.min(-1 - x, w - 1);
                    else if (x >= w) x = Math.max((2 * w) - 1 - x, 0);
                    line[i] = data[(y + x) * 4];
                }
                for (let i = 3, k = (j * STRIDE) + 3; i < width - 3; i++, k++) {
                    passes[k] = line[i - 3] + line[i + 3] + (6 * (line[i - 2] + line[i + 2]))
                        + (15 * (line[i - 1] + line[i + 1])) + (20 * line[i]);
                }
            }

            // Vertical passes: two in place, one into the second buffer
            for (let pass = 0; pass < 3; pass++) {
                const target = pass === 2 ? blurred : passes;
                for (let row = 0; row <= lastRow; row += STRIDE) {
                    const up = row > 0 ? STRIDE : 0;
                    const down = row < lastRow ? STRIDE : 0;
                    for (let k = row + 3, end = row + width - 3; k < end; k++) {
                        target[k] = (passes[k - up] + (2 * passes[k]) + passes[k + down]) * 0.25;
                    }
                }
            }

            for (let y = y0; y < y1; y++) {
                const row = (y - top) * STRIDE;
                const up = y > 0 ? STRIDE : 0;
                const down = y < h - 1 ? STRIDE : 0;
                let o = ((y * w) + x0) * 4;
                for (let k = row + PAD, end = row + width - PAD; k < end; k++, o += 4) {
                    const t = k - up;
                    const b = k + down;
                    const tl = blurred[t - 1], tr = blurred[t + 1], bl = blurred[b - 1], br = blurred[b + 1];
                    const nx = ((tl + (2 * blurred[k - 1]) + bl) - (tr + (2 * blurred[k + 1]) + br)) * scale;
                    const ny = ((tl + (2 * blurred[t]) + tr) - (bl + (2 * blurred[b]) + br)) * scale;
                    const half = 127.5 / Math.sqrt((nx * nx) + (ny * ny) + 1);
                    out[o] = (nx * half) + 127.5;
                    out[o + 1] = (ny * half) + 127.5;
                    out[o + 2] = half + 127.5;
                }
            }
        }
    }
}

/**
 * @param {HTMLCanvasElement} canvas   Height map (red channel).
 * @param {number} strength
 * @returns {HTMLCanvasElement}
 */
export function heightToNormalCanvas(canvas, strength) {
    const { width, height } = canvas;
    const source = canvas.getContext("2d").getImageData(0, 0, width, height);
    const target = document.createElement("canvas");
    target.width = width;
    target.height = height;
    const context = target.getContext("2d");
    const image = context.createImageData(width, height);
    computeNormals(source.data, image.data, width, height, strength);
    context.putImageData(image, 0, 0);
    return target;
}
