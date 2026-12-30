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

const CSS_VARIABLES = {
    width: '--page-width',
    height: '--page-height',
    'margin-top': '--margin-top',
    'margin-right': '--margin-right',
    'margin-bottom': '--margin-bottom',
    'margin-left': '--margin-left',
    'border-width': '--border-width',
    'border-color': '--border-color',
    'border-style': '--border-style',
    'font-family': '--page-font',
    'font-size': '--page-font-size',
    'line-height': '--page-line-height',
    'text-align': '--page-text-align',
    background: '--page-background',
    color: '--page-color'
};

const { documentDate } = require('../parser/frontmatter');
const { escapeHtml } = require('../util/html');

const SLOTS = ['left', 'center', 'right'];
const OFF = /^(off|false|no|0|none)$/i;

function pageConfig(documentConfig, pageNumber) {
    return { ...documentConfig.global, ...(documentConfig.pages[pageNumber] || {}) };
}

function createPageElement(documentConfig, pageNumber) {
    const page = document.createElement('div');
    page.className = 'page';
    page.dataset.page = pageNumber;

    const cfg = pageConfig(documentConfig, pageNumber);
    for (const [key, variable] of Object.entries(CSS_VARIABLES)) {
        if (cfg[key]) page.style.setProperty(variable, cfg[key]);
    }

    return page;
}

function isPdfPage(node) {
    return node instanceof Element && node.classList.contains('md2-pdf-page');
}

function turnIntoPdfPage(page, node) {
    page.classList.add('pdf-page');
    page.style.setProperty('--pdf-width', `${node.dataset.width}px`);
    page.style.setProperty('--pdf-height', `${node.dataset.height}px`);
    page.appendChild(node);
}

const SAFE_HREF = /^(https?:|mailto:|#)/i;
const BAND_FIELD = /\\(pages|page|title|author|date|section)\b|\{(n|page|total|pages|title|author|date|section)\}/g;
const FIELD_ALIASES = { n: 'page', total: 'pages' };

function firstPageNumber(documentConfig) {
    const value = parseInt(documentConfig.global['first-page-number'], 10);
    return Number.isFinite(value) ? value : 1;
}

function formatBandText(template, values) {
    const links = [];
    const keep = (label, href) => `\u0000${links.push({ label, href }) - 1}\u0000`;

    const format = text => escapeHtml(text)
        .replace(BAND_FIELD, (_, command, braced) => {
            const key = command || FIELD_ALIASES[braced] || braced;
            return escapeHtml(String(values[key] ?? ''));
        })
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>');

    const withLinks = template
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => keep(label, href))
        .replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, (_, href) => keep(href.replace(/^mailto:/, ''), href));

    return format(withLinks).replace(/\u0000(\d+)\u0000/g, (_, index) => {
        const { label, href } = links[Number(index)];
        return `<a href="${escapeHtml(SAFE_HREF.test(href) ? href : '#')}">${format(label)}</a>`;
    });
}

function bandSlots(cfg, band) {
    const slots = {};
    for (const slot of SLOTS) {
        if (cfg[`${band}-${slot}`]) slots[slot] = cfg[`${band}-${slot}`];
    }

    const legacy = (cfg['page-numbers'] || 'none').toLowerCase();
    if (band === 'footer' && SLOTS.includes(legacy) && !slots[legacy]) {
        slots[legacy] = cfg['page-number-format'];
    }
    return slots;
}

function addBand(page, band, slots, values, ruled) {
    if (!Object.keys(slots).length) return;

    const element = document.createElement('div');
    element.className = `page-${band}${ruled ? ' ruled' : ''}`;
    for (const slot of SLOTS) {
        const cell = document.createElement('div');
        cell.className = `page-band-${slot}`;
        if (slots[slot]) cell.innerHTML = formatBandText(slots[slot], values);
        element.appendChild(cell);
    }
    page.appendChild(element);
}

function decoratePages(pages, documentConfig) {
    const first = firstPageNumber(documentConfig);
    let section = '';

    pages.forEach((page, index) => {
        const number = index + 1;
        const cfg = pageConfig(documentConfig, number);
        const heading = page.querySelector('h1:not(.md2-toc-title), h2:not(.md2-toc-title)');
        if (heading) section = heading.textContent.trim();
        if (page.classList.contains('pdf-page')) return;

        const values = {
            page: first + index,
            pages: first + pages.length - 1,
            title: cfg.title || '',
            author: (cfg.author || '').split(';').map(name => name.trim()).filter(Boolean).join(', '),
            date: documentDate(cfg.date),
            section
        };

        if (!(number === 1 && OFF.test(cfg['first-page-header'] || ''))) {
            addBand(page, 'header', bandSlots(cfg, 'header'), values, /^(on|true|yes)$/i.test(cfg['header-line'] || ''));
        }
        if (!(number === 1 && OFF.test(cfg['first-page-footer'] || ''))) {
            addBand(page, 'footer', bandSlots(cfg, 'footer'), values, /^(on|true|yes)$/i.test(cfg['footer-line'] || ''));
        }
    });
}

function updatePrintPageSize(width, height) {
    let styleTag = document.getElementById('dynamic-print-size');
    if (!styleTag) {
        styleTag = document.createElement('style');
        styleTag.id = 'dynamic-print-size';
        document.head.appendChild(styleTag);
    }
    styleTag.textContent = `@media print { @page { size: ${width} ${height}; margin: 0; } }`;
}

module.exports = { createPageElement, isPdfPage, turnIntoPdfPage, decoratePages, updatePrintPageSize, firstPageNumber };
