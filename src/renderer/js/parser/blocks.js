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

const { renderInline } = require('./inline');
const { renderDirective } = require('./directives');
const { renderMath, prepareDisplayMath } = require('./math');
const { flag } = require('./context');
const { documentDate } = require('./frontmatter');
const { parsePdfCommand } = require('./pdf-command');
const { escapeHtml, parseAttributes, cssLength, errorBox } = require('../util/html');

const ALIGN_CODES = { C: 'center', R: 'right' };
const ALIGNMENTS = new Set(['left', 'center', 'right']);
const MATH_ENVIRONMENTS = 'equation|align|gather|multline|flalign|alignat';

const PATTERNS = {
    blank: /^\s*$/,
    pageBreak: /^\s*\\(newpage|pagebreak|clearpage)\s*$/,
    command: /^\s*\\(toc|tableofcontents|references|printbibliography|maketitle)\s*$/,
    pdf: /^\s*\\pdf\s*\[(.*)\]\s*$/,
    fence: /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/,
    directive: /^:::\s*([\w-]+)\s*(.*)$/,
    directiveEnd: /^:::\s*$/,
    displayMath: /^\s*\$\$/,
    mathEnvironment: new RegExp(`^\\s*\\\\begin\\{(${MATH_ENVIRONMENTS})(\\*?)\\}`),
    footnoteDefinition: /^\s*\[\^([^\]\s]+)\]:\s?(.*)$/,
    heading: /^\s*([CR])?(#{1,6})\s+(.+?)\s*$/,
    headingAttributes: /\s*(\{[^}]*\})\s*$/,
    hr: /^\s*(-{3,}|\*{3,}|_{3,})\s*$/,
    image: /^\s*([CR])?!\[([^\]]*)\]\((<[^>]+>|[^)\s]+)(?:\s+"([^"]*)")?\)\s*(\{[^}]*\})?\s*$/,
    tableRow: /^\s*\|.*\|\s*$/,
    tableDivider: /^\s*\|(\s*:?-+:?\s*\|)+\s*$/,
    tableCaption: /^\s*:\s+(.*?)\s*(\{[^}]*\})?\s*$/,
    quote: /^\s*>\s?(.*)$/,
    listItem: /^(\s*)([-*+]|\d+[.)])\s+(.*)$/,
    taskItem: /^\[([ xX])\]\s+(.*)$/
};

const NESTED_PDF_ERROR = errorBox('\\pdf adds whole pages, so it cannot be used inside another block');

function indentWidth(whitespace) {
    return whitespace.replace(/\t/g, '    ').length;
}

