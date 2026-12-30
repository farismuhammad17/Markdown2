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

const { isPdfPage, turnIntoPdfPage } = require('./page-config');

const OVERFLOW_TOLERANCE = 1;
const PAGE_BREAK = Symbol('page-break');
const HEADING = /^H[1-6]$/;
const MIN_SPLIT_WORDS = 3;
const MIN_SPLIT_LINES = 2;
const UNSPLITTABLE_TEXT = '.katex, .fn-ref, code';

class PageWriter {
    constructor({ container, createPage, footnotes, before = () => null, onPageDone = () => {} }) {
        this.container = container;
        this.createPage = createPage;
        this.footnotes = footnotes;
        this.before = before;
        this.onPageDone = onPageDone;
        this.notesFor = new WeakMap();
        this.page = null;
        this.full = false;
        this.open();
    }

    open() {
        if (this.page) this.onPageDone(this.page);
        this.page = this.createPage();
        this.notes = null;
        this.full = false;
        this.container.insertBefore(this.page, this.before());
    }

    placeFullPage(node) {
        if (this.full || !this.isEmpty()) this.open();
        turnIntoPdfPage(this.page, node);
        this.full = true;
    }

    finish() {
        if (this.page) this.onPageDone(this.page);
        this.page = null;
    }

    overflows() {
        return this.page.scrollHeight > this.page.clientHeight + OVERFLOW_TOLERANCE;
    }

    contentNodes() {
        return Array.from(this.page.children).filter(child => child !== this.notes);
    }

    isEmpty() {
        return this.contentNodes().length === 0;
    }

    addNotes(node) {
        const added = [];
        const refs = node.querySelectorAll ? node.querySelectorAll('.fn-ref[data-fn]') : [];

        for (const ref of refs) {
            const number = ref.dataset.fn;
            if (!(number in this.footnotes) || this.page.querySelector(`.footnote[data-fn="${number}"]`)) continue;

            if (!this.notes) {
                this.notes = document.createElement('div');
                this.notes.className = 'page-footnotes';
                this.page.appendChild(this.notes);
            }

            const note = document.createElement('div');
            note.className = 'footnote';
            note.id = `fn-${number}`;
            note.dataset.fn = number;
            note.innerHTML = `<sup>${number}</sup> ${this.footnotes[number]}`;
            this.notes.appendChild(note);
            added.push(note);
        }

        return added;
    }

    removeNotes(notes) {
        for (const note of notes) note.remove();
        if (this.notes && this.notes.children.length === 0) {
            this.notes.remove();
            this.notes = null;
        }
    }

    place(node) {
        this.page.insertBefore(node, this.notes);
        this.notesFor.set(node, this.addNotes(node));
    }

    unplace(node) {
        node.remove();
        this.removeNotes(this.notesFor.get(node) || []);
        this.notesFor.delete(node);
    }

    fits(node) {
        this.place(node);
        const fits = !this.overflows();
        this.unplace(node);
        return fits;
    }

    nextPageKeepingHeadings() {
        const carried = [];
        let content = this.contentNodes();

        while (content.length > 1 && HEADING.test(content[content.length - 1].tagName)) {
            const heading = content.pop();
            this.unplace(heading);
            carried.unshift(heading);
        }

        this.open();
        carried.forEach(heading => this.place(heading));
    }
}

function largestFitting(writer, low, high, build) {
    let best = -1;
    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        if (writer.fits(build(mid))) {
            best = mid;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    return best;
}

function wordBoundaries(element) {
    const boundaries = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);

    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (text.parentElement.closest(UNSPLITTABLE_TEXT)) continue;
        const pattern = /\s+/g;
        let match;
        while ((match = pattern.exec(text.data)) !== null) {
            if (match.index > 0) boundaries.push({ node: text, offset: match.index });
        }
    }

    return boundaries;
}

function sliceElement(element, boundary, part) {
    const range = document.createRange();
    if (part === 'head') {
        range.setStart(element, 0);
        range.setEnd(boundary.node, boundary.offset);
    } else {
        range.setStart(boundary.node, boundary.offset);
        range.setEnd(element, element.childNodes.length);
    }

    const clone = element.cloneNode(false);
    clone.removeAttribute('id');
    clone.appendChild(range.cloneContents());
    return clone;
}

