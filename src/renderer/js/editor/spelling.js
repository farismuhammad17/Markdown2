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
const zlib = require('zlib');

const DICTIONARY = path.join(__dirname, '..', '..', '..', '..', 'assets', 'dictionaries', 'en-US.txt.gz');
const ALPHABET = "abcdefghijklmnopqrstuvwxyz'";
const EDITS2_LIMIT = 40;

const BRITISH_TO_AMERICAN = [
    [/isation(s?)$/, 'ization$1'],
    [/ise(s|d|r|rs)?$/, 'ize$1'],
    [/ising$/, 'izing'],
    [/yse(s|d|r|rs)?$/, 'yze$1'],
    [/ysing$/, 'yzing'],
    [/our(s|ed|ing|er|ers|ful|fully|less|ite|ites|able|ably|ably|hood)?$/, 'or$1'],
    [/tre(s)?$/, 'ter$1'],
    [/ogue(s)?$/, 'og$1'],
    [/ence(s)?$/, 'ense$1'],
    [/(\w)ll(ed|ing|er|ers)$/, '$1l$2'],
    [/ement(s?)$/, 'ment$1'],
    [/mme(s?)$/, 'm$1'],
    [/ae/g, 'e'],
    [/oe/g, 'e']
];

function britishVariants(word) {
    const variants = new Set();
    let cumulative = word;
    for (const [pattern, replacement] of BRITISH_TO_AMERICAN) {
        const single = word.replace(pattern, replacement);
        if (single !== word) variants.add(single);
        cumulative = cumulative.replace(pattern, replacement);
    }
    if (cumulative !== word) variants.add(cumulative);
    return variants;
}

function edits(word) {
    const results = new Set();
    for (let i = 0; i <= word.length; i++) {
        const left = word.slice(0, i);
        const right = word.slice(i);
        if (right) results.add(left + right.slice(1));
        if (right.length > 1) results.add(left + right[1] + right[0] + right.slice(2));
        for (const letter of ALPHABET) {
            if (right) results.add(left + letter + right.slice(1));
            results.add(left + letter + right);
        }
    }
    results.delete(word);
    return results;
}

function letterDifference(a, b) {
    const counts = new Map();
    for (const ch of a) counts.set(ch, (counts.get(ch) || 0) + 1);
    for (const ch of b) counts.set(ch, (counts.get(ch) || 0) - 1);
    let difference = 0;
    for (const count of counts.values()) difference += Math.abs(count);
    return difference;
}

function matchCase(suggestion, original) {
    if (original === original.toUpperCase() && original.length > 1) return suggestion.toUpperCase();
    if (original[0] !== original[0].toLowerCase()) return suggestion[0].toUpperCase() + suggestion.slice(1);
    return suggestion;
}

class SpellChecker {
    constructor() {
        this.words = null;
        this.custom = new Set();
        this.ready = this.load();
    }

    async load() {
        try {
            const compressed = await fs.promises.readFile(DICTIONARY);
            this.words = new Set(zlib.gunzipSync(compressed).toString('utf-8').split('\n'));
        } catch (err) {
            console.warn('Could not load the spelling dictionary:', err.message);
            this.words = null;
        }
    }

    get loaded() {
        return this.words !== null;
    }

    setCustomWords(words) {
        this.custom = new Set(words);
    }

    addCustomWord(word) {
        this.custom.add(word);
    }

    known(word) {
        return this.words.has(word) || this.custom.has(word) || this.custom.has(word.toLowerCase());
    }

    isCorrect(raw, { british = true } = {}) {
        if (!this.loaded) return true;

        const word = raw.replace(/’/g, "'");
        const candidates = [word];
        if (/^\p{Lu}[\p{Ll}']*$/u.test(word)) candidates.push(word.toLowerCase());
        for (const candidate of [...candidates]) {
            if (/'s?$/.test(candidate)) candidates.push(candidate.replace(/'s?$/, ''));
        }

        for (const candidate of candidates) {
            if (this.known(candidate)) return true;
            if (british && [...britishVariants(candidate.toLowerCase())].some(variant => this.known(variant))) return true;
        }
        return false;
    }

    suggest(raw, limit = 6) {
        if (!this.loaded) return [];

        const original = raw.replace(/’/g, "'");
        const word = original.toLowerCase();
        const firstRound = edits(word);
        const scored = new Map();
        const consider = (candidate, distance) => {
            if (scored.has(candidate) || !this.known(candidate)) return;
            const sameStart = candidate[0] === word[0] ? 0 : 1;
            const lengthGap = Math.abs(candidate.length - word.length);
            scored.set(candidate, distance * 100 + letterDifference(candidate, word) * 10 + sameStart * 5 + lengthGap);
        };

        const capitalised = word.charAt(0).toUpperCase() + word.slice(1);
        if (original === word && this.words.has(capitalised)) scored.set(capitalised, -1);

        firstRound.forEach(candidate => consider(candidate, 1));
        if (scored.size < limit) {
            let checked = 0;
            for (const candidate of firstRound) {
                if (scored.size >= EDITS2_LIMIT || checked++ > 2000) break;
                edits(candidate).forEach(second => consider(second, 2));
            }
        }

        return [...scored.entries()]
            .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
            .slice(0, limit)
            .map(([candidate]) => (candidate === capitalised ? candidate : matchCase(candidate, original)));
    }
}

module.exports = { SpellChecker };
