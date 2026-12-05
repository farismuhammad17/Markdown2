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

const { resolveAsset } = require('../util/assets');
const { escapeHtml } = require('../util/html');

const TOKEN = '\u0002';

function flag(value) {
    return /^(true|on|yes|1|all)$/i.test(String(value || '').trim());
}

function createContext({ config, macros, baseDir }) {
    const counters = { figure: 0, table: 0, equation: 0 };
    const usedIds = new Set();

    const ctx = {
        config,
        baseDir,
        macros: { ...macros },
        macroKey: JSON.stringify(macros),
        deferred: [],
        labels: new Map(),
        headings: [],
        sectionCounters: [0, 0, 0, 0, 0, 0],
        footnoteDefinitions: new Map(),
        bibliographySources: [],

        resolveAsset: src => resolveAsset(src, baseDir),

        defer(item) {
            return `${TOKEN}${ctx.deferred.push(item) - 1}${TOKEN}`;
        },

        uniqueId(base) {
            const clean = base || 'section';
            let id = clean;
            for (let i = 2; usedIds.has(id); i++) id = `${clean}-${i}`;
            usedIds.add(id);
            return id;
        },

        register(kind, label, extra = {}) {
            const number = kind in counters ? ++counters[kind] : null;
            if (label) {
                usedIds.add(label);
                ctx.labels.set(label, { kind, number, id: label, ...extra });
            }
            return number;
        },

        figure({ body, caption = '', label = null, style = '' }) {
            const numbered = flag(config['number-figures']) && (caption || label);
            const number = numbered || label ? ctx.register('figure', label) : null;
            const id = label ? ` id="${escapeHtml(label)}"` : '';
            let captionHtml = '';

            if (numbered) {
                const prefix = `${escapeHtml(config['figure-prefix'])} ${number}${caption ? ':' : ''}`;
                captionHtml = `<figcaption><span class="md2-caption-label">${prefix}</span>${caption ? ` ${caption}` : ''}</figcaption>`;
            } else if (caption) {
                captionHtml = `<figcaption>${caption}</figcaption>`;
            }

            return `<figure class="md2-figure"${id}${style ? ` style="${style}"` : ''}>${body}${captionHtml}</figure>`;
        },

        tableCaption(caption, label) {
            const numbered = flag(config['number-tables']) && (caption || label);
            const number = numbered || label ? ctx.register('table', label) : null;
            if (numbered) {
                const prefix = `${escapeHtml(config['table-prefix'])} ${number}${caption ? ':' : ''}`;
                return `<caption><span class="md2-caption-label">${prefix}</span>${caption ? ` ${caption}` : ''}</caption>`;
            }
            return caption ? `<caption>${caption}</caption>` : '';
        }
    };

    return ctx;
}

module.exports = { createContext, flag, TOKEN };
