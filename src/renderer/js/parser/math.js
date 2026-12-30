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

const { errorBox } = require('../util/html');

let katex = null;
try {
    katex = require('katex');
} catch {
    katex = null;
}

const CACHE_LIMIT = 3000;
const DEFINES_MACROS = /\\(gdef|def|newcommand|renewcommand|global)\b/;
const cache = new Map();

const NUMBERED_ENVIRONMENTS = /^(equation|align|gather|multline|flalign|alignat)$/;
const LABEL = /\\label\{([^}]+)\}/;

function renderMath(tex, { display = false, macros = {}, macroKey = '' } = {}) {
    if (!katex) {
        return errorBox('Maths needs KaTeX: run "npm install"', { inline: !display, detail: display ? tex : '' });
    }

    const cacheable = !DEFINES_MACROS.test(tex);
    const key = `${display ? 'D' : 'I'}${macroKey}\u0001${tex}`;
    if (cacheable && cache.has(key)) return cache.get(key);

    let html;
    try {
        html = katex.renderToString(tex, {
            displayMode: display,
            throwOnError: true,
            macros,
            globalGroup: true,
            strict: 'ignore',
            trust: false,
            output: 'html'
        });
    } catch (err) {
        const reason = err.rawMessage || String(err.message).replace(/^KaTeX parse error:\s*/, '');
        html = errorBox(`Maths: ${reason}`, { inline: !display, detail: tex.trim() });
    }

    if (cacheable) {
        if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
        cache.set(key, html);
    }
    return html;
}

function prepareDisplayMath(source) {
    let tex = source.trim();
    let label = null;
    let numbered = false;

    const labelMatch = tex.match(LABEL);
    if (labelMatch) {
        label = labelMatch[1].trim();
        tex = tex.replace(LABEL, '');
    }

    const env = tex.match(/^\\begin\{(\w+)(\*?)\}([\s\S]*)\\end\{\1\*?\}$/);
    if (env && NUMBERED_ENVIRONMENTS.test(env[1])) {
        numbered = env[2] !== '*';
        tex = env[1] === 'equation'
            ? env[3]
            : `\\begin{${env[1]}*}${env[3]}\\end{${env[1]}*}`;
    }

    if (/\\(nonumber|notag)\b/.test(tex)) {
        numbered = false;
        tex = tex.replace(/\\(nonumber|notag)\b/g, '');
    }

    return { tex: tex.trim(), label, numbered: numbered || label !== null };
}

module.exports = { renderMath, prepareDisplayMath, mathAvailable: () => katex !== null };
