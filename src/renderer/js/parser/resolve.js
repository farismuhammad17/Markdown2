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

const { parseBibtex } = require('./bibtex');
const { getStyle, sortKey } = require('./citations');
const { flag, TOKEN } = require('./context');
const { escapeHtml, errorBox } = require('../util/html');

const TOKEN_PATTERN = new RegExp(`${TOKEN}(\\d+)${TOKEN}`, 'g');
const LABEL_PREFIX = /^(fig|tbl|eq|sec):/;
const fileCache = new Map();
const bibtexCache = new Map();

function parseBibtexCached(source) {
    if (!bibtexCache.has(source)) {
        if (bibtexCache.size > 20) bibtexCache.clear();
        bibtexCache.set(source, parseBibtex(source));
    }
    return bibtexCache.get(source);
}

function readBibFile(filePath) {
    const stat = fs.statSync(filePath);
    const cached = fileCache.get(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs) return cached.text;

    const text = fs.readFileSync(filePath, 'utf-8');
    fileCache.set(filePath, { mtimeMs: stat.mtimeMs, text });
    return text;
}

function loadBibliography(ctx) {
    const entries = new Map();
    const errors = [];
    const sources = [...ctx.bibliographySources];

    for (const file of (ctx.config.bibliography || '').split(',').map(f => f.trim()).filter(Boolean)) {
        const fullPath = path.resolve(ctx.baseDir || process.cwd(), file);
        try {
            sources.push(readBibFile(fullPath));
        } catch {
            errors.push(`Could not read bibliography file "${file}"${ctx.baseDir ? '' : ' (save the document first)'}`);
        }
    }

    for (const source of sources) {
        const parsed = parseBibtexCached(source);
        parsed.entries.forEach((entry, key) => entries.set(key, entry));
        errors.push(...parsed.errors.map(message => `Bibliography: ${message}`));
    }

    return { entries, errors };
}

function crossReference(label, ref, ctx, eqref) {
    const c = ctx.config;
    const prefixes = { figure: c['figure-prefix'], table: c['table-prefix'], equation: c['equation-prefix'], section: c['section-prefix'] };
    let text;

    if (label.kind === 'equation') {
        text = eqref || ref.suppress ? `(${label.number})` : `${prefixes.equation} (${label.number})`;
    } else if (label.kind === 'section' && !label.number) {
        text = label.html;
    } else {
        text = ref.suppress ? String(label.number) : `${prefixes[label.kind]} ${label.number}`;
    }

    return `<a class="md2-xref" href="#${escapeHtml(label.id)}">${text}</a>`;
}

function unresolved(message) {
    return errorBox(message, { inline: true });
}

