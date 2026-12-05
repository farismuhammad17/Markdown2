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

const e = value => escapeHtml(value || '');
const em = value => (value ? `<em>${e(value)}</em>` : '');
const STANDALONE_TYPES = new Set(['book', 'phdthesis', 'mastersthesis', 'thesis', 'techreport', 'report', 'manual', 'misc', 'online', 'electronic', 'www', 'unpublished']);

function initials(given) {
    return given
        .split(/\s+/)
        .filter(Boolean)
        .map(part => part.split('-').map(piece => `${piece.charAt(0).toUpperCase()}.`).join('-'))
        .join(' ');
}

function familyName(person) {
    return person.literal || person.family || '';
}

function people(entry) {
    return (entry.fields.author && entry.fields.author.length ? entry.fields.author : entry.fields.editor || [])
        .filter(person => !person.others);
}

function joinList(items, separator, lastSeparator) {
    if (items.length <= 1) return items.join('');
    return `${items.slice(0, -1).join(separator)}${lastSeparator}${items[items.length - 1]}`;
}

function year(entry) {
    const value = entry.fields.year || (entry.fields.date || '').slice(0, 4);
    return value || 'n.d.';
}

function link(entry) {
    if (entry.fields.doi) {
        const url = `https://doi.org/${entry.fields.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, '')}`;
        return `<a href="${e(url)}">${e(url)}</a>`;
    }
    if (entry.fields.url) return `<a href="${e(entry.fields.url)}">${e(entry.fields.url)}</a>`;
    return '';
}

function shortAuthors(entry, and) {
    const list = people(entry);
    if (!list.length) return e(entry.fields.title || entry.key);
    if (list.length === 1) return e(familyName(list[0]));
    if (list.length === 2) return `${e(familyName(list[0]))} ${and} ${e(familyName(list[1]))}`;
    return `${e(familyName(list[0]))} et al.`;
}

function withLocator(text, locator) {
    return locator ? `${text}, ${e(locator)}` : text;
}

const APA = {
    order: 'alphabetical',
    inText(items, { narrative }) {
        if (narrative) {
            return items.map(({ entry, locator }) => `${shortAuthors(entry, 'and')} (${withLocator(year(entry), locator)})`).join(', ');
        }
        return `(${items.map(({ entry, locator }) => withLocator(`${shortAuthors(entry, '&amp;')}, ${year(entry)}`, locator)).join('; ')})`;
    },
    authors(entry) {
        const list = people(entry).map(person => (person.literal
            ? e(person.literal)
            : `${e(person.family)}${person.given ? `, ${e(initials(person.given))}` : ''}`));
        const shown = list.length > 20 ? [...list.slice(0, 19), '&hellip;', list[list.length - 1]] : list;
        const suffix = !entry.fields.author && entry.fields.editor ? ` (${entry.fields.editor.length > 1 ? 'Eds.' : 'Ed.'})` : '';
        return list.length === 2 ? `${shown[0]}, &amp; ${shown[1]}${suffix}` : `${joinList(shown, ', ', ', &amp; ')}${suffix}`;
    },
    entry(entry) {
        const f = entry.fields;
        const authors = this.authors(entry);
        const head = authors ? `${authors}${/\.$/.test(authors) ? '' : '.'} (${year(entry)}). ` : '';
        const standalone = STANDALONE_TYPES.has(entry.type);
        let html = head + (standalone ? `${em(f.title)}` : e(f.title));
        if (!authors) html += ` (${year(entry)})`;
        html += '. ';

        if (f.journal) {
            html += em(f.journal);
            if (f.volume) html += `, ${em(f.volume)}`;
            if (f.number) html += `(${e(f.number)})`;
            if (f.pages) html += `, ${e(f.pages)}`;
            html += '. ';
        } else if (f.booktitle) {
            html += `In ${em(f.booktitle)}${f.pages ? ` (pp. ${e(f.pages)})` : ''}. `;
        }

        if (f.edition) html = html.replace(/\. $/, ` (${e(f.edition)} ed.). `);
        if (entry.type.endsWith('thesis')) html = html.replace(/\. $/, ` [${entry.type === 'phdthesis' ? 'Doctoral dissertation' : 'Master’s thesis'}${f.school ? `, ${e(f.school)}` : ''}]. `);
        if (f.publisher) html += `${e(f.publisher)}. `;
        else if (f.institution) html += `${e(f.institution)}. `;

        return (html + link(entry)).trim();
    }
};

