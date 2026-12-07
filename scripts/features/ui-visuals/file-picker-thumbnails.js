/**
 * Feature: Image Thumbnails (setting keys and storage keep the old name "File Picker Thumbnails")
 * Description: Shows small cached thumbnails instead of the full-size images in the file picker's tile and thumbnail
 * views, the sidebar directories and compendium windows. Each image is downloaded and shrunk once per browser, then
 * served from the browser's own storage.
 *
 * Shared with add-ons (API `thumbnails`, API_VERSION 8): `createThumbnailObserver()` swaps the images it is given for
 * thumbnails, e.g. for a system's own lists (niks-dnd5e-tweaks: the D&D 5e Compendium Browser).
 *
 * @introduced v14.13.0
 * @updated v14.14.0 (Storage limit in MB, personal setting, instead of 4000 entries)
 * @updated v14.22.0 (thumbnails kept in memory are capped; the least recently shown are released)
 * @updated v14.31.0 (also in sidebar directories and compendium windows; shared observer for add-ons)
 */
import { MODULE_ID, debug, getSetting, isFeatureActive } from "../../context.js";
import { patchMethod } from "../../utils/patch-helper.js";

/** Longest side of a thumbnail in pixels (2× the 100px tiles, for high-DPI screens). */
const THUMB_SIZE = 256;
/** Images already this small (and no larger than THUMB_SIZE) are stored as they are. */
const SMALL_FILE_BYTES = 48 * 1024;
const THUMB_TYPE = "image/webp";
const THUMB_QUALITY = 0.8;

/** Thumbnails older than this are made again, so replaced files show up eventually. */
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
/** Client setting with the storage limit in MB; the least recently used thumbnails beyond it are deleted. */
export const MAX_MB_SETTING = "filePickerThumbnailsMaxMB";
const DEFAULT_MAX_MB = 1024;
/** "used" is only rewritten when older than this, to keep reads cheap. */
const TOUCH_INTERVAL = 24 * 60 * 60 * 1000;
/** Thumbnails kept in memory for this session (object URLs); the least recently shown are released beyond it. */
const MEMORY_LIMIT_BYTES = 48 * 1024 * 1024;
/** Full-size downloads running at once. */
const CONCURRENCY = 4;

const DB_NAME = `${MODULE_ID}-file-picker-thumbnails`;
const STORE = "thumbs";

/** Transparent 1×1 GIF, set as src so the browser never starts loading the full image. */
const PLACEHOLDER = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** SVGs are small and can't be decoded by createImageBitmap; GIFs would lose their animation. */
const SKIP_PATTERN = /\.(svg|gif)$/i;

/** Display modes that show small images. "list" hides them, "images" shows them large (left alone). */
const THUMB_MODES = new Set(["thumbs", "tiles", "nftCompactTiles"]);

const FILE_PICKER = "foundry.applications.apps.FilePicker";
/** Sidebar directories, and through inheritance the compendium windows. */
const DIRECTORY = "foundry.applications.sidebar.DocumentDirectory";
/** Scenes already show the small thumbnail the server makes for them. */
const SKIP_DOCUMENTS = new Set(["Scene"]);

let _patched = false;

/**
 * @typedef {object} Thumbnail
 * @property {string} src     Object URL of the thumbnail, or the file itself when no thumbnail could be made
 * @property {number} [width]  Size of the original image
 * @property {number} [height]
 * @property {number} [size]   Bytes held by the object URL
 */

/** @type {Map<string, Thumbnail>} Absolute URL → thumbnail, for this session, least recently shown first */
const _memory = new Map();
/** Bytes held by the thumbnails in `_memory`. */
let _memoryBytes = 0;

/**
 * Keep a thumbnail in memory, as the most recently shown one, and release the oldest beyond MEMORY_LIMIT_BYTES.
 * A thumbnail still shown in an open picker keeps its object URL until it scrolls out of the cache again.
 * @param {string} url
 * @param {Thumbnail} thumb
 */
