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

const FILE_OPTION = /(?:^|[\s,])file\s*=\s*(?:"([^"]*)"|'([^']*)'|([^,"'\s][^,]*))/i;
const PAGES_OPTION = /(?:^|[\s,])pages\s*=\s*(?:"([^"]*)"|'([^']*)'|([\d\s,-]*))/i;
const PAGE_RANGE = /^(\d+)(?:\s*(-)\s*(\d+)?)?$/;

function parsePageRanges(text) {
    return text.split(',').map(part => part.trim()).filter(Boolean).map(part => {
        const match = part.match(PAGE_RANGE);
        if (!match) throw new Error(`"${part}" is not a page number or range`);

        const from = Number(match[1]);
        if (!match[2]) return { from, to: from };
        return { from, to: match[3] ? Number(match[3]) : null };
    });
}

function parsePdfCommand(args, baseDir) {
    let rest = args;
    const take = pattern => {
        const match = rest.match(pattern);
        if (!match) return '';
        rest = rest.replace(match[0], ',');
        return (match[1] ?? match[2] ?? match[3] ?? '').trim();
    };

    const file = take(FILE_OPTION);
    const pages = take(PAGES_OPTION);
    const unknown = rest.replace(/^[\s,]+|[\s,]+$/g, '');

    if (unknown) throw new Error(`did not understand "${unknown}"`);
    if (!file) throw new Error('needs a file, e.g. \\pdf[file="report.pdf", pages=1, 3-5]');
    if (!path.isAbsolute(file) && !baseDir) {
        throw new Error(`save the document first, so that "${file}" can be found relative to it`);
    }

    return { file, path: path.resolve(baseDir || '', file), ranges: parsePageRanges(pages) };
}

function selectPages(ranges, pageCount) {
    if (!ranges.length) return Array.from({ length: pageCount }, (_, index) => index + 1);

    return ranges.flatMap(({ from, to }) => {
        const end = to ?? Math.max(from, pageCount);
        for (const page of [from, end]) {
            if (page < 1 || page > pageCount) {
                throw new Error(`page ${page} does not exist (the file has ${pageCount} page${pageCount === 1 ? '' : 's'})`);
            }
        }
        const step = end < from ? -1 : 1;
        return Array.from({ length: Math.abs(end - from) + 1 }, (_, index) => from + index * step);
    });
}

module.exports = { parsePdfCommand, selectPages };
