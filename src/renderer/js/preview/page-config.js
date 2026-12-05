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

function formatBandText(template, values) {
    return escapeHtml(template)
        .replace(/\{(n|page|total|title|author|date|section)\}/g, (_, key) => escapeHtml(String(values[key === 'page' ? 'n' : key] ?? '')))
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>');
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
    const total = pages.length;
    let section = '';

    pages.forEach((page, index) => {
        const number = index + 1;
        const cfg = pageConfig(documentConfig, number);
        const heading = page.querySelector('h1:not(.md2-toc-title), h2:not(.md2-toc-title)');
        if (heading) section = heading.textContent.trim();

        const values = {
            n: number,
            total,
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

module.exports = { createPageElement, decoratePages, updatePrintPageSize };