function _remember(url, thumb) {
    const previous = _memory.get(url);
    if (previous) {
        _memory.delete(url);
        _memoryBytes -= previous.size ?? 0;
    }
    _memory.set(url, thumb);
    _memoryBytes += thumb.size ?? 0;
    if (_memoryBytes <= MEMORY_LIMIT_BYTES) return;
    const shown = _shownSources();
    for (const [key, old] of _memory) {
        if (_memoryBytes <= MEMORY_LIMIT_BYTES) break;
        if ((key === url) || shown.has(old.src)) continue;
        _forget(key);
    }
}

/**
 * Drop a thumbnail from memory and release its object URL.
 * @param {string} url
 * @param {Set<string>} [shown]  Sources still on screen (e.g. in the sidebar): their object URLs stay valid
 */
function _forget(url, shown) {
    const thumb = _memory.get(url);
    if (!thumb) return;
    _memory.delete(url);
    _memoryBytes -= thumb.size ?? 0;
    if (thumb.src.startsWith("blob:") && !shown?.has(thumb.src)) URL.revokeObjectURL(thumb.src);
}

/**
 * Sources of the images showing thumbnails in the document: file picker rows and images an observer swapped.
 * @returns {Set<string>}
 */
function _shownSources() {
    return new Set(Array.from(document.querySelectorAll("li.file img, img[data-nft-thumb-src]"), img => img.src));
}
/** @type {Map<string, Promise<Thumbnail>>} Absolute URL → thumbnail being made */
const _pending = new Map();
/** @type {Set<string>} Absolute URLs that failed this session (CORS, decoding): shown at full size */
const _failed = new Set();

function _active() {
    return isFeatureActive("enableFilePickerThumbnails", "clientEnableFilePickerThumbnails");
}

/** Called at setup and whenever one of the two settings changes. Patches check the settings on each call. */
export function initFilePickerThumbnails() {
    if (_patched || !_active()) return;
    if (!globalThis.OffscreenCanvas || !globalThis.createImageBitmap) {
        debug("File Picker Thumbnails: OffscreenCanvas or createImageBitmap missing, feature unavailable");
        return;
    }
    _patched = true;

    // Keep the browser from loading full-size images: the template gets a placeholder, _onRender swaps in thumbnails
    patchMethod(`${FILE_PICKER}.prototype._prepareContext`, async function (wrapped, ...args) {
        const context = await wrapped(...args);
        if (!_active() || this.displayMode === "images") return context;
        for (const file of context.files ?? []) {
            if (file.img && !_skip(file.img)) file.img = PLACEHOLDER;
        }
        return context;
    }, "WRAPPER");

    patchMethod(`${FILE_PICKER}.prototype._onRender`, async function (wrapped, context, options) {
        await wrapped(context, options);
        if (!_active() || !options.parts?.includes("body")) return;
        try {
            _observeImages(this);
        } catch (err) {
            console.error(`${MODULE_ID} | File Picker Thumbnails:`, err);
        }
    }, "WRAPPER");

    patchMethod(`${FILE_PICKER}.prototype._tearDown`, function (wrapped, ...args) {
        this._nftThumbObserver?.disconnect();
        return wrapped(...args);
    }, "WRAPPER");

    // ⋮ menu entry to remake the thumbnails of the current folder (e.g. after replacing a file under the same name)
    // Sidebar directories and compendium windows: the entries are parsed into detached elements first, and their
    // images are lazy, so nothing loads before the thumbnails replace them here
    patchMethod(`${DIRECTORY}.prototype._renderHTML`, async function (wrapped, context, options) {
        const rendered = await wrapped(context, options);
        const directory = rendered?.directory;
        if (!directory || !_active() || SKIP_DOCUMENTS.has(this.documentName)) return rendered;
        try {
            this._nftThumbObserver?.disconnect();
            this._nftThumbObserver = createThumbnailObserver();
            this._nftThumbObserver.observe(directory.querySelectorAll("img.thumbnail"));
        } catch (err) {
            console.error(`${MODULE_ID} | Image Thumbnails:`, err);
        }
        return rendered;
    }, "WRAPPER");

    patchMethod(`${DIRECTORY}.prototype._tearDown`, function (wrapped, ...args) {
        this._nftThumbObserver?.disconnect();
        this._nftThumbObserver = null;
        return wrapped(...args);
    }, "WRAPPER");

    patchMethod(`${FILE_PICKER}.prototype._getHeaderControls`, function (wrapped, ...args) {
        const controls = wrapped(...args);
        if (!_active()) return controls;
        controls.push({
            action: "nftRefreshThumbnails",
            icon: "fa-solid fa-arrows-rotate",
            label: "NFT.FilePickerThumbnails.Refresh",
            onClick: () => _refreshFolder(this)
        });
        return controls;
    }, "WRAPPER");

    debug("File Picker Thumbnails enabled");
}

