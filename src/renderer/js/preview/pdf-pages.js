/*
----------------------------------------------------------------------
Copyright 2026 Faris Muhammad

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
----------------------------------------------------------------------
*/
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const { selectPages } = require('../parser/pdf-command');
const { escapeHtml, errorBox } = require('../util/html');

const PDFJS_ROOT = path.join(__dirname, '..', '..', '..', '..', 'node_modules', 'pdfjs-dist');
const PX_PER_POINT = 96 / 72;
const RENDER_SCALE = 2;
const MAX_CANVAS_SIDE = 5000;
const IMAGE_QUALITY = 0.92;
const VIEW_MARGIN = '1000px';

let pdfjsPromise = null;

function buildUrl(file) {
    return pathToFileURL(path.join(PDFJS_ROOT, 'build', file)).href;
}

function loadPdfjs() {
    if (!pdfjsPromise) {
        pdfjsPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.type = 'module';
            script.src = buildUrl('pdf.min.mjs');
            script.onload = () => {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc = buildUrl('pdf.worker.min.mjs');
                resolve(window.pdfjsLib);
            };
            script.onerror = () => reject(new Error('pdf.js is missing, run "npm install"'));
            document.head.appendChild(script);
        });
        pdfjsPromise.catch(() => { pdfjsPromise = null; });
    }
    return pdfjsPromise;
}

function resourceUrl(folder) {
    return `${pathToFileURL(path.join(PDFJS_ROOT, folder)).href}/`;
}

function describeError(err, file) {
    if (err.code === 'ENOENT') return `could not find "${file}"`;
    if (err.code) return `could not read "${file}" (${err.code})`;
    if (err.name === 'PasswordException') return `"${file}" is password protected`;
    if (err.name === 'InvalidPDFException') return `"${file}" is not a valid PDF`;
    return err.message;
}

class PdfPages {
    constructor(container) {
        this.documents = new Map();
        this.images = new Map();
        this.observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                this.observer.unobserve(entry.target);
                this.fill(entry.target);
            }
        }, { root: container, rootMargin: VIEW_MARGIN });
    }

    async open(filePath) {
        const { mtimeMs, size } = await fs.promises.stat(filePath);
        const version = `${mtimeMs}-${size}`;
        const cached = this.documents.get(filePath);
        if (cached && cached.version === version) return cached;
        if (cached) this.close(filePath);

        const entry = { version, sizes: new Map(), task: null, closed: false };
        entry.pdf = this.load(filePath, entry);
        entry.pdf.catch(() => {});
        this.documents.set(filePath, entry);
        return entry;
    }

    async load(filePath, entry) {
        const [pdfjs, data] = await Promise.all([loadPdfjs(), fs.promises.readFile(filePath)]);
        if (entry.closed) throw new Error('the file was closed');
        entry.task = pdfjs.getDocument({
            data: new Uint8Array(data),
            cMapUrl: resourceUrl('cmaps'),
            standardFontDataUrl: resourceUrl('standard_fonts'),
            wasmUrl: resourceUrl('wasm'),
            iccUrl: resourceUrl('iccs')
        });
        return entry.task.promise;
    }

    close(filePath) {
        const entry = this.documents.get(filePath);
        if (!entry) return;
        this.documents.delete(filePath);
        entry.closed = true;
        if (entry.task) entry.task.destroy().catch(() => {});
    }

    async pageSize(entry, pdf, number) {
        if (!entry.sizes.has(number)) {
            const { width, height } = (await pdf.getPage(number)).getViewport({ scale: PX_PER_POINT });
            entry.sizes.set(number, { width, height });
        }
        return entry.sizes.get(number);
    }

    async pageBlocks({ file, path: filePath, ranges }) {
        try {
            const entry = await this.open(filePath);
            const pdf = await entry.pdf;
            const numbers = selectPages(ranges, pdf.numPages);
            const sizes = await Promise.all(numbers.map(number => this.pageSize(entry, pdf, number)));

            return numbers.map((number, index) => ({
                html: `<div class="md2-pdf-page" data-file="${escapeHtml(filePath)}" data-version="${entry.version}"`
                    + ` data-page="${number}" data-width="${sizes[index].width}" data-height="${sizes[index].height}"></div>`
            }));
        } catch (err) {
            return [{ html: errorBox(`\\pdf: ${describeError(err, file)}`) }];
        }
    }

    // Replaces every \pdf block of the document with one block per selected page.
    async expand(documentModel) {
        const { blocks, blockLines } = documentModel;
        if (!blocks.some(block => block.pdf)) return;

        const expanded = await Promise.all(blocks.map(block => (block.pdf ? this.pageBlocks(block.pdf) : [block])));
        documentModel.blocks = expanded.flat();
        documentModel.blockLines = expanded.flatMap((group, index) => group.map(() => blockLines[index]));
    }

    imageKey({ file, version, page }) {
        return `${file}|${version}|${page}`;
    }

    image(holder) {
        const key = this.imageKey(holder.dataset);
        if (!this.images.has(key)) {
            const image = { url: null, dropped: false };
            image.ready = this.draw(holder.dataset).then(url => {
                if (image.dropped) URL.revokeObjectURL(url);
                else image.url = url;
            });
            image.ready.catch(() => this.images.delete(key));
            this.images.set(key, image);
        }
        return this.images.get(key);
    }

    async draw({ file, page: number }) {
        const entry = this.documents.get(file);
        if (!entry) throw new Error('the file was closed');

        const page = await (await entry.pdf).getPage(Number(number));
        const natural = page.getViewport({ scale: PX_PER_POINT });
        const scale = Math.min(RENDER_SCALE, MAX_CANVAS_SIDE / Math.max(natural.width, natural.height));
        const viewport = page.getViewport({ scale: PX_PER_POINT * scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        // The print intent keeps drawing while the window is hidden or minimised.
        await page.render({ canvas, viewport, intent: 'print' }).promise;
        page.cleanup();

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', IMAGE_QUALITY));
        canvas.width = canvas.height = 0;
        if (!blob) throw new Error('the page could not be drawn');
        return URL.createObjectURL(blob);
    }

    async fill(holder) {
        if (holder.firstElementChild) return;
        const image = this.image(holder);
        try {
            if (!image.url) await image.ready;
        } catch (err) {
            if (!holder.isConnected || holder.firstElementChild) return;
            holder.innerHTML = errorBox(`\\pdf: could not draw page ${holder.dataset.page} (${err.message})`);
            return;
        }
        if (!image.url || holder.firstElementChild) return;

        const img = document.createElement('img');
        img.alt = `Page ${holder.dataset.page} of ${path.basename(holder.dataset.file)}`;
        img.src = image.url;
        holder.appendChild(img);
        await img.decode().catch(() => {});
    }

    // Shows the image straight away if it is ready, otherwise once the page is scrolled near.
    attach(holder) {
        const image = this.images.get(this.imageKey(holder.dataset));
        if (image && image.url) this.fill(holder);
        else this.observer.observe(holder);
    }

    async fillAll(holders) {
        for (const holder of holders) await this.fill(holder);
    }

    // Frees the files and images that the document no longer uses.
    prune(holders) {
        const files = new Set(holders.map(holder => holder.dataset.file));
        const keys = new Set(holders.map(holder => this.imageKey(holder.dataset)));

        for (const file of [...this.documents.keys()]) {
            if (!files.has(file)) this.close(file);
        }
        for (const [key, image] of [...this.images]) {
            if (keys.has(key)) continue;
            image.dropped = true;
            if (image.url) URL.revokeObjectURL(image.url);
            this.images.delete(key);
        }
    }
}

module.exports = { PdfPages };