function slugify(html) {
    return html.toLowerCase().replace(/<[^>]+>/g, '').replace(/&\w+;/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
}

function collectDirective(lines, start) {
    const body = [];
    let depth = 1;
    let i = start + 1;

    for (; i < lines.length; i++) {
        if (PATTERNS.directive.test(lines[i])) depth++;
        else if (PATTERNS.directiveEnd.test(lines[i]) && --depth === 0) break;
        body.push(lines[i]);
    }

    return { body, next: i + 1 };
}

function splitTableRow(line) {
    const cells = [];
    let current = '';
    let inCode = false;
    let inMath = false;
    const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');

    for (let i = 0; i < inner.length; i++) {
        const ch = inner[i];
        if (ch === '\\' && inner[i + 1] === '|') {
            current += inMath ? '\\|' : '|';
            i++;
        } else if (ch === '`' && !inMath) {
            inCode = !inCode;
            current += ch;
        } else if (ch === '$' && !inCode && inner[i - 1] !== '\\') {
            inMath = !inMath;
            current += ch;
        } else if (ch === '|' && !inCode && !inMath) {
            cells.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }

    cells.push(current.trim());
    return cells;
}

function columnAlignment(divider) {
    const left = divider.startsWith(':');
    const right = divider.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    if (left) return 'left';
    return '';
}

function renderListItems(items, from, to, ctx) {
    const first = items[from];
    const tag = first.ordered ? 'ol' : 'ul';
    const startAttr = first.ordered && first.number !== 1 ? ` start="${first.number}"` : '';
    let html = '';
    let i = from;

    while (i < to) {
        const item = items[i];
        let end = i + 1;
        while (end < to && items[end].indent > item.indent) end++;

        const children = end > i + 1 ? renderListItems(items, i + 1, end, ctx) : '';
        const task = item.text.match(PATTERNS.taskItem);

        if (task) {
            const checked = task[1] !== ' ' ? ' checked' : '';
            html += `<li class="task"><input type="checkbox" disabled${checked}>${renderInline(task[2], ctx)}${children}</li>`;
        } else {
            html += `<li>${renderInline(item.text, ctx)}${children}</li>`;
        }

        i = end;
    }

    return `<${tag}${startAttr}>${html}</${tag}>`;
}

function renderEquation(source, trailing, ctx) {
    const attrs = parseAttributes(trailing);
    const prepared = prepareDisplayMath(source);
    const label = attrs.id || prepared.label;
    const numbered = !attrs.unnumbered && (prepared.numbered || label || flag(ctx.config['number-equations']));
    const number = numbered ? ctx.register('equation', label) : null;

    const id = label ? ` id="${escapeHtml(label)}"` : '';
    const numberHtml = numbered ? `<div class="md2-equation-number">(${number})</div>` : '';
    const body = renderMath(prepared.tex, { display: true, macros: ctx.macros, macroKey: ctx.macroKey });
    return `<div class="md2-equation"${id}><div class="md2-equation-body">${body}</div>${numberHtml}</div>`;
}

function sectionNumber(level, ctx, unnumbered) {
    const setting = String(ctx.config['number-sections'] || '').trim();
    const startLevel = /^[1-6]$/.test(setting) ? Number(setting) : flag(setting) ? 1 : 0;
    if (!startLevel || unnumbered || level < startLevel) return null;

    const index = level - startLevel;
    const counters = ctx.sectionCounters;
    counters[index]++;
    for (let i = index + 1; i < counters.length; i++) counters[i] = 0;
    return counters.slice(0, index + 1).join('.');
}

function titleBlock(ctx) {
    const c = ctx.config;
    const authors = (c.author || '').split(';').map(name => name.trim()).filter(Boolean);
    let html = '<div class="md2-title-block">';

    if (c.title) html += `<div class="md2-title">${renderInline(c.title, ctx)}</div>`;
    if (c.subtitle) html += `<div class="md2-subtitle">${renderInline(c.subtitle, ctx)}</div>`;
    if (authors.length) {
        html += `<div class="md2-authors">${authors.map(name => `<span class="md2-author">${renderInline(name, ctx)}</span>`).join('')}</div>`;
    }
    if (c.affiliation) html += `<div class="md2-affiliation">${renderInline(c.affiliation, ctx)}</div>`;
    if (c.date) html += `<div class="md2-date">${escapeHtml(documentDate(c.date))}</div>`;

    return `${html}</div>`;
}

const BLOCK_READERS = [
    {
        name: 'pagebreak',
        test: (lines, i) => PATTERNS.pageBreak.test(lines[i]),
        read: (lines, i) => ({ block: { pagebreak: true }, next: i + 1 })
    },
    {
        name: 'command',
        test: (lines, i) => lines[i].match(PATTERNS.command),
        read: (lines, i, match, ctx) => {
            const command = match[1];
            if (command === 'maketitle') return { block: { html: titleBlock(ctx) }, next: i + 1 };
            const special = command === 'toc' || command === 'tableofcontents' ? 'toc' : 'references';
            return { block: { special }, next: i + 1 };
        }
    },
    {
        name: 'pdf',
        test: (lines, i) => lines[i].match(PATTERNS.pdf),
        read: (lines, i, match, ctx) => {
            try {
                return { block: { pdf: parsePdfCommand(match[1], ctx.baseDir) }, next: i + 1 };
            } catch (err) {
                return { block: { html: errorBox(`\\pdf: ${err.message}`) }, next: i + 1 };
            }
        }
    },
    {
        name: 'code',
        test: (lines, i) => lines[i].match(PATTERNS.fence),
        read: (lines, i, match) => {
            const fence = match[1];
            const language = match[2];
            const body = [];
            let j = i + 1;

            while (j < lines.length && lines[j].trim() !== fence) {
                body.push(lines[j]);
                j++;
            }

            const langAttr = language ? ` data-lang="${escapeHtml(language)}"` : '';
            const html = `<pre class="md2-code"${langAttr}><code>${escapeHtml(body.join('\n'))}</code></pre>`;
            return { block: { html }, next: j + 1 };
        }
    },
    {
        name: 'display-math',
        test: (lines, i) => PATTERNS.displayMath.test(lines[i]),
        read: (lines, i, match, ctx) => {
            const first = lines[i].replace(PATTERNS.displayMath, '');
            const body = [];
            let trailing = '';
            let j = i + 1;
            const sameLineClose = first.indexOf('$$');

            if (sameLineClose !== -1) {
                body.push(first.slice(0, sameLineClose));
                trailing = first.slice(sameLineClose + 2);
            } else {
                body.push(first);
                for (; j < lines.length && !PATTERNS.blank.test(lines[j]); j++) {
                    const close = lines[j].indexOf('$$');
                    if (close !== -1) {
                        body.push(lines[j].slice(0, close));
                        trailing = lines[j].slice(close + 2);
                        j++;
                        break;
                    }
                    body.push(lines[j]);
                }
            }

            return { block: { html: renderEquation(body.join('\n'), trailing, ctx) }, next: j };
        }
    },
    {
        name: 'math-environment',
        test: (lines, i) => lines[i].match(PATTERNS.mathEnvironment),
        read: (lines, i, match, ctx) => {
            const end = `\\end{${match[1]}${match[2]}}`;
            const body = [];
            let trailing = '';
            let j = i;

            for (; j < lines.length; j++) {
                const close = lines[j].indexOf(end);
                if (close !== -1) {
                    body.push(lines[j].slice(0, close + end.length));
                    trailing = lines[j].slice(close + end.length);
                    j++;
                    break;
                }
                body.push(lines[j]);
            }

            return { block: { html: renderEquation(body.join('\n'), trailing, ctx) }, next: j };
        }
    },
    {
        name: 'footnote-definition',
        test: (lines, i) => lines[i].match(PATTERNS.footnoteDefinition),
        read: (lines, i, match, ctx) => {
            const text = [match[2]];
            let j = i + 1;
            while (j < lines.length && /^\s{2,}\S/.test(lines[j])) {
                text.push(lines[j].trim());
                j++;
            }
            ctx.footnoteDefinitions.set(match[1], renderInline(text.join('\n'), ctx));
            return { block: null, next: j };
        }
    },
    {
        name: 'directive',
        test: (lines, i) => lines[i].match(PATTERNS.directive),
        read: (lines, i, match, ctx) => {
            const { body, next } = collectDirective(lines, i);
            const html = renderDirective(match[1].toLowerCase(), match[2].trim(), body, ctx, renderBlocksToHtml);
            return { block: html ? { html } : null, next };
        }
    },
    {
        name: 'heading',
        test: (lines, i) => lines[i].match(PATTERNS.heading),
        read: (lines, i, match, ctx) => {
            const level = match[2].length;
            let source = match[3];
            const attrMatch = source.match(PATTERNS.headingAttributes);
            const attrs = attrMatch ? parseAttributes(attrMatch[1]) : {};
            if (attrMatch) source = source.slice(0, attrMatch.index);

            const text = renderInline(source, ctx);
            const number = sectionNumber(level, ctx, attrs.unnumbered);
            const id = attrs.id || ctx.uniqueId(slugify(text));
            if (attrs.id) ctx.register('section', attrs.id, { number, html: text });
            ctx.headings.push({ level, id, html: text, number });

            const align = ALIGN_CODES[match[1]];
            const style = align ? ` style="text-align: ${align};"` : '';
            const numberHtml = number ? `<span class="md2-section-number">${number}</span> ` : '';
            const html = `<h${level} id="${escapeHtml(id)}"${style}>${numberHtml}${text}</h${level}>`;
            return { block: { html }, next: i + 1 };
        }
    },
    {
        name: 'hr',
        test: (lines, i) => PATTERNS.hr.test(lines[i]),
        read: (lines, i) => ({ block: { html: '<hr>' }, next: i + 1 })
    },
    {
        name: 'image',
        test: (lines, i) => lines[i].match(PATTERNS.image),
        read: (lines, i, match, ctx) => {
            const [, alignCode, alt, src, title, attrText] = match;
            const attrs = parseAttributes(attrText);
            const align = ALIGN_CODES[alignCode] || (ALIGNMENTS.has(attrs.align) ? attrs.align : 'left');
            const caption = title || attrs.caption;

            const imgStyle = [
                cssLength(attrs.width) && `width: ${cssLength(attrs.width)}`,
                cssLength(attrs.height) && `height: ${cssLength(attrs.height)}`
            ].filter(Boolean).join('; ');

            const img = `<img src="${escapeHtml(ctx.resolveAsset(src.replace(/^<|>$/g, '')))}" alt="${escapeHtml(alt)}"`
                + `${imgStyle ? ` style="${imgStyle}"` : ''}>`;
            const html = ctx.figure({
                body: img,
                caption: caption ? renderInline(caption, ctx) : '',
                label: attrs.id,
                style: `text-align: ${align};`
            });
            return { block: { html }, next: i + 1 };
        }
    },
    {
        name: 'table',
        test: (lines, i) => PATTERNS.tableRow.test(lines[i]) && PATTERNS.tableDivider.test(lines[i + 1] || ''),
        read: (lines, i, match, ctx) => {
            const header = splitTableRow(lines[i]);
            const aligns = splitTableRow(lines[i + 1]).map(columnAlignment);
            const rows = [];
            let j = i + 2;

            while (j < lines.length && PATTERNS.tableRow.test(lines[j])) {
                rows.push(splitTableRow(lines[j]));
                j++;
            }

            let captionHtml = '';
            let classes = 'md2-table';
            let id = '';
            const captionMatch = j < lines.length && lines[j].match(PATTERNS.tableCaption);
            if (captionMatch) {
                const attrs = parseAttributes(captionMatch[2]);
                if (attrs.style) classes += ' ' + attrs.style.split(/[\s,]+/).filter(s => /^(grid|striped)$/.test(s)).join(' ');
                if (attrs.id) id = ` id="${escapeHtml(attrs.id)}"`;
                captionHtml = ctx.tableCaption(captionMatch[1] ? renderInline(captionMatch[1], ctx) : '', attrs.id);
                j++;
            }

            const cell = (tag, text, col) => {
                const align = aligns[col] ? ` style="text-align: ${aligns[col]};"` : '';
                return `<${tag}${align}>${renderInline(text, ctx)}</${tag}>`;
            };

            const head = `<thead><tr>${header.map((text, col) => cell('th', text, col)).join('')}</tr></thead>`;
            const body = rows
                .map(row => `<tr>${header.map((_, col) => cell('td', row[col] || '', col)).join('')}</tr>`)
                .join('');

            const html = `<table class="${classes.trim()}"${id}>${captionHtml}${head}<tbody>${body}</tbody></table>`;
            return { block: { html }, next: j };
        }
    },
    {
        name: 'quote',
        test: (lines, i) => PATTERNS.quote.test(lines[i]),
        read: (lines, i, match, ctx) => {
            const inner = [];
            let j = i;

            while (j < lines.length && PATTERNS.quote.test(lines[j])) {
                inner.push(lines[j].match(PATTERNS.quote)[1]);
                j++;
            }

            return { block: { html: `<blockquote>${renderBlocksToHtml(inner, ctx)}</blockquote>` }, next: j };
        }
    },
    {
        name: 'list',
        test: (lines, i) => PATTERNS.listItem.test(lines[i]),
        read: (lines, i, match, ctx) => {
            const items = [];
            let j = i;

            while (j < lines.length && !PATTERNS.blank.test(lines[j])) {
                const item = lines[j].match(PATTERNS.listItem);

                if (item) {
                    items.push({
                        indent: indentWidth(item[1]),
                        ordered: /\d/.test(item[2]),
                        number: parseInt(item[2], 10) || 1,
                        text: item[3]
                    });
                } else if (/^\s+/.test(lines[j])) {
                    items[items.length - 1].text += '\n' + lines[j].trim();
                } else {
                    break;
                }

                j++;
            }

            return { block: { html: renderListItems(items, 0, items.length, ctx) }, next: j };
        }
    }
];

function readParagraph(lines, i, ctx) {
    const buffer = [lines[i].trimStart()];
    let j = i + 1;

    while (j < lines.length && !PATTERNS.blank.test(lines[j])) {
        if (BLOCK_READERS.some(reader => reader.test(lines, j))) break;
        buffer.push(lines[j].trimStart());
        j++;
    }

    return { block: { html: `<p>${renderInline(buffer.join('\n'), ctx)}</p>` }, next: j };
}

function parseBlocks(lines, ctx) {
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
        if (PATTERNS.blank.test(lines[i])) {
            i++;
            continue;
        }

        let result = null;
        for (const reader of BLOCK_READERS) {
            const match = reader.test(lines, i);
            if (match) {
                result = reader.read(lines, i, match, ctx);
                break;
            }
        }

        if (!result) result = readParagraph(lines, i, ctx);

        if (result.block) blocks.push({ ...result.block, line: i });
        i = Math.max(result.next, i + 1);
    }

    return blocks;
}

function renderBlocksToHtml(lines, ctx) {
    return parseBlocks(lines, ctx)
        .map(block => (block.pdf ? NESTED_PDF_ERROR : block.html || ''))
        .join('');
}

module.exports = { parseBlocks };