/**
 * @param {string} path
 * @returns {boolean}
 */
function _skip(path) {
    return SKIP_PATTERN.test(String(path).split(/[?#]/)[0]);
}

/**
 * @param {string} path  Path as shown in the picker (relative, or a full S3 URL)
 * @returns {string}     Absolute URL, the cache key
 */
function _absolute(path) {
    return new URL(path, document.baseURI).href;
}

/**
 * Load thumbnails for the image rows as they scroll near the visible area.
 * @param {FilePicker} app
 */
function _observeImages(app) {
    app._nftThumbObserver?.disconnect();
    const body = app.element.querySelector("section[data-files]");
    if (!body) return;

    const images = [];
    for (const img of body.querySelectorAll("li.file img")) {
        img.decoding = "async";
        img.fetchPriority = "low";
        if (img.getAttribute("src") === PLACEHOLDER) images.push(img);
    }
    if (!images.length || !THUMB_MODES.has(app.displayMode)) return;

    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer.unobserve(entry.target);
            const img = entry.target;
            const path = img.closest("li.file")?.dataset.path;
            if (!path) continue;
            getThumbnail(path).then(thumb => {
                if (img.isConnected) _applyThumbnail(img, thumb);
            });
        }
    }, { root: body, rootMargin: "300px 0px" });
    for (const img of images) observer.observe(img);
    app._nftThumbObserver = observer;
}

/**
 * Show a thumbnail in an image.
 * @param {HTMLImageElement} img
 * @param {Thumbnail} thumb
 */
function _applyThumbnail(img, thumb) {
    img.src = thumb.src;
    // Core sizes the drag preview (picker → Tiles layer) from naturalWidth/Height: report the original's
    if (thumb.width && thumb.height) {
        Object.defineProperty(img, "naturalWidth", { value: thumb.width, configurable: true });
        Object.defineProperty(img, "naturalHeight", { value: thumb.height, configurable: true });
    }
}

/**
 * Whether thumbnails are on for this client (world setting, personal setting, browser support).
 * @returns {boolean}
 */
export function isThumbnailsActive() {
    return _patched && _active();
}

/**
 * Prepare an image for its thumbnail: a thumbnail already in memory is shown right away (so re-rendered lists don't
 * flicker), otherwise a placeholder keeps the browser from loading the full-size file. The original path stays in
 * `data-nft-thumb-src`. Call it before the image is attached to the page, or while it is still lazy and off screen.
 * @param {HTMLImageElement} img
 * @returns {boolean} Whether the image waits for its thumbnail (to be loaded when it scrolls into view)
 */
function _deferImage(img) {
    const path = img.dataset.nftThumbSrc ?? img.getAttribute("src");
    if (!path || /^(data|blob):/.test(path) || _skip(path)) return false;
    let url;
    try {
        url = _absolute(path);
    } catch {
        return false;
    }
    if (_failed.has(url)) return false;
    img.dataset.nftThumbSrc = path;
    img.decoding = "async";
    const cached = _memory.get(url);
    if (cached) {
        _remember(url, cached);
        _applyThumbnail(img, cached);
        return false;
    }
    img.src = PLACEHOLDER;
    return true;
}

/**
 * An observer that swaps images for thumbnails as they scroll near the visible area. Keep one per list and
 * disconnect it when the list is rendered again or closed, so detached images are released.
 * @param {object} [options]
 * @param {Element|null} [options.root=null]  Scroll container; null for the viewport (scrolled-away rows of a
 *                                            scrolling list still count as hidden)
 * @param {string} [options.rootMargin="300px 0px"]
 * @returns {{observe: (images: Iterable<HTMLImageElement>) => void, disconnect: () => void}}
 *          Without the feature (or before setup) `observe` leaves the images alone.
 */
