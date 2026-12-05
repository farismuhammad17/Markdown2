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

const CHART_TYPES = new Set(['bar', 'line', 'area', 'pie', 'donut']);
const RESERVED = new Set([
    'title', 'labels', 'x', 'x-label', 'y-label', 'height', 'width', 'legend',
    'min', 'max', 'caption', 'colors', 'stacked', 'label'
]);
const BAR_GAP = 2;
const MAX_BAR_WIDTH = 56;

function barPath(x, width, base, end, radius) {
    const r = Math.min(radius, width / 2, Math.abs(end - base));
    const dir = end < base ? 1 : -1;
    const p = svg.round;
    return `M${p(x)},${p(base)}V${p(end + dir * r)}Q${p(x)},${p(end)} ${p(x + r)},${p(end)}`
        + `H${p(x + width - r)}Q${p(x + width)},${p(end)} ${p(x + width)},${p(end + dir * r)}V${p(base)}Z`;
}

function valueDomain(series, stacked, options) {
    let min = 0;
    let max = 0;

    if (stacked) {
        const count = Math.max(...series.map(s => s.values.length));
        for (let i = 0; i < count; i++) {
            let positive = 0;
            let negative = 0;
            for (const s of series) {
                const v = s.values[i] || 0;
                if (v >= 0) positive += v;
                else negative += v;
            }
            max = Math.max(max, positive);
            min = Math.min(min, negative);
        }
    } else {
        for (const s of series) {
            min = Math.min(min, ...s.values);
            max = Math.max(max, ...s.values);
        }
    }

    if (options.min !== undefined && Number.isFinite(Number(options.min))) min = Number(options.min);
    if (options.max !== undefined && Number.isFinite(Number(options.max))) max = Number(options.max);
    return svg.niceTicks(min, max);
}

function xAxisLabels(labels, plot, positionOf, band) {
    const longest = Math.max(...labels.map(l => l.length)) * svg.CHAR_WIDTH;
    const every = Math.max(1, Math.ceil((longest + 8) / band));

    return labels.map((label, i) => (i % every === 0
        ? svg.text(positionOf(i), plot.bottom + 16, label, { anchor: 'middle', size: 10 })
        : '')).join('');
}

function renderBars(ctx) {
    const { plot, series, labels, colors, scaleY, stacked } = ctx;
    const count = labels.length;
    const band = plot.width / count;
    const groupWidth = Math.min(band * 0.75, (stacked ? 1 : series.length) * MAX_BAR_WIDTH);
    const barWidth = stacked ? groupWidth : groupWidth / series.length;
    const zero = scaleY(0);
    const offsets = Array.from({ length: count }, () => ({ positive: 0, negative: 0 }));

    let body = '';
    series.forEach((s, si) => {
        for (let i = 0; i < count; i++) {
            const value = s.values[i];
            if (value === undefined) continue;

            const groupX = plot.left + i * band + (band - groupWidth) / 2;
            const x = stacked ? groupX : groupX + si * barWidth;
            let base = 0;
            if (stacked) {
                const key = value >= 0 ? 'positive' : 'negative';
                base = offsets[i][key];
                offsets[i][key] += value;
            }

            const tooltip = `${labels[i]} · ${s.name}: ${svg.formatNumber(value)}`;
            body += `<path d="${barPath(x + BAR_GAP / 2, barWidth - BAR_GAP, scaleY(base), scaleY(base + value), 4)}"`
                + ` fill="${colors[si]}"><title>${svg.escapeHtml(tooltip)}</title></path>`;
        }
    });

    body += `<line x1="${plot.left}" x2="${plot.right}" y1="${svg.round(zero)}" y2="${svg.round(zero)}" stroke="${svg.AXIS_COLOR}"/>`;
    body += xAxisLabels(labels, plot, i => plot.left + (i + 0.5) * band, band);
    return body;
}

