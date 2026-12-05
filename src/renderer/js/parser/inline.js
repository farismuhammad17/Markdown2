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

const { escapeHtml } = require('../util/html');
const { renderMath } = require('./math');

const PLACEHOLDER = /\u0000(\d+)\u0000/g;
const SAFE_HREF = /^(https?:|mailto:|#)/i;
const CITE_ITEM = /^\s*(-?)@([\w][\w:./-]*?)\s*(?:,\s*(.+?))?\s*$/;

const INLINE_RULES = [
    { name: 'bold', regex: /\*\*(.+?)\*\*/g, render: (_, text) => `<strong>${text}</strong>` },
    { name: 'underline', regex: /__(.+?)__/g, render: (_, text) => `<u>${text}</u>` },
    { name: 'italic', regex: /\*(.+?)\*/g, render: (_, text) => `<em>${text}</em>` },
    { name: 'strike', regex: /~~(.+?)~~/g, render: (_, text) => `<s>${text}</s>` },
    { name: 'highlight', regex: /==(.+?)==/g, render: (_, text) => `<mark>${text}</mark>` },
    { name: 'superscript', regex: /\^([^\s^]+)\^/g, render: (_, text) => `<sup>${text}</sup>` },
    { name: 'subscript', regex: /~([^\s~]+)~/g, render: (_, text) => `<sub>${text}</sub>` }
];

function findClosingBracket(text, open) {
    let depth = 0;
    for (let j = open; j < text.length; j++) {
        if (text[j] === '\\') j++;
        else if (text[j] === '[') depth++;
        else if (text[j] === ']' && --depth === 0) return j;
    }
    return -1;
}

function replaceInlineFootnotes(text, render) {
    let result = '';
    let i = 0;

    while (i < text.length) {
        const ch = text[i];
        const codeEnd = ch === '`' ? text.indexOf('`', i + 1) : -1;

        if (codeEnd !== -1) {
            result += text.slice(i, codeEnd + 1);
            i = codeEnd + 1;
        } else if (ch === '\\') {
            result += text.slice(i, i + 2);
            i += 2;
        } else if (ch === '^' && text[i + 1] === '[' && findClosingBracket(text, i + 1) !== -1) {
            const end = findClosingBracket(text, i + 1);
            result += render(text.slice(i + 2, end));
            i = end + 1;
        } else {
            result += ch;
            i++;
        }
    }

    return result;
}

function parseCitationGroup(content) {
    const refs = [];
    for (const part of content.split(';')) {
        const match = part.match(CITE_ITEM);
        if (!match) return null;
        refs.push({ key: match[2], suppress: match[1] === '-', locator: match[3] || '' });
    }
    return refs;
}

function renderInline(text, ctx) {
    const stash = [];
    const keep = html => `\u0000${stash.push(html) - 1}\u0000`;
    const math = (tex, display) => keep(renderMath(tex, { display, macros: ctx.macros, macroKey: ctx.macroKey }));

    let result = replaceInlineFootnotes(text, inner => keep(ctx.defer({ type: 'footnote', html: renderInline(inner, ctx) })))
        .replace(/`([^`]+)`/g, (_, code) => keep(`<code>${escapeHtml(code)}</code>`))
        .replace(/(?<!\\)\$\$([\s\S]+?)\$\$/g, (_, tex) => math(tex, true))
        .replace(/(?<![\\$])\$(?![\s$])((?:\\.|[^$\\])+?)(?<![\s\\])\$(?!\d)/g, (_, tex) => math(tex, false));

    result = result
        .replace(/\[\^([^\]\s]+)\]/g, (_, name) => keep(ctx.defer({ type: 'footnote-ref', name })))
        .replace(/\[(-?@[^\]]+)\]/g, (whole, content) => {
            const refs = parseCitationGroup(content);
            return refs ? keep(ctx.defer({ type: 'at', refs, narrative: false })) : whole;
        })
        .replace(/\\(ref|eqref|autoref|cite|citep|citet)\{([^}]+)\}/g, (_, command, keys) => {
            const refs = keys.split(',').map(key => ({ key: key.trim(), suppress: command === 'ref' || command === 'eqref', locator: '' }));
            return keep(ctx.defer({ type: 'at', refs, narrative: command === 'citet', eqref: command === 'eqref' }));
        })
        .replace(/\\([\\`*_~=^[\]()!|#{}+\-.>$@])/g, (_, ch) => keep(escapeHtml(ch)))
        .replace(/!\[([^\]]*)\]\((<[^>]+>|[^)\s]+)\)/g, (_, alt, src) => keep(
            `<img class="md2-inline-image" src="${escapeHtml(ctx.resolveAsset(src.replace(/^<|>$/g, '')))}" alt="${escapeHtml(alt)}">`
        ))
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
            const safeHref = SAFE_HREF.test(href) ? href : '#';
            return keep(`<a href="${escapeHtml(safeHref)}">`) + label + keep('</a>');
        })
        .replace(/<(https?:\/\/[^>\s]+)>/g, (_, url) => keep(`<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`))
        .replace(/(^|[\s(\u0000])(-?)@([A-Za-z0-9_][\w:./-]*[\w])/g, (whole, before, minus, key) => (
            before + keep(ctx.defer({ type: 'at', refs: [{ key, suppress: minus === '-', locator: '' }], narrative: true, literal: `${minus}@${key}` }))
        ));

    result = escapeHtml(result);

    for (const rule of INLINE_RULES) {
        result = result.replace(rule.regex, rule.render);
    }

    result = result.replace(/(\\| {2,})\n/g, '<br>');

    while (result.includes('\u0000')) {
        result = result.replace(PLACEHOLDER, (_, index) => stash[Number(index)]);
    }

    return result;
}

module.exports = { renderInline };