export function createThumbnailObserver({ root = null, rootMargin = "300px 0px" } = {}) {
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const img = entry.target;
            observer.unobserve(img);
            const path = img.dataset.nftThumbSrc;
            if (!path) continue;
            getThumbnail(path).then(thumb => {
                if (img.isConnected && (img.dataset.nftThumbSrc === path)) _applyThumbnail(img, thumb);
            });
        }
    }, { root, rootMargin });
    return {
        observe(images) {
            if (!isThumbnailsActive()) return;
            for (const img of images ?? []) {
                if (_deferImage(img)) observer.observe(img);
            }
        },
        disconnect: () => observer.disconnect()
    };
}

/**
 * Thumbnail for a file: from memory, the browser's storage, or made now. Falls back to the file itself.
 * @param {string} path
 * @returns {Promise<Thumbnail>}
 */
export function getThumbnail(path) {
    let url;
    try {
        url = _absolute(path);
    } catch {
        return Promise.resolve({ src: path });
    }
    if (_memory.has(url)) {
        const cached = _memory.get(url);
        _remember(url, cached);
        return Promise.resolve(cached);
    }
    if (_failed.has(url)) return Promise.resolve({ src: path });
    if (_pending.has(url)) return _pending.get(url);

    const promise = (async () => {
        try {
            let entry = await _dbGet(url);
            if (!entry) {
                entry = await _queue(() => _createThumbnail(url));
                _dbPut(url, entry);
            }
            const thumb = { src: URL.createObjectURL(entry.blob), width: entry.width, height: entry.height, size: entry.blob.size };
            _remember(url, thumb);
            return thumb;
        } catch (err) {
            _failed.add(url);
            debug(`File Picker Thumbnails: showing ${path} at full size`, err);
            return { src: path };
        } finally {
            _pending.delete(url);
        }
    })();
    _pending.set(url, promise);
    return promise;
}

/**
 * Download the image and shrink it to THUMB_SIZE on its longest side.
 * @param {string} url
 * @returns {Promise<{blob: Blob, width: number, height: number}>}  The thumbnail and the original's size
 */