function resolveDocument(blocks, ctx) {
    const bibliography = loadBibliography(ctx);
    const style = getStyle(ctx.config['citation-style']);
    const citeNumbers = new Map();
    const footnoteNumbers = new Map();
    const footnotes = {};
    let footnoteCount = 0;

    const resolveTokens = html => html.replace(TOKEN_PATTERN, (_, index) => renderDeferred(ctx.deferred[Number(index)]));

    function renderAt(item) {
        const parts = [];
        let citations = [];

        const flushCitations = () => {
            if (!citations.length) return;
            parts.push(`<span class="md2-cite">${style.inText(citations, { narrative: item.narrative })}</span>`);
            citations = [];
        };

        for (const ref of item.refs) {
            const label = ctx.labels.get(ref.key);
            const entry = bibliography.entries.get(ref.key);

            if (label) {
                flushCitations();
                parts.push(crossReference(label, ref, ctx, item.eqref));
            } else if (entry) {
                if (!citeNumbers.has(ref.key)) citeNumbers.set(ref.key, citeNumbers.size + 1);
                citations.push({ entry, locator: ref.locator, number: citeNumbers.get(ref.key) });
            } else if (item.literal && !LABEL_PREFIX.test(ref.key)) {
                return escapeHtml(item.literal);
            } else {
                flushCitations();
                parts.push(unresolved(`@${ref.key}: no label or bibliography entry with this name`));
            }
        }

        flushCitations();
        return parts.join(', ');
    }

    function renderDeferred(item) {
        if (!item) return '';
        if (item.type === 'at') return renderAt(item);

        if (item.type === 'footnote' || item.type === 'footnote-ref') {
            const source = item.type === 'footnote' ? item.html : ctx.footnoteDefinitions.get(item.name);
            if (source === undefined) return unresolved(`[^${item.name}]: no footnote with this name`);

            if (item.number === undefined) {
                if (item.type === 'footnote') item.number = ++footnoteCount;
                else {
                    if (!footnoteNumbers.has(item.name)) footnoteNumbers.set(item.name, ++footnoteCount);
                    item.number = footnoteNumbers.get(item.name);
                }
            }
            if (!(item.number in footnotes)) {
                footnotes[item.number] = '';
                footnotes[item.number] = resolveTokens(source);
            }
            return `<sup class="fn-ref" data-fn="${item.number}"><a href="#fn-${item.number}">${item.number}</a></sup>`;
        }

        return '';
    }

    function referenceBlocks(title) {
        const keys = flag(ctx.config.nocite)
            ? [...new Set([...citeNumbers.keys(), ...bibliography.entries.keys()])]
            : [...citeNumbers.keys()];
        let entries = keys.map(key => bibliography.entries.get(key));
        if (style.order === 'alphabetical') entries.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

        const result = [{ html: `<h2 class="md2-references-title" id="references">${escapeHtml(title)}</h2>` }];
        for (const message of bibliography.errors) result.push({ html: errorBox(message) });

        entries.forEach((entry, index) => {
            const number = style.order === 'appearance' ? citeNumbers.get(entry.key) || index + 1 : null;
            const marker = number ? `<span class="md2-reference-number">[${number}]</span>` : '';
            result.push({
                html: `<div class="md2-reference${number ? ' numbered' : ''}" id="ref-${escapeHtml(entry.key)}">${marker}<span class="md2-reference-body">${style.entry(entry)}</span></div>`
            });
        });

        return result;
    }

    function tocBlocks() {
        const depth = Number(ctx.config['toc-depth']) || 3;
        const result = [{ html: `<h2 class="md2-toc-title">${escapeHtml(ctx.config['toc-title'])}</h2>` }];

        for (const heading of ctx.headings) {
            if (heading.level > depth) continue;
            const number = heading.number ? `<span class="md2-toc-number">${heading.number}</span>` : '';
            result.push({
                html: `<div class="md2-toc-entry level-${heading.level}"><a href="#${escapeHtml(heading.id)}">`
                    + `${number}<span class="md2-toc-text">${resolveTokens(heading.html)}</span>`
                    + `<span class="md2-toc-dots"></span><span class="md2-toc-page" data-target="${escapeHtml(heading.id)}"></span></a></div>`
            });
        }

        return result;
    }

    const resolved = blocks.map(block => (block.html !== undefined ? { html: resolveTokens(block.html), line: block.line } : block));
    const withLine = (generated, line) => generated.map(block => ({ ...block, line }));
    const lastLine = blocks.length ? blocks[blocks.length - 1].line : 0;
    const hasCitations = citeNumbers.size > 0 || flag(ctx.config.nocite);
    const hasReferencesBlock = blocks.some(block => block.special === 'references');
    const referencesTitle = ctx.config['references-title'];

    if (hasCitations || hasReferencesBlock) {
        ctx.headings.push({ level: 2, id: 'references', html: escapeHtml(referencesTitle), number: null });
    }

    const output = [];
    for (const block of resolved) {
        if (block.special === 'toc') output.push(...withLine(tocBlocks(), block.line));
        else if (block.special === 'references') output.push(...withLine(referenceBlocks(referencesTitle), block.line));
        else output.push(block);
    }

    if (hasCitations && !hasReferencesBlock) output.push(...withLine(referenceBlocks(referencesTitle), lastLine));
    else if (!hasCitations && !hasReferencesBlock) {
        output.push(...bibliography.errors.map(message => ({ html: errorBox(message), line: lastLine })));
    }

    return {
        blocks: output,
        footnotes,
        completions: {
            labels: [...ctx.labels.values()].map(label => ({ key: label.id, kind: label.kind })),
            citations: [...bibliography.entries.values()].map(entry => ({ key: entry.key, title: entry.fields.title || '' }))
        }
    };
}

module.exports = { resolveDocument };
