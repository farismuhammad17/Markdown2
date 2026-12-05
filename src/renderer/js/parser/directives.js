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

const { renderChart } = require('../charts/chart');
const { renderPlot } = require('../charts/plot');
const { renderInline } = require('./inline');
const { escapeHtml, cssLength } = require('../util/html');

const CALLOUTS = new Set(['note', 'tip', 'warning', 'important']);
const ALIGN_BLOCKS = new Set(['left', 'center', 'right', 'justify']);
const COLUMN_SEPARATOR = /^\s*\+\+\+\s*$/;
const ARGUMENT_LABEL = /\{#([\w:.-]+)\}/;
const chartCache = new Map();

function cachedChart(render, name, args, body) {
    const key = `${name}\u0001${args}\u0001${body.join('\n')}`;
    if (!chartCache.has(key)) {
        if (chartCache.size > 200) chartCache.clear();
        chartCache.set(key, render(args, body));
    }
    return chartCache.get(key);
}

function errorBlock(message) {
    return `<div class="md2-error">${escapeHtml(message)}</div>`;
}

function splitColumns(lines) {
    const columns = [[]];
    let depth = 0;

    for (const line of lines) {
        if (/^:::\s*[\w-]+/.test(line)) depth++;
        else if (/^:::\s*$/.test(line)) depth--;

        if (depth === 0 && COLUMN_SEPARATOR.test(line)) columns.push([]);
        else columns[columns.length - 1].push(line);
    }

    return columns;
}

function columnTemplate(args, count) {
    const ratios = args.split(/\s+/).map(Number).filter(n => n > 0);
    if (ratios.length === count) return ratios.map(r => `${r}fr`).join(' ');
    return `repeat(${count}, 1fr)`;
}

function chartFigure({ svg, options }, label, ctx) {
    const width = cssLength(options.width);
    return ctx.figure({
        body: svg,
        caption: options.caption ? renderInline(options.caption, ctx) : '',
        label: label || options.label || null,
        style: width ? `width: ${width}; margin-left: auto; margin-right: auto;` : ''
    });
}

function abstractBlock(body, ctx, renderBlocks) {
    const keywords = ctx.config.keywords
        ? `<p class="md2-keywords"><strong>Keywords:</strong> ${renderInline(ctx.config.keywords, ctx)}</p>`
        : '';
    return `<div class="md2-abstract"><div class="md2-abstract-title">${escapeHtml(ctx.config['abstract-title'])}</div>`
        + `${renderBlocks(body, ctx)}${keywords}</div>`;
}

function renderDirective(name, rawArgs, body, ctx, renderBlocks) {
    const labelMatch = rawArgs.match(ARGUMENT_LABEL);
    const label = labelMatch ? labelMatch[1] : null;
    const args = rawArgs.replace(ARGUMENT_LABEL, '').trim();

    try {
        if (name === 'chart') return chartFigure(cachedChart(renderChart, name, args, body), label, ctx);
        if (name === 'plot') return chartFigure(cachedChart(renderPlot, name, args, body), label, ctx);

        if (name === 'bibliography') {
            ctx.bibliographySources.push(body.join('\n'));
            return null;
        }

        if (name === 'abstract') return abstractBlock(body, ctx, renderBlocks);

        if (ALIGN_BLOCKS.has(name)) {
            return `<div class="md2-align" style="text-align: ${name};">${renderBlocks(body, ctx)}</div>`;
        }

        if (CALLOUTS.has(name)) {
            const title = args ? renderInline(args, ctx) : escapeHtml(name.charAt(0).toUpperCase() + name.slice(1));
            return `<div class="md2-callout ${name}"><div class="md2-callout-title">${title}</div>`
                + `${renderBlocks(body, ctx)}</div>`;
        }

        if (name === 'columns') {
            const columns = splitColumns(body);
            const content = columns.map(col => `<div class="md2-column">${renderBlocks(col, ctx)}</div>`).join('');
            return `<div class="md2-columns" style="grid-template-columns: ${columnTemplate(args, columns.length)};">`
                + `${content}</div>`;
        }

        return errorBlock(`Unknown block "::: ${name}"`);
    } catch (err) {
        return errorBlock(`::: ${name} — ${err.message}`);
    }
}

module.exports = { renderDirective };