async function _createThumbnail(url) {
    let response;
    try {
        response = await fetch(url, { mode: "cors", credentials: "same-origin" });
    } catch (err) {
        // A copy cached from a plain <img> load can lack the CORS header (common with S3): ask the server again
        response = await fetch(url, { mode: "cors", credentials: "same-origin", cache: "reload" });
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();

    // Decodes off the main thread
    const full = await createImageBitmap(blob);
    try {
        const scale = Math.min(1, THUMB_SIZE / Math.max(full.width, full.height));
        const size = { width: full.width, height: full.height };
        if (scale === 1 && blob.size <= SMALL_FILE_BYTES) return { blob, ...size };
        const width = Math.max(1, Math.round(full.width * scale));
        const height = Math.max(1, Math.round(full.height * scale));
        const small = await createImageBitmap(full, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
        try {
            const canvas = new OffscreenCanvas(width, height);
            canvas.getContext("2d").drawImage(small, 0, 0);
            return { blob: await canvas.convertToBlob({ type: THUMB_TYPE, quality: THUMB_QUALITY }), ...size };
        } finally {
            small.close();
        }
    } finally {
        full.close();
    }
}

/* -------------------------------------------- */
/*  Download queue                              */
/* -------------------------------------------- */

let _running = 0;
const _waiting = [];

/**
 * Run a task with at most CONCURRENCY running at once.
 * @template T
 * @param {() => Promise<T>} task
 * @returns {Promise<T>}
 */
async function _queue(task) {
    if (_running >= CONCURRENCY) await new Promise(resolve => _waiting.push(resolve));
    _running++;
    try {
        return await task();
    } finally {
        _running--;
        _waiting.shift()?.();
    }
}

/* -------------------------------------------- */
/*  Browser storage (IndexedDB, also works over plain http)  */
/* -------------------------------------------- */

/** @type {Promise<IDBDatabase|null>|null} */
let _dbPromise = null;

/** @returns {Promise<IDBDatabase|null>} null when IndexedDB is unavailable (e.g. blocked site data) */
function _db() {
    _dbPromise ??= new Promise(resolve => {
        try {
            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = () => {
                const store = request.result.createObjectStore(STORE);
                store.createIndex("used", "used");
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => resolve(null);
            request.onblocked = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
    return _dbPromise;
}

/**
 * @param {IDBRequest} request
 * @returns {Promise<any>}
 */
function _done(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * @param {IDBTransaction} tx
 * @returns {Promise<void>}
 */
function _complete(tx) {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(tx.error);
    });
}

/**
 * @param {string} url
 * @returns {Promise<{blob: Blob, width: number, height: number}|null>}  The stored entry, or null when missing or too old
 */
async function _dbGet(url) {
    const db = await _db();
    if (!db) return null;
    try {
        const entry = await _done(db.transaction(STORE).objectStore(STORE).get(url));
        if (!entry?.blob) return null;
        const now = Date.now();
        if (now - entry.created > MAX_AGE) return null;
        if (now - entry.used > TOUCH_INTERVAL) {
            const tx = db.transaction(STORE, "readwrite");
            tx.objectStore(STORE).put({ ...entry, used: now }, url);
        }
        return entry;
    } catch {
        return null;
    }
}

/**
 * @param {string} url
 * @param {{blob: Blob, width: number, height: number}} thumb
 */
async function _dbPut(url, { blob, width, height }) {
    const db = await _db();
    if (!db) return;
    try {
        const now = Date.now();
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put({ blob, width, height, size: blob.size, created: now, used: now }, url);
        await _complete(tx);
        _schedulePrune();
    } catch (err) {
        debug("File Picker Thumbnails: could not store a thumbnail", err);
    }
}

/**
 * @param {string[]} urls
 */
async function _dbDelete(urls) {
    const db = await _db();
    if (!db || !urls.length) return;
    try {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        for (const url of urls) store.delete(url);
        await _complete(tx);
    } catch (err) {
        debug("File Picker Thumbnails: could not delete thumbnails", err);
    }
}

let _pruneTimer = null;

function _schedulePrune() {
    clearTimeout(_pruneTimer);
    _pruneTimer = setTimeout(prune, 10000);
}

/** @returns {number} Storage limit in bytes */
function _maxBytes() {
    let mb = DEFAULT_MAX_MB;
    try {
        mb = Number(getSetting(MAX_MB_SETTING));
    } catch {
        // Not registered yet
    }
    if (!Number.isFinite(mb) || mb <= 0) mb = DEFAULT_MAX_MB;
    return mb * 1024 * 1024;
}

/**
 * Keep the most recently used thumbnails up to the storage limit and delete the rest.
 * Also called when the limit setting changes.
 */
export async function prune() {
    const db = await _db();
    if (!db) return;
    const limit = _maxBytes();
    try {
        let kept = 0;
        let deleted = 0;
        let freed = 0;
        let full = false;
        const tx = db.transaction(STORE, "readwrite");
        // Newest first: add up sizes, delete everything once the limit is reached
        const request = tx.objectStore(STORE).index("used").openCursor(null, "prev");
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) return;
            const size = cursor.value.size ?? cursor.value.blob?.size ?? 0;
            if (!full && kept + size <= limit) {
                kept += size;
            } else {
                full = true;
                cursor.delete();
                deleted++;
                freed += size;
            }
            cursor.continue();
        };
        await _complete(tx);
        if (deleted) debug(`File Picker Thumbnails: deleted ${deleted} thumbnails (${(freed / 1048576).toFixed(1)} MB), keeping ${(kept / 1048576).toFixed(1)} MB`);
    } catch (err) {
        debug("File Picker Thumbnails: pruning failed", err);
    }
}

/**
 * Forget the thumbnails of every file in the picker's current folder and make them again.
 * @param {FilePicker} app
 */
async function _refreshFolder(app) {
    const urls = [];
    // The picker's own rows are rendered again below; the same image elsewhere keeps its thumbnail until then
    const shown = new Set(Array.from(document.querySelectorAll("img[data-nft-thumb-src]"), img => img.src));
    for (const li of app.element.querySelectorAll("li.file[data-path]")) {
        let url;
        try {
            url = _absolute(li.dataset.path);
        } catch {
            continue;
        }
        urls.push(url);
        _forget(url, shown);
        _failed.delete(url);
    }
    await _dbDelete(urls);
    await app.render({ parts: ["body"] });
}
