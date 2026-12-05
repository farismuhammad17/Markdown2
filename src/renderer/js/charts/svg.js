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

const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

const VIEW_WIDTH = 640;
const TEXT_PRIMARY = '#1a1a1a';
const TEXT_SECONDARY = '#5a5a5a';
const GRID_COLOR = '#e4e4e4';
const AXIS_COLOR = '#8a8a8a';
const CHAR_WIDTH = 6.4;

function round(value) {
    return Math.round(value * 100) / 100;
}

function trimNumber(value, digits) {
    return String(Number(value.toFixed(digits)));
}

function formatNumber(value) {
    const abs = Math.abs(value);
    if (abs >= 1e9) return `${trimNumber(value / 1e9, 1)}B`;
    if (abs >= 1e6) return `${trimNumber(value / 1e6, 1)}M`;
    if (abs >= 1e4) return `${trimNumber(value / 1e3, 1)}k`;
    return String(Number(value.toPrecision(6)));
}

function niceTicks(min, max, count = 5) {
    if (min === max) {
        min -= 1;
        max += 1;
    }

    const rawStep = (max - min) / count;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const normalized = rawStep / magnitude;
    const step = (normalized < 1.5 ? 1 : normalized < 3 ? 2 : normalized < 7 ? 5 : 10) * magnitude;

    const start = Math.floor(min / step) * step;
    const end = Math.ceil(max / step) * step;
    const ticks = [];

    for (let value = start; value <= end + step / 2; value += step) {
        ticks.push(Number(value.toPrecision(12)));
    }

    return { ticks, min: start, max: end };
}

function linearScale(domainMin, domainMax, rangeMin, rangeMax) {
    const span = domainMax - domainMin || 1;
    return value => rangeMin + ((value - domainMin) / span) * (rangeMax - rangeMin);
}

function text(x, y, content, { anchor = 'start', size = 11, color = TEXT_SECONDARY, weight = 'normal', rotate = 0 } = {}) {
    const transform = rotate ? ` transform="rotate(${rotate} ${round(x)} ${round(y)})"` : '';
    return `<text x="${round(x)}" y="${round(y)}" font-size="${size}" fill="${color}" text-anchor="${anchor}"`
        + ` font-weight="${weight}"${transform}>${escapeHtml(content)}</text>`;
}

function layoutLegend(names, maxWidth) {
    const rows = [[]];
    let cursor = 0;

    for (const [index, name] of names.entries()) {
        const width = 18 + name.length * CHAR_WIDTH + 18;
        if (cursor + width > maxWidth && rows[rows.length - 1].length > 0) {
            rows.push([]);
            cursor = 0;
        }
        rows[rows.length - 1].push({ index, name, x: cursor });
        cursor += width;
    }

    return rows;
}

function renderLegend(rows, x, y, colors) {
    let svg = '';
    rows.forEach((row, rowIndex) => {
        const rowY = y + rowIndex * 20;
        for (const item of row) {
            svg += `<rect x="${round(x + item.x)}" y="${rowY - 9}" width="12" height="12" rx="3" fill="${colors[item.index]}"/>`;
            svg += text(x + item.x + 18, rowY + 1, item.name, { color: TEXT_PRIMARY });
        }
    });
    return svg;
}

function chartFrame({ title, xLabel, yLabel, legendNames, colors, height }) {
    const legendRows = legendNames.length > 1 ? layoutLegend(legendNames, VIEW_WIDTH - 32) : [];
    const top = 14 + (title ? 26 : 0) + legendRows.length * 20;
    const plot = {
        left: 52 + (yLabel ? 18 : 0),
        right: VIEW_WIDTH - 18,
        top: top + 6,
        bottom: height - 28 - (xLabel ? 18 : 0)
    };
    plot.width = plot.right - plot.left;
    plot.height = plot.bottom - plot.top;

    let svg = '';
    if (title) svg += text(VIEW_WIDTH / 2, 24, title, { anchor: 'middle', size: 15, color: TEXT_PRIMARY, weight: 'bold' });
    if (legendRows.length) svg += renderLegend(legendRows, 18, 14 + (title ? 26 : 0) + 6, colors);
    if (xLabel) svg += text(plot.left + plot.width / 2, height - 8, xLabel, { anchor: 'middle', size: 12 });
    if (yLabel) svg += text(16, plot.top + plot.height / 2, yLabel, { anchor: 'middle', size: 12, rotate: -90 });

    return { plot, svg };
}

function horizontalGrid(plot, ticks, scaleY) {
    return ticks.map(tick => {
        const y = round(scaleY(tick));
        return `<line x1="${plot.left}" x2="${plot.right}" y1="${y}" y2="${y}" stroke="${GRID_COLOR}" stroke-width="1"/>`
            + text(plot.left - 8, y + 4, formatNumber(tick), { anchor: 'end', size: 10 });
    }).join('');
}

function wrapSvg(svgBody, height, options = {}) {
    const svg = `<svg viewBox="0 0 ${VIEW_WIDTH} ${height}" xmlns="http://www.w3.org/2000/svg" role="img">${svgBody}</svg>`;
    return { svg, options };
}

function parseKeyValueLines(lines, reservedKeys) {
    const options = {};
    const entries = [];

    for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith('//')) continue;

        const colon = line.indexOf(':');
        if (colon === -1) throw new Error(`expected "name: values" but found "${line}"`);

        const key = line.slice(0, colon).trim();
        const value = line.slice(colon + 1).trim();

        if (reservedKeys.has(key.toLowerCase())) options[key.toLowerCase()] = value;
        else entries.push({ key, value });
    }

    return { options, entries };
}

function splitList(value) {
    return value.split(',').map(item => item.trim()).filter(item => item !== '');
}

function parseNumberList(value, seriesName) {
    return splitList(value).map(item => {
        const number = Number(item);
        if (!Number.isFinite(number)) throw new Error(`"${item}" in "${seriesName}" is not a number`);
        return number;
    });
}

function resolveColors(option) {
    const custom = option ? splitList(option).filter(c => /^#[0-9a-f]{3,8}$/i.test(c)) : [];
    return custom.concat(PALETTE.slice(custom.length));
}

function isOn(value, fallback = true) {
    if (value === undefined) return fallback;
    return !/^(off|no|false|0|hide|none)$/i.test(value);
}

module.exports = {
    VIEW_WIDTH,
    TEXT_PRIMARY,
    TEXT_SECONDARY,
    AXIS_COLOR,
    GRID_COLOR,
    CHAR_WIDTH,
    round,
    formatNumber,
    niceTicks,
    linearScale,
    text,
    renderLegend,
    chartFrame,
    horizontalGrid,
    wrapSvg,
    parseKeyValueLines,
    splitList,
    parseNumberList,
    resolveColors,
    isOn,
    escapeHtml
};
