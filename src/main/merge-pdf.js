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
const { PDFDocument, PDFArray, PDFDict, PDFName } = require('pdf-lib');

const name = text => PDFName.of(text);

// PDFs that pdf-lib cannot open (encrypted ones, mostly) are left out of the result.
async function openSources(pages) {
    const sources = new Map();
    for (const file of new Set(pages.map(page => page.file))) {
        try {
            sources.set(file, await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false }));
        } catch (err) {
            console.warn(`Merging ${file} as images:`, err.message);
        }
    }
    return sources;
}

function linkDestination(annotation) {
    const direct = annotation.lookup(name('Dest'));
    if (direct) return direct;
    const action = annotation.lookup(name('A'));
    return action instanceof PDFDict && action.get(name('S')) === name('GoTo') ? action.lookup(name('D')) : null;
}

// Takes the internal links off a page and returns those whose target page is merged too.
// Copied as they are, links would drag their target pages into the file and lead nowhere.
function detachLinks(page, numberOf) {
    page.node.delete(name('StructParents'));
    page.node.delete(name('B'));

    const annotations = page.node.Annots();
    if (!annotations) return [];

    const kept = page.doc.context.obj([]);
    const links = [];
    for (let i = 0; i < annotations.size(); i++) {
        const annotation = annotations.lookup(i);
        if (!(annotation instanceof PDFDict)) continue;

        const destination = linkDestination(annotation);
        if (destination) {
            const number = destination instanceof PDFArray && destination.size() ? numberOf.get(destination.get(0)) : null;
            if (!number) continue;
            links.push({ annotation: kept.size(), number, view: destination.asArray().slice(1) });
            annotation.delete(name('Dest'));
            annotation.delete(name('A'));
        }

        annotation.delete(name('P'));
        annotation.delete(name('StructParent'));
        kept.push(annotations.get(i));
    }

    page.node.set(name('Annots'), kept);
    return links;
}

async function copySourcePages(target, source, numbers) {
    const unique = [...new Set(numbers)];
    const numberOf = new Map(unique.map(number => [source.getPage(number - 1).ref, number]));
    const links = new Map(unique.map(number => [number, detachLinks(source.getPage(number - 1), numberOf)]));

    const firstCopy = new Map();
    const copied = await target.copyPages(source, unique.map(number => number - 1));
    unique.forEach((number, index) => firstCopy.set(number, copied[index]));

    // A page object can only be placed once, so repeated pages need a copy of their own.
    const used = new Set();
    const copies = [];
    for (const number of numbers) {
        const copy = used.has(number) ? (await target.copyPages(source, [number - 1]))[0] : firstCopy.get(number);
        used.add(number);
        copies.push(copy);

        for (const link of links.get(number)) {
            const destination = target.context.obj([]);
            destination.push(firstCopy.get(link.number).ref);
            link.view.forEach(value => destination.push(value));
            copy.node.Annots().lookup(link.annotation).set(name('Dest'), destination);
        }
    }
    return copies;
}

// Swaps the blank placeholder pages of the exported PDF for the real pages.
async function mergePages(target, pages, pageCount, sources) {
    if (!pages.length) return;
    if (target.getPageCount() !== pageCount) {
        throw new Error(`Expected ${pageCount} pages but ${target.getPageCount()} were printed, so the PDF pages could not be merged.`);
    }

    for (const [file, source] of sources) {
        const wanted = pages.filter(page => page.file === file);
        const copies = await copySourcePages(target, source, wanted.map(page => page.number));
        wanted.forEach((page, index) => {
            target.insertPage(page.index, copies[index]);
            target.removePage(page.index + 1);
        });
    }
}

module.exports = { openSources, mergePages };
