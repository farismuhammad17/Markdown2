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

const DEFAULT_PAGE_CONFIG = {
    width: '210mm',
    height: '297mm',
    'margin-top': '20mm',
    'margin-right': '20mm',
    'margin-bottom': '20mm',
    'margin-left': '20mm',
    'border-width': '0px',
    'border-color': '#000000',
    'border-style': 'solid',
    'font-family': '"Computer Modern Serif", serif',
    'font-size': '10pt',
    'line-height': '1.5',
    'text-align': 'left',
    background: '#ffffff',
    color: '#111111',
    'page-numbers': 'none',
    'page-number-format': '\\page',
    'first-page-number': '1',
    'citation-style': 'apa',
    'references-title': 'References',
    'toc-title': 'Contents',
    'toc-depth': '3',
    'abstract-title': 'Abstract',
    'number-sections': 'false',
    'number-figures': 'true',
    'number-tables': 'true',
    'number-equations': 'false',
    'figure-prefix': 'Figure',
    'table-prefix': 'Table',
    'equation-prefix': 'Equation',
    'section-prefix': 'Section'
};

const PAPER_SIZES = {
    a3: ['297mm', '420mm'],
    a4: ['210mm', '297mm'],
    a5: ['148mm', '210mm'],
    b5: ['176mm', '250mm'],
    letter: ['8.5in', '11in'],
    legal: ['8.5in', '14in']
};

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const PAGE_HEADER = /^PAGE\s+(\d+)\s*:\s*$/i;

function expandPaperSize(cfg, fallback) {
    const size = cfg.size && PAPER_SIZES[cfg.size.toLowerCase()];
    const landscape = (cfg.orientation || '').toLowerCase() === 'landscape';

    if (size) {
        cfg.width = cfg.width || size[0];
        cfg.height = cfg.height || size[1];
    }

    if (landscape) {
        const width = cfg.width || fallback.width;
        const height = cfg.height || fallback.height;
        cfg.width = height;
        cfg.height = width;
    }

    delete cfg.size;
    delete cfg.orientation;
    return cfg;
}

function documentDate(value) {
    if (!value || value.toLowerCase() !== 'today') return value || '';
    return new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

function parseFrontmatter(rawText) {
    const match = rawText.match(FRONTMATTER);
    const globalCfg = {};
    const pageOverrides = {};
    const macros = {};

    if (!match) {
        return { global: { ...DEFAULT_PAGE_CONFIG }, pages: pageOverrides, macros, body: rawText };
    }

    let currentPage = null;

    for (const rawLine of match[1].split(/\r?\n/)) {
        if (!rawLine.trim()) continue;

        const pageHeader = rawLine.match(PAGE_HEADER);
        if (pageHeader) {
            currentPage = parseInt(pageHeader[1], 10);
            pageOverrides[currentPage] = pageOverrides[currentPage] || {};
            continue;
        }

        if (!/^\s+/.test(rawLine)) currentPage = null;

        const colonIdx = rawLine.indexOf(':');
        if (colonIdx === -1) continue;

        const rawKey = rawLine.slice(0, colonIdx).trim();
        const key = rawKey.toLowerCase();
        const val = rawLine.slice(colonIdx + 1).trim();
        if (!key || !val) continue;

        if (rawKey.startsWith('\\')) {
            macros[rawKey] = val;
            continue;
        }

        if (currentPage !== null) pageOverrides[currentPage][key] = val;
        else globalCfg[key] = val;
    }

    const resolvedGlobal = { ...DEFAULT_PAGE_CONFIG, ...expandPaperSize(globalCfg, DEFAULT_PAGE_CONFIG) };

    for (const page of Object.keys(pageOverrides)) {
        expandPaperSize(pageOverrides[page], resolvedGlobal);
    }

    return {
        global: resolvedGlobal,
        pages: pageOverrides,
        macros,
        body: rawText.slice(match[0].length)
    };
}

module.exports = { parseFrontmatter, documentDate, DEFAULT_PAGE_CONFIG };
