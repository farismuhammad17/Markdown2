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

const svg = require('./svg');
const { compileExpression } = require('./expression');

const RESERVED = new Set([
    'title', 'x', 'y', 'x-label', 'y-label', 'height', 'width', 'legend',
    'caption', 'colors', 'grid', 'samples', 'label'
]);
const FUNCTION_LINE = /^(?:([a-z]\w*)\s*\(\s*x\s*\)|y)\s*=\s*(.+)$/i;
const COORD_LIMIT = 1e4;

let clipCounter = 0;

function parseRange(value, fallback) {
    if (!value) return fallback;
    const parts = svg.splitList(value).map(part => compileExpression(part)(0));
    if (parts.length !== 2 || !parts.every(Number.isFinite) || parts[0] >= parts[1]) {
        throw new Error(`range "${value}" should look like "-10, 10"`);
    }
    return parts;
}

function autoRange(samples) {
    const values = samples.flat().filter(Number.isFinite).sort((a, b) => a - b);
    if (!values.length) return [-1, 1];

    const pick = q => values[Math.floor(q * (values.length - 1))];
    let min = values[0];
    let max = values[values.length - 1];
    const robustMin = pick(0.03);
    const robustMax = pick(0.97);

    if (max - min > 8 * (robustMax - robustMin || 1)) {
        min = robustMin;
        max = robustMax;
    }

    const pad = (max - min) * 0.08 || 1;
    return [min - pad, max + pad];
}

function tracePath(xs, ys, scaleX, scaleY, yRange) {
    const span = yRange[1] - yRange[0];
    let path = '';
    let penDown = false;

    for (let i = 0; i < xs.length; i++) {
        const y = ys[i];
        const jump = i > 0 && Number.isFinite(ys[i - 1]) && Math.abs(y - ys[i - 1]) > span * 1.5;

        if (!Number.isFinite(y) || jump) {
            penDown = false;
            if (!Number.isFinite(y)) continue;
        }

        const px = svg.round(scaleX(xs[i]));
        const py = svg.round(Math.max(-COORD_LIMIT, Math.min(COORD_LIMIT, scaleY(y))));
        path += `${penDown ? 'L' : 'M'}${px},${py}`;
        penDown = true;
    }

    return path;
}

function renderPlot(args, lines) {
    const { options, entries } = svg.parseKeyValueLines(
        lines.map(line => line.replace(FUNCTION_LINE, (m, name, expr) => `${name || 'y'}(x): ${expr}`)),
        RESERVED
    );

    const functions = entries.map(({ key, value }) => ({
        label: key === 'y(x)' ? `y = ${value}` : /^[a-z]\w*\(x\)$/i.test(key) ? `${key} = ${value}` : key,
        fn: compileExpression(value)
    }));
    if (!functions.length) throw new Error('add at least one function, e.g. "f(x) = sin(x)"');

    const xRange = parseRange(options.x, [-10, 10]);
    const sampleCount = Math.min(2000, Math.max(50, Number(options.samples) || 480));
    const xs = Array.from({ length: sampleCount + 1 }, (_, i) => xRange[0] + (i / sampleCount) * (xRange[1] - xRange[0]));
    const samples = functions.map(({ fn }) => xs.map(x => fn(x)));
    const yRange = parseRange(options.y, null) || autoRange(samples);

    const height = Number(options.height) || 320;
    const colors = svg.resolveColors(options.colors);
    const showLegend = svg.isOn(options.legend) && (functions.length > 1 || options.legend !== undefined);
    const { plot, svg: frame } = svg.chartFrame({
        title: options.title,
        xLabel: options['x-label'],
        yLabel: options['y-label'],
        legendNames: showLegend ? functions.map(f => f.label) : [],
        colors,
        height
    });

    const xTicks = svg.niceTicks(xRange[0], xRange[1], 8).ticks.filter(t => t >= xRange[0] && t <= xRange[1]);
    const yTicks = svg.niceTicks(yRange[0], yRange[1], 6).ticks.filter(t => t >= yRange[0] && t <= yRange[1]);
    const scaleX = svg.linearScale(xRange[0], xRange[1], plot.left, plot.right);
    const scaleY = svg.linearScale(yRange[0], yRange[1], plot.bottom, plot.top);
    const clipId = `md2-plot-clip-${++clipCounter}`;

    let body = frame;
    body += `<clipPath id="${clipId}"><rect x="${plot.left}" y="${plot.top}" width="${plot.width}" height="${plot.height}"/></clipPath>`;

    if (svg.isOn(options.grid)) {
        for (const t of xTicks) {
            const x = svg.round(scaleX(t));
            body += `<line x1="${x}" x2="${x}" y1="${plot.top}" y2="${plot.bottom}" stroke="${svg.GRID_COLOR}"/>`;
        }
        for (const t of yTicks) {
            const y = svg.round(scaleY(t));
            body += `<line x1="${plot.left}" x2="${plot.right}" y1="${y}" y2="${y}" stroke="${svg.GRID_COLOR}"/>`;
        }
    }

    const axisX = svg.round(scaleY(Math.max(yRange[0], Math.min(0, yRange[1]))));
    const axisY = svg.round(scaleX(Math.max(xRange[0], Math.min(0, xRange[1]))));
    body += `<line x1="${plot.left}" x2="${plot.right}" y1="${axisX}" y2="${axisX}" stroke="${svg.AXIS_COLOR}"/>`;
    body += `<line x1="${axisY}" x2="${axisY}" y1="${plot.top}" y2="${plot.bottom}" stroke="${svg.AXIS_COLOR}"/>`;
    body += `<rect x="${plot.left}" y="${plot.top}" width="${plot.width}" height="${plot.height}" fill="none" stroke="${svg.GRID_COLOR}"/>`;

    for (const t of xTicks) {
        body += svg.text(scaleX(t), plot.bottom + 16, svg.formatNumber(t), { anchor: 'middle', size: 10 });
    }
    for (const t of yTicks) {
        body += svg.text(plot.left - 8, scaleY(t) + 4, svg.formatNumber(t), { anchor: 'end', size: 10 });
    }

    body += `<g clip-path="url(#${clipId})">`;
    functions.forEach((f, i) => {
        const path = tracePath(xs, samples[i], scaleX, scaleY, yRange);
        body += `<path d="${path}" fill="none" stroke="${colors[i]}" stroke-width="2" stroke-linejoin="round"`
            + ` stroke-linecap="round"><title>${svg.escapeHtml(f.label)}</title></path>`;
    });
    body += '</g>';

    return svg.wrapSvg(body, height, options);
}

module.exports = { renderPlot };