function renderLines(ctx, filled) {
    const { plot, series, labels, colors, scaleY } = ctx;
    const count = labels.length;
    const step = count > 1 ? plot.width / (count - 1) : 0;
    const xOf = i => (count > 1 ? plot.left + i * step : plot.left + plot.width / 2);
    const baseline = scaleY(Math.max(ctx.domain.min, Math.min(0, ctx.domain.max)));
    const showMarkers = count <= 24;

    let body = '';
    series.forEach((s, si) => {
        const points = s.values.slice(0, count).map((v, i) => [svg.round(xOf(i)), svg.round(scaleY(v))]);
        if (!points.length) return;

        const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
        if (filled) {
            const area = `${line}L${points[points.length - 1][0]},${svg.round(baseline)}L${points[0][0]},${svg.round(baseline)}Z`;
            body += `<path d="${area}" fill="${colors[si]}" fill-opacity="0.16"/>`;
        }
        body += `<path d="${line}" fill="none" stroke="${colors[si]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;

        if (showMarkers) {
            points.forEach(([x, y], i) => {
                const tooltip = `${labels[i]} · ${s.name}: ${svg.formatNumber(s.values[i])}`;
                body += `<circle cx="${x}" cy="${y}" r="4" fill="${colors[si]}" stroke="#fff" stroke-width="2">`
                    + `<title>${svg.escapeHtml(tooltip)}</title></circle>`;
            });
        }
    });

    body += xAxisLabels(labels, plot, xOf, count > 1 ? step : plot.width);
    return body;
}

function arcPath(cx, cy, radius, inner, start, end) {
    const p = svg.round;
    const large = end - start > Math.PI ? 1 : 0;
    const point = (r, angle) => [cx + r * Math.sin(angle), cy - r * Math.cos(angle)];
    const [x1, y1] = point(radius, start);
    const [x2, y2] = point(radius, end);

    if (inner <= 0) {
        return `M${p(cx)},${p(cy)}L${p(x1)},${p(y1)}A${radius},${radius} 0 ${large} 1 ${p(x2)},${p(y2)}Z`;
    }

    const [x3, y3] = point(inner, end);
    const [x4, y4] = point(inner, start);
    return `M${p(x1)},${p(y1)}A${radius},${radius} 0 ${large} 1 ${p(x2)},${p(y2)}`
        + `L${p(x3)},${p(y3)}A${inner},${inner} 0 ${large} 0 ${p(x4)},${p(y4)}Z`;
}

function renderPie(options, series, labels, colors, donut) {
    const values = series[0].values;
    if (values.some(v => v < 0)) throw new Error('pie charts cannot show negative values');

    const total = values.reduce((sum, v) => sum + v, 0);
    if (total === 0) throw new Error('pie chart values add up to zero');

    const height = Number(options.height) || 280;
    const top = options.title ? 44 : 16;
    const radius = Math.min((height - top - 16) / 2, 130);
    const cx = svg.VIEW_WIDTH * 0.32;
    const cy = top + (height - top - 16) / 2;
    const inner = donut ? radius * 0.58 : 0;

    let body = '';
    if (options.title) {
        body += svg.text(svg.VIEW_WIDTH / 2, 24, options.title, { anchor: 'middle', size: 15, color: svg.TEXT_PRIMARY, weight: 'bold' });
    }

    let angle = 0;
    values.forEach((value, i) => {
        if (value === 0) return;
        const sweep = (value / total) * Math.PI * 2;
        const end = sweep >= Math.PI * 2 - 1e-6 ? angle + Math.PI * 2 - 1e-4 : angle + sweep;
        const tooltip = `${labels[i]}: ${svg.formatNumber(value)} (${((value / total) * 100).toFixed(1)}%)`;
        body += `<path d="${arcPath(cx, cy, radius, inner, angle, end)}" fill="${colors[i % colors.length]}"`
            + ` stroke="#fff" stroke-width="2" stroke-linejoin="round"><title>${svg.escapeHtml(tooltip)}</title></path>`;
        angle += sweep;
    });

    if (svg.isOn(options.legend)) {
        const legendX = svg.VIEW_WIDTH * 0.6;
        const legendTop = cy - (values.length * 22) / 2 + 11;
        values.forEach((value, i) => {
            const y = legendTop + i * 22;
            const percent = `${((value / total) * 100).toFixed(1)}%`;
            body += `<rect x="${legendX}" y="${svg.round(y - 9)}" width="12" height="12" rx="3" fill="${colors[i % colors.length]}"/>`;
            body += svg.text(legendX + 20, y + 1, labels[i], { color: svg.TEXT_PRIMARY });
            body += svg.text(svg.VIEW_WIDTH - 18, y + 1, `${svg.formatNumber(value)} · ${percent}`, { anchor: 'end' });
        });
    }

    return svg.wrapSvg(body, height, options);
}

function renderChart(args, lines) {
    const type = (args.split(/\s+/)[0] || 'bar').toLowerCase();
    if (!CHART_TYPES.has(type)) {
        throw new Error(`unknown chart type "${type}" (use ${[...CHART_TYPES].join(', ')})`);
    }

    const { options, entries } = svg.parseKeyValueLines(lines, RESERVED);
    const series = entries.map(({ key, value }) => ({ name: key, values: svg.parseNumberList(value, key) }));
    if (!series.length) throw new Error('add at least one data line, e.g. "Sales: 4, 8, 15"');

    const longest = Math.max(...series.map(s => s.values.length));
    const given = svg.splitList(options.labels || options.x || '');
    const labels = Array.from({ length: longest }, (_, i) => given[i] || String(i + 1));
    const colors = svg.resolveColors(options.colors);

    if (type === 'pie' || type === 'donut') return renderPie(options, series, labels, colors, type === 'donut');

    const height = Number(options.height) || 320;
    const stacked = type === 'bar' && svg.isOn(options.stacked, false);
    const legendNames = svg.isOn(options.legend) ? series.map(s => s.name) : [];
    const { plot, svg: frame } = svg.chartFrame({
        title: options.title,
        xLabel: options['x-label'],
        yLabel: options['y-label'],
        legendNames,
        colors,
        height
    });

    const domain = valueDomain(series, stacked, options);
    const scaleY = svg.linearScale(domain.min, domain.max, plot.bottom, plot.top);
    const ctx = { plot, series, labels, colors, scaleY, domain, stacked };

    let body = frame + svg.horizontalGrid(plot, domain.ticks, scaleY);
    body += type === 'bar' ? renderBars(ctx) : renderLines(ctx, type === 'area');

    return svg.wrapSvg(body, height, options);
}

module.exports = { renderChart };
