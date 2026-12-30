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

const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');

const STYLES_DIR = path.join(__dirname, '..', '..', 'styles');
const KATEX_DIST = path.join(__dirname, '..', '..', '..', '..', 'node_modules', 'katex', 'dist');
const MIME_TYPES = {
    '.otf': 'font/otf',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.bmp': 'image/bmp'
};

const STANDALONE_CSS = `
body { margin: 0; padding: 32px 0; background: #2b2b2b; display: flex; flex-direction: column; align-items: center; gap: 24px; }
:root { --page-zoom: 1; }
@media print { body { padding: 0; background: #fff; display: block; } }
`;

async function inlineBlob(src) {
    const blob = await (await fetch(src)).blob();
    return `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
}

async function inlineImage(src) {
    if (src.startsWith('blob:')) return inlineBlob(src);
    if (!src.startsWith('file:')) return src;
    try {
        const filePath = fileURLToPath(src);
        const mime = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
        return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
    } catch {
        return src;
    }
}

function dataUri(filePath) {
    const mime = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

function embedCssUrls(css, cssDir) {
    return css.replace(/url\((['"]?)([^'")]+)\1\)/g, (whole, quote, url) => {
        if (/^(data:|https?:)/.test(url)) return whole;
        try {
            return `url("${dataUri(path.resolve(cssDir, url))}")`;
        } catch {
            return whole;
        }
    });
}

function usedFontFaces(css, pagesHtml) {
    return css
        .split(/(?=@font-face)/)
        .filter(rule => {
            const family = rule.match(/font-family:\s*"([^"]+)"/);
            return family && pagesHtml.includes(family[1]);
        })
        .join('');
}

function fontCss(pagesHtml) {
    const fonts = usedFontFaces(fs.readFileSync(path.join(STYLES_DIR, 'fonts.css'), 'utf-8'), pagesHtml);
    let css = embedCssUrls(fonts, STYLES_DIR);

    if (pagesHtml.includes('class="katex')) {
        try {
            const katexCss = fs.readFileSync(path.join(KATEX_DIST, 'katex.min.css'), 'utf-8')
                .replace(/,url\([^)]*\.(woff|ttf)\) format\("(woff|truetype)"\)/g, '');
            css += '\n' + embedCssUrls(katexCss, KATEX_DIST);
        } catch {
            css += '';
        }
    }

    return css;
}

async function buildStandaloneHtml(pagesHtml, title) {
    const template = document.createElement('template');
    template.innerHTML = pagesHtml;
    for (const img of template.content.querySelectorAll('img')) {
        img.setAttribute('src', await inlineImage(img.getAttribute('src') || ''));
    }

    const pageCss = fs.readFileSync(path.join(STYLES_DIR, 'page.css'), 'utf-8');
    const printCss = fs.readFileSync(path.join(STYLES_DIR, 'print.css'), 'utf-8');
    const printSize = document.getElementById('dynamic-print-size');
    const safeTitle = title.replace(/[<&]/g, ch => (ch === '<' ? '&lt;' : '&amp;'));

    return `<!DOCTYPE html>
<html>
    <head>
        <meta charset="UTF-8">
        <title>${safeTitle}</title>
        <style>
${fontCss(pagesHtml)}
${pageCss}
${printCss}
${STANDALONE_CSS}
${printSize ? printSize.textContent : ''}
        </style>
    </head>
    <body>
${template.innerHTML}
    </body>
</html>
`;
}

module.exports = { buildStandaloneHtml };
