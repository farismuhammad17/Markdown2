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

const ESCAPES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
};

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, ch => ESCAPES[ch]);
}

function parseAttributes(text) {
    const attrs = {};
    if (!text) return attrs;

    const pattern = /([\w-]+)\s*=\s*(?:"([^"]*)"|([^\s}]+))/g;
    let match;
    while ((match = pattern.exec(text)) !== null) {
        attrs[match[1].toLowerCase()] = match[2] !== undefined ? match[2] : match[3];
    }

    const id = text.match(/(?:^|[\s{])#([\w:.-]+)/);
    if (id) attrs.id = id[1];
    if (/(?:^|[\s{])(-|\.unnumbered)(?=[\s}]|$)/.test(text)) attrs.unnumbered = true;
    return attrs;
}

function cssLength(value) {
    if (!value) return null;
    const trimmed = String(value).trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) return `${trimmed}px`;
    if (/^\d+(\.\d+)?(%|px|mm|cm|in|pt|em|rem)$/.test(trimmed)) return trimmed;
    return null;
}

function errorBox(message, { inline = false, detail = '' } = {}) {
    const tag = inline ? 'span' : 'div';
    const detailHtml = detail ? `<${tag} class="md2-error-detail">${escapeHtml(detail)}</${tag}>` : '';
    return `<${tag} class="md2-error${inline ? ' inline' : ''}" title="${escapeHtml(message)}">${escapeHtml(message)}${detailHtml}</${tag}>`;
}

module.exports = { escapeHtml, parseAttributes, cssLength, errorBox };
