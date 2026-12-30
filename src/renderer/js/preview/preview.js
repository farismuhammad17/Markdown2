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

const path = require('path');
const { fileURLToPath } = require('url');

const { Paginator, PAGE_BREAK } = require('./paginate');
const { createPageElement, decoratePages, updatePrintPageSize, firstPageNumber } = require('./page-config');
const { PdfPages } = require('./pdf-pages');
const { errorBox } = require('../util/html');

const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
const IMAGE_TIMEOUT_MS = 3000;
const SLICE_MS = 12;

function htmlToNode(html) {
    const holder = document.createElement('div');
    holder.innerHTML = html.trim();
    return holder.firstElementChild;
}

function waitForImages(nodes) {
    const pending = nodes
        .flatMap(node => (node instanceof Element ? Array.from(node.querySelectorAll('img')) : []))
        .filter(img => !img.complete)
        .map(img => img.decode().catch(() => {}));
    if (!pending.length) return Promise.resolve();

    const timeout = new Promise(resolve => setTimeout(resolve, IMAGE_TIMEOUT_MS));
    return Promise.race([Promise.all(pending), timeout]);
}

function imageProblem(img) {
    const src = img.getAttribute('src') || '';
    if (!src.startsWith('file:')) return `Image: could not load "${src}"`;
    let file = src;
    try {
        file = fileURLToPath(src);
    } catch {
        file = src;
    }
    return `Image: could not find "${path.basename(file)}"`;
}

// Swaps images that failed to load for an error box, before the page is laid out.
function markBrokenImages(nodes) {
    for (const node of nodes) {
        if (!(node instanceof Element)) continue;
        for (const img of node.querySelectorAll('img:not(.md2-pdf-page img)')) {
            if (!img.complete || img.naturalWidth > 0) continue;
            const holder = document.createElement('div');
            holder.innerHTML = errorBox(imageProblem(img), { inline: img.classList.contains('md2-inline-image') });
            img.replaceWith(holder.firstChild);
        }
    }
}

function yieldToInput() {
    return new Promise(resolve => setTimeout(resolve, 0));
}

function preloadFonts() {
    return Promise.all(Array.from(document.fonts, face => face.load().catch(() => null)));
}

function firstDifference(a, b) {
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i++) {
        if (a[i] !== b[i]) return i;
    }
    return a.length === b.length ? -1 : length;
}

class Preview {
    constructor(container) {
        this.container = container;
        this.renderToken = 0;
        this.zoomMode = 'fit';
        this.zoom = 1;
        this.pageCount = 0;
        this.config = {};
        this.listeners = new Set();
        this.nodeCache = new Map();
        this.layout = { keys: [], configKey: null, footnotes: {}, complete: false };
        this.pdf = new PdfPages(container);
        this.rendering = Promise.resolve();
        this.fontsReady = preloadFonts();
        this.host = document.createElement('div');
        this.host.className = 'page-host';
        document.body.appendChild(this.host);

        window.addEventListener('resize', () => this.applyZoom());
        container.addEventListener('wheel', event => this.onWheel(event), { passive: false });
    }

    onChange(listener) {
        this.listeners.add(listener);
    }

    emitChange() {
        for (const listener of this.listeners) listener(this);
    }

    frames(includeStale = false) {
        const selector = includeStale ? ':scope > .page-frame' : ':scope > .page-frame:not(.stale)';
        return Array.from(this.container.querySelectorAll(selector));
    }

    nodeFor(html, index, cache) {
        let template = this.nodeCache.get(html) || cache.get(html);
        if (template === undefined) template = htmlToNode(html);
        cache.set(html, template);
        if (!template) return null;

        const node = template.cloneNode(true);
        node.dataset.block = index;
        return node;
    }

    blockPages() {
        const first = new Map();
        const last = new Map();

        this.frames().forEach((frame, index) => {
            const page = index + 1;
            for (const child of frame.firstElementChild.children) {
                if (child.dataset.block === undefined) continue;
                const block = Number(child.dataset.block);
                if (!first.has(block)) first.set(block, page);
                last.set(block, page);
            }
        });

        return { first, last };
    }

    changedFootnotePage(footnotes) {
        const previous = this.layout.footnotes;
        let page = Infinity;

        for (const number of new Set([...Object.keys(previous), ...Object.keys(footnotes)])) {
            if (previous[number] === footnotes[number]) continue;
            this.frames().forEach((frame, index) => {
                if (frame.querySelector(`.footnote[data-fn="${number}"], .fn-ref[data-fn="${number}"]`)) {
                    page = Math.min(page, index + 1);
                }
            });
        }

        return page;
    }

