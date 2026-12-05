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

const MONTHS = {
    jan: 'January', feb: 'February', mar: 'March', apr: 'April', may: 'May', jun: 'June',
    jul: 'July', aug: 'August', sep: 'September', oct: 'October', nov: 'November', dec: 'December'
};

const ACCENTS = {
    "'": { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', y: 'ý', c: 'ć', n: 'ń', s: 'ś', z: 'ź', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú', C: 'Ć', S: 'Ś', Z: 'Ź' },
    '`': { a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù', A: 'À', E: 'È', I: 'Ì', O: 'Ò', U: 'Ù' },
    '^': { a: 'â', e: 'ê', i: 'î', o: 'ô', u: 'û', A: 'Â', E: 'Ê', I: 'Î', O: 'Ô', U: 'Û' },
    '"': { a: 'ä', e: 'ë', i: 'ï', o: 'ö', u: 'ü', y: 'ÿ', A: 'Ä', E: 'Ë', I: 'Ï', O: 'Ö', U: 'Ü' },
    '~': { a: 'ã', n: 'ñ', o: 'õ', A: 'Ã', N: 'Ñ', O: 'Õ' },
    c: { c: 'ç', s: 'ş', C: 'Ç', S: 'Ş' },
    v: { c: 'č', s: 'š', z: 'ž', r: 'ř', e: 'ě', n: 'ň', C: 'Č', S: 'Š', Z: 'Ž', R: 'Ř' },
    '=': { a: 'ā', e: 'ē', i: 'ī', o: 'ō', u: 'ū' },
    '.': { z: 'ż', Z: 'Ż' },
    H: { o: 'ő', u: 'ű', O: 'Ő', U: 'Ű' }
};

const SYMBOLS = {
    ss: 'ß', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı'
};

function latexToText(value) {
    return value
        .replace(/\\([`'^"~=.]|[cvH](?=[\s{]))\s*\{?\\?([A-Za-z])\}?/g, (m, accent, letter) => (ACCENTS[accent] && ACCENTS[accent][letter]) || letter)
        .replace(/\\(ss|ae|AE|oe|OE|aa|AA|o|O|l|L|i)\b\s?/g, (m, name) => SYMBOLS[name])
        .replace(/\\(textit|emph|textbf|textsc|textrm|texttt|mathrm|url)\s*\{([^{}]*)\}/g, '$2')
        .replace(/\\&/g, '&')
        .replace(/\\%/g, '%')
        .replace(/\\\$/g, '$')
        .replace(/\\_/g, '_')
        .replace(/\\#/g, '#')
        .replace(/---/g, '—')
        .replace(/--/g, '–')
        .replace(/~/g, ' ')
        .replace(/``|''/g, '"')
        .replace(/(?<!\\)[{}]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

class Reader {
    constructor(text) {
        this.text = text;
        this.pos = 0;
    }

    skipSpace() {
        while (this.pos < this.text.length && /\s/.test(this.text[this.pos])) this.pos++;
    }

    peek() {
        return this.text[this.pos];
    }

    word() {
        this.skipSpace();
        const match = /^[^\s,={}()#"]+/.exec(this.text.slice(this.pos));
        if (!match) return '';
        this.pos += match[0].length;
        return match[0];
    }

    balanced(open, close) {
        let depth = 0;
        const start = this.pos;
        for (; this.pos < this.text.length; this.pos++) {
            const ch = this.text[this.pos];
            if (ch === '\\') {
                this.pos++;
            } else if (ch === open && (open !== close || depth === 0)) {
                depth++;
            } else if (ch === close) {
                depth--;
                if (depth === 0) {
                    this.pos++;
                    return this.text.slice(start + 1, this.pos - 1);
                }
            } else if (open === '"' && ch === '{') {
                depth++;
            } else if (open === '"' && ch === '}') {
                depth--;
            }
        }
        throw new Error('unbalanced braces');
    }

    quoted() {
        const start = ++this.pos;
        let depth = 0;
        for (; this.pos < this.text.length; this.pos++) {
            const ch = this.text[this.pos];
            if (ch === '{') depth++;
            else if (ch === '}') depth--;
            else if (ch === '"' && depth === 0) {
                this.pos++;
                return this.text.slice(start, this.pos - 1);
            }
        }
        throw new Error('unterminated string');
    }

    value(strings) {
        const parts = [];
        for (;;) {
            this.skipSpace();
            const ch = this.peek();
            if (ch === '{') parts.push(this.balanced('{', '}'));
            else if (ch === '"') parts.push(this.quoted());
            else {
                const token = this.word();
                const lower = token.toLowerCase();
                parts.push(strings[lower] ?? MONTHS[lower] ?? token);
            }
            this.skipSpace();
            if (this.peek() !== '#') break;
            this.pos++;
        }
        return parts.join('');
    }
}

function parseEntryBody(reader, strings) {
    const key = reader.word();
    const fields = {};
    reader.skipSpace();
    if (reader.peek() === ',') reader.pos++;

    for (;;) {
        reader.skipSpace();
        if (reader.peek() === '}' || reader.peek() === ')' || reader.peek() === undefined) {
            reader.pos++;
            break;
        }

        const name = reader.word().toLowerCase();
        reader.skipSpace();
        if (reader.peek() !== '=') throw new Error(`expected "=" after "${name}"`);
        reader.pos++;
        fields[name] = reader.value(strings);

        reader.skipSpace();
        if (reader.peek() === ',') reader.pos++;
    }

    return { key, fields };
}

function parseBibtex(text) {
    const entries = new Map();
    const strings = {};
    const errors = [];
    const reader = new Reader(text);

    while ((reader.pos = text.indexOf('@', reader.pos)) !== -1) {
        reader.pos++;
        const type = reader.word().toLowerCase();
        reader.skipSpace();
        const open = reader.peek();
        if (open !== '{' && open !== '(') continue;

        const resume = reader.pos;
        try {
            if (type === 'comment' || type === 'preamble') {
                reader.balanced(open, open === '{' ? '}' : ')');
                continue;
            }

            reader.pos++;
            if (type === 'string') {
                const name = reader.word().toLowerCase();
                reader.skipSpace();
                reader.pos++;
                strings[name] = reader.value(strings);
                reader.skipSpace();
                reader.pos++;
                continue;
            }

            const { key, fields } = parseEntryBody(reader, strings);
            if (key) entries.set(key, { type, key, fields: cleanFields(fields) });
        } catch (err) {
            errors.push(`${type} near position ${resume}: ${err.message}`);
            reader.pos = resume + 1;
        }
    }

    return { entries, errors };
}

function splitNames(value) {
    if (!value) return [];
    const names = [];
    let depth = 0;
    let current = '';
    const tokens = value.split(/(\s+and\s+|[{}])/i);

    for (const token of tokens) {
        if (token === '{') depth++;
        if (token === '}') depth--;
        if (depth === 0 && /^\s+and\s+$/i.test(token)) {
            names.push(current);
            current = '';
        } else {
            current += token;
        }
    }
    names.push(current);

    return names.map(parseName).filter(Boolean);
}

function parseName(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\{[^{}]*\}$/.test(trimmed) || trimmed.toLowerCase() === 'others') {
        return trimmed.toLowerCase() === 'others' ? { others: true } : { literal: latexToText(trimmed) };
    }

    const parts = trimmed.split(',').map(part => latexToText(part));
    if (parts.length >= 2) return { family: parts[0], given: parts.slice(parts.length === 3 ? 2 : 1).join(' ') };

    const words = latexToText(trimmed).split(' ');
    if (words.length === 1) return { family: words[0], given: '' };

    let split = words.length - 1;
    for (let i = 1; i < words.length - 1; i++) {
        if (/^[a-z]/.test(words[i])) {
            split = i;
            break;
        }
    }
    return { family: words.slice(split).join(' '), given: words.slice(0, split).join(' ') };
}

function cleanFields(fields) {
    const cleaned = {};
    for (const [name, value] of Object.entries(fields)) {
        if (name === 'author' || name === 'editor') cleaned[name] = splitNames(value);
        else if (name === 'url' || name === 'doi') cleaned[name] = value.replace(/[{}]/g, '').trim();
        else cleaned[name] = latexToText(value);
    }
    return cleaned;
}

module.exports = { parseBibtex };