function splitParagraph(writer, paragraph) {
    const boundaries = wordBoundaries(paragraph);
    if (boundaries.length < MIN_SPLIT_WORDS * 2) return paragraph;

    writer.page.appendChild(paragraph);
    const justified = getComputedStyle(paragraph).textAlign === 'justify';
    paragraph.remove();

    const head = index => {
        const part = sliceElement(paragraph, boundaries[index], 'head');
        part.classList.add('md2-split-head');
        if (justified) part.style.textAlignLast = 'justify';
        return part;
    };

    const best = largestFitting(writer, MIN_SPLIT_WORDS - 1, boundaries.length - MIN_SPLIT_WORDS, head);
    if (best === -1) return paragraph;

    writer.place(head(best));
    const tail = sliceElement(paragraph, boundaries[best], 'tail');
    tail.classList.add('md2-split-tail');
    if (paragraph.id) tail.removeAttribute('id');
    return tail;
}

function splitCode(writer, pre) {
    const lines = pre.textContent.replace(/\n$/, '').split('\n');
    if (lines.length < MIN_SPLIT_LINES * 2) return pre;

    const build = (start, end) => {
        const part = pre.cloneNode(false);
        const code = document.createElement('code');
        code.textContent = lines.slice(start, end).join('\n');
        part.appendChild(code);
        return part;
    };

    const best = largestFitting(writer, MIN_SPLIT_LINES, lines.length - MIN_SPLIT_LINES, count => build(0, count));
    if (best === -1) return pre;

    writer.place(build(0, best));
    return build(best, lines.length);
}

function itemContainer(node) {
    if (node.tagName === 'UL' || node.tagName === 'OL') return node;
    if (node.tagName === 'TABLE') return node.tBodies[0] || null;
    return null;
}

function emptyShell(node) {
    const shell = node.cloneNode(false);
    if (node.tagName !== 'TABLE') return shell;

    shell.removeAttribute('id');
    if (node.tHead) shell.appendChild(node.tHead.cloneNode(true));
    shell.appendChild(document.createElement('tbody'));
    return shell;
}

function splitItems(writer, node) {
    const source = itemContainer(node);
    if (!source || source.children.length < 2) return node;

    const items = Array.from(source.children);
    const caption = node.tagName === 'TABLE' ? node.caption : null;

    const build = count => {
        const shell = emptyShell(node);
        if (caption && node.tagName === 'TABLE') shell.insertBefore(caption.cloneNode(true), shell.firstChild);
        items.slice(0, count).forEach(item => itemContainer(shell).appendChild(item.cloneNode(true)));
        return shell;
    };

    const best = largestFitting(writer, 1, items.length - 1, build);
    if (best === -1) return node;

    const head = build(best);
    if (node.id) head.id = node.id;
    writer.place(head);

    const rest = emptyShell(node);
    rest.removeAttribute('id');
    items.slice(best).forEach(item => itemContainer(rest).appendChild(item));
    if (node.tagName === 'OL') rest.setAttribute('start', (node.start || 1) + best);
    return rest;
}

function fitPartially(writer, node) {
    if (node.tagName === 'P') return splitParagraph(writer, node);
    if (node.tagName === 'PRE') return splitCode(writer, node);
    return splitItems(writer, node);
}

class Paginator {
    constructor(options) {
        this.writer = new PageWriter(options);
    }

    add(node) {
        const writer = this.writer;

        if (node === PAGE_BREAK) {
            writer.open();
            return;
        }

        if (isPdfPage(node)) {
            writer.placeFullPage(node);
            return;
        }
        if (writer.full) writer.open();

        let pending = node;
        while (pending) {
            writer.place(pending);
            if (!writer.overflows()) break;

            writer.unplace(pending);
            const rest = fitPartially(writer, pending);

            if (rest !== pending) {
                pending = rest;
                writer.open();
                continue;
            }

            if (writer.isEmpty()) {
                writer.place(pending);
                break;
            }

            writer.nextPageKeepingHeadings();
        }
    }

    finish() {
        this.writer.finish();
    }
}

module.exports = { Paginator, PAGE_BREAK };