    planRestart(keys, configKey, footnotes) {
        this.host.replaceChildren();

        if (!this.container.querySelector(':scope > .page-frame')) {
            this.container.innerHTML = '';
            return { page: 1, block: 0 };
        }
        if (configKey !== this.layout.configKey) return { page: 1, block: 0 };

        const validPages = this.frames().length;
        const difference = firstDifference(keys, this.layout.keys);
        let page = Math.min(this.changedFootnotePage(footnotes), this.layout.complete ? Infinity : validPages + 1);

        if (difference === -1 && page === Infinity) return null;

        const { first, last } = this.blockPages();
        if (difference !== -1) {
            let changedPage = validPages;
            for (let i = difference; i < this.layout.keys.length; i++) {
                if (first.has(i)) {
                    changedPage = first.get(i);
                    break;
                }
            }
            page = Math.min(page, changedPage);
        }

        page = Math.max(1, Math.min(page, validPages + 1) - 1);

        for (;;) {
            let spanning = null;
            for (const [block, lastPage] of last) {
                if (lastPage >= page && first.get(block) < page) spanning = Math.min(spanning ?? Infinity, first.get(block));
            }
            if (spanning === null) break;
            page = spanning;
        }

        let block = 0;
        for (const [index, lastPage] of last) {
            if (lastPage < page) block = Math.max(block, index + 1);
        }

        return { page, block };
    }

    render(documentModel) {
        const rendering = this.renderModel(documentModel);
        this.rendering = rendering.catch(() => {});
        return rendering;
    }

    async renderModel(documentModel) {
        const token = ++this.renderToken;
        await Promise.all([this.fontsReady, this.pdf.expand(documentModel)]);
        if (token !== this.renderToken) return false;

        const { config, blocks } = documentModel;
        const footnotes = documentModel.footnotes || {};
        const keys = blocks.map(block => (block.pagebreak ? '\f' : block.html));
        const configKey = JSON.stringify(config);
        updatePrintPageSize(config.global.width, config.global.height);

        const plan = this.planRestart(keys, configKey, footnotes);
        this.config = config.global;
        if (!plan) return true;

        const cache = new Map();
        const items = [];
        for (let i = plan.block; i < blocks.length; i++) {
            items.push(blocks[i].pagebreak ? PAGE_BREAK : this.nodeFor(blocks[i].html, i, cache));
        }
        const current = new Set(keys);
        for (const [html, node] of this.nodeCache) {
            if (!cache.has(html) && current.has(html)) cache.set(html, node);
        }
        this.nodeCache = cache;

        await waitForImages(items);
        if (token !== this.renderToken) return false;
        markBrokenImages(items);

        this.layout = { keys, configKey, footnotes, complete: false };
        const finished = await this.paginateFrom(plan, items, config, footnotes, token);
        if (!finished) return false;
        this.layout.complete = true;

        this.finishLayout(config);
        return true;
    }

    blockParts(index) {
        return Array.from(this.container.querySelectorAll(`.page-frame:not(.stale) [data-block="${index}"]`));
    }

    revealSourceLine(line, blockLines, { anchor = 0.33, band = [0.12, 0.72] } = {}) {
        let index = -1;
        for (let i = 0; i < blockLines.length && blockLines[i] <= line; i++) index = i;

        let parts = [];
        let found = index;
        while (found >= 0 && !(parts = this.blockParts(found)).length) found--;

        if (!parts.length) {
            this.container.scrollTop = 0;
            return;
        }

        const start = blockLines[found];
        const next = blockLines.slice(found + 1).find(value => value > start) ?? start + 1;
        const fraction = found === index ? Math.min(1, Math.max(0, (line - start) / (next - start))) : 1;

        const rects = parts.map(part => part.getBoundingClientRect());
        let remaining = fraction * rects.reduce((sum, rect) => sum + rect.height, 0);
        let y = rects[0].top;
        for (const rect of rects) {
            if (remaining <= rect.height) {
                y = rect.top + remaining;
                break;
            }
            remaining -= rect.height;
            y = rect.bottom;
        }

        const containerTop = this.container.getBoundingClientRect().top;
        const visible = (y - containerTop) / this.container.clientHeight;
        if (visible >= band[0] && visible <= band[1]) return;

        const target = this.container.scrollTop + (y - containerTop) - this.container.clientHeight * anchor;
        const maxScroll = this.container.scrollHeight - this.container.clientHeight;
        this.container.scrollTop = Math.max(0, Math.min(maxScroll, target));
    }

    async paginateFrom(plan, items, config, footnotes, token) {
        this.frames(true).slice(plan.page - 1).forEach(frame => frame.classList.add('stale'));
        this.host.replaceChildren();

        let pageNumber = plan.page - 1;
        const paginator = new Paginator({
            container: this.host,
            footnotes,
            createPage: () => createPageElement(config, ++pageNumber),
            onPageDone: page => this.adoptPage(page)
        });

        let deadline = performance.now() + SLICE_MS;
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item || (i === 0 && item === PAGE_BREAK)) continue;

            paginator.add(item);