const HARVARD = {
    order: 'alphabetical',
    inText(items, { narrative }) {
        if (narrative) {
            return items.map(({ entry, locator }) => `${shortAuthors(entry, 'and')} (${withLocator(year(entry), locator)})`).join(', ');
        }
        return `(${items.map(({ entry, locator }) => withLocator(`${shortAuthors(entry, 'and')}, ${year(entry)}`, locator)).join('; ')})`;
    },
    entry(entry) {
        const f = entry.fields;
        const list = people(entry).map(person => (person.literal
            ? e(person.literal)
            : `${e(person.family)}${person.given ? `, ${e(initials(person.given))}` : ''}`));
        const authors = joinList(list, ', ', ' and ');
        const standalone = STANDALONE_TYPES.has(entry.type);
        let html = `${authors ? `${authors} ` : ''}(${year(entry)}) `;
        html += standalone ? `${em(f.title)}. ` : `‘${e(f.title)}’, `;

        if (f.journal) {
            html += em(f.journal);
            if (f.volume) html += `, ${e(f.volume)}${f.number ? `(${e(f.number)})` : ''}`;
            if (f.pages) html += `, pp. ${e(f.pages)}`;
            html += '. ';
        } else if (f.booktitle) {
            html += `in ${em(f.booktitle)}${f.pages ? `, pp. ${e(f.pages)}` : ''}. `;
        }

        if (f.edition) html += `${e(f.edition)} edn. `;
        const place = [f.address, f.publisher || f.institution || f.school].filter(Boolean).map(e).join(': ');
        if (place) html += `${place}. `;
        if (f.doi) html += `doi:${e(f.doi)}.`;
        else if (f.url) html += `Available at: ${link(entry)}${f.urldate ? ` (Accessed: ${e(f.urldate)})` : ''}.`;

        return html.trim().replace(/,\s*$/, '.');
    }
};

const IEEE = {
    order: 'appearance',
    inText(items, { narrative }) {
        const marks = items.map(({ number, locator }) => `[${withLocator(String(number), locator)}]`);
        if (narrative) {
            return items.map(({ entry }, i) => `${shortAuthors(entry, 'and')} ${marks[i]}`).join(', ');
        }
        return marks.join(', ');
    },
    entry(entry) {
        const f = entry.fields;
        const list = people(entry).map(person => (person.literal
            ? e(person.literal)
            : `${e(initials(person.given || ''))} ${e(person.family)}`.trim()));
        const shown = list.length > 6 ? `${list[0]} <em>et al.</em>` : joinList(list, ', ', list.length > 2 ? ', and ' : ' and ');
        const standalone = STANDALONE_TYPES.has(entry.type);
        const parts = [];

        if (shown) parts.push(shown);
        if (standalone) {
            parts.push(`${em(f.title)}${f.edition ? `, ${e(f.edition)} ed` : ''}`);
            const place = [f.address, f.publisher || f.institution || f.school].filter(Boolean).map(e).join(': ');
            if (place) parts.push(place);
            parts.push(e(year(entry)));
        } else {
            const container = f.journal ? em(f.journal) : f.booktitle ? `in ${em(f.booktitle)}` : '';
            const details = [
                container,
                f.volume && `vol. ${e(f.volume)}`,
                f.number && `no. ${e(f.number)}`,
                f.pages && `pp. ${e(f.pages)}`,
                [f.month, f.year].filter(Boolean).map(e).join(' ')
            ].filter(Boolean);
            return `${parts.join(', ')}${parts.length ? ', ' : ''}“${e(f.title)},” ${details.join(', ')}${f.doi ? `, doi: ${e(f.doi)}` : ''}.`;
        }

        let html = `${parts.join(', ')}.`;
        if (f.url) html += ` [Online]. Available: ${link(entry)}`;
        return html;
    }
};

const STYLES = { apa: APA, harvard: HARVARD, ieee: IEEE };

function getStyle(name) {
    return STYLES[(name || 'apa').toLowerCase()] || APA;
}

function sortKey(entry) {
    const first = people(entry)[0];
    return `${first ? familyName(first) : entry.fields.title || ''} ${year(entry)}`.toLowerCase();
}

module.exports = { getStyle, sortKey, styleNames: Object.keys(STYLES) };