            if (performance.now() > deadline) {
                await yieldToInput();
                if (token !== this.renderToken) return false;
                deadline = performance.now() + SLICE_MS;
            }
        }

        paginator.finish();
        this.container.querySelectorAll(':scope > .page-frame.stale').forEach(frame => frame.remove());
        this.host.replaceChildren();
        return true;
    }

    adoptPage(page) {
        const notes = page.querySelector('.page-footnotes');
        if (notes) notes.classList.add('pinned');

        const frame = document.createElement('div');
        frame.className = 'page-frame';
        const stale = this.container.querySelector(':scope > .page-frame.stale');
        if (stale) stale.replaceWith(frame);
        else this.container.appendChild(frame);

        frame.appendChild(page);
        page.querySelectorAll('.md2-pdf-page').forEach(holder => this.pdf.attach(holder));
        this.sizeFrame(frame, this.effectiveZoom);
    }

    finishLayout(config) {
        const pages = this.frames().map(frame => frame.firstElementChild);
        pages.forEach(page => page.querySelectorAll(':scope > .page-header, :scope > .page-footer').forEach(band => band.remove()));
        decoratePages(pages, config);
        this.fillTableOfContents(firstPageNumber(config));
        this.pageCount = pages.length;
        this.pdf.prune(this.pdfHolders());
        this.applyZoom();
    }

    fillTableOfContents(firstNumber = 1) {
        for (const slot of this.container.querySelectorAll('.md2-toc-page[data-target]')) {
            const target = this.container.querySelector(`[id="${CSS.escape(slot.dataset.target)}"]`);
            const page = target && target.closest('.page');
            slot.textContent = page ? String(Number(page.dataset.page) + firstNumber - 1) : '';
        }
    }

    fitScale(page = this.container.querySelector('.page')) {
        if (!page) return 1;

        const style = getComputedStyle(this.container);
        const available = this.container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const pageWidth = page.offsetWidth;
        return pageWidth > 0 ? Math.min(1, available / pageWidth) : 1;
    }

    get effectiveZoom() {
        return this.zoomMode === 'fit' ? this.fitScale() : this.zoom;
    }

    sizeFrame(frame, zoom) {
        const page = frame.firstElementChild;
        if (page.classList.contains('pdf-page')) {
            // Merged pages can be wider than the document, so each one is fitted on its own.
            if (this.zoomMode === 'fit') zoom = this.fitScale(page);
            frame.style.setProperty('--page-zoom', zoom.toFixed(4));
        }
        frame.style.width = `${page.offsetWidth * zoom}px`;
        frame.style.height = `${page.offsetHeight * zoom}px`;
    }

    applyZoom() {
        const zoom = this.effectiveZoom;
        document.documentElement.style.setProperty('--page-zoom', zoom.toFixed(4));
        for (const frame of this.frames(true)) this.sizeFrame(frame, zoom);
        this.emitChange();
    }

    setZoom(value) {
        const previous = this.effectiveZoom;
        const ratio = this.container.scrollTop / Math.max(1, this.container.scrollHeight);

        this.zoomMode = 'manual';
        this.zoom = Math.min(ZOOM_STEPS[ZOOM_STEPS.length - 1], Math.max(ZOOM_STEPS[0], value));
        if (this.zoom === previous) return;

        this.applyZoom();
        this.container.scrollTop = ratio * this.container.scrollHeight;
    }

    zoomIn() {
        const current = this.effectiveZoom;
        this.setZoom(ZOOM_STEPS.find(step => step > current + 0.001) || current);
    }

    zoomOut() {
        const current = this.effectiveZoom;
        this.setZoom([...ZOOM_STEPS].reverse().find(step => step < current - 0.001) || current);
    }

    resetZoom() {
        this.setZoom(1);
    }

    fitWidth() {
        this.zoomMode = 'fit';
        this.applyZoom();
    }

    onWheel(event) {
        if (!event.ctrlKey) return;
        event.preventDefault();
        if (event.deltaY < 0) this.zoomIn();
        else if (event.deltaY > 0) this.zoomOut();
    }

    pdfHolders() {
        return Array.from(this.container.querySelectorAll('.md2-pdf-page'));
    }

    // Draws merged pages that have not been scrolled to yet, for printing and exporting.
    async drawPdfPages(files = null) {
        await this.rendering;
        await this.pdf.fillAll(this.pdfHolders().filter(holder => !files || files.includes(holder.dataset.file)));
    }

    async pdfPageList() {
        await this.rendering;
        const pages = this.frames().map(frame => frame.firstElementChild);
        const merged = pages.flatMap((page, index) => {
            const holder = page.querySelector(':scope > .md2-pdf-page');
            return holder ? [{ index, file: holder.dataset.file, number: Number(holder.dataset.page) }] : [];
        });
        return { pageCount: pages.length, pages: merged };
    }

    // Leaves out merged pages while printing to PDF, except those of files that are kept as images.
    hidePdfPages(exceptFiles = []) {
        for (const holder of this.pdfHolders()) {
            holder.classList.toggle('replaced', !exceptFiles.includes(holder.dataset.file));
        }
    }

    showPdfPages() {
        this.pdfHolders().forEach(holder => holder.classList.remove('replaced'));
    }

    pagesHtml() {
        return Array.from(this.container.querySelectorAll('.page')).map(page => page.outerHTML).join('\n');
    }
}

module.exports = { Preview };
