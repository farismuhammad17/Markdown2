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

const { ipcRenderer } = require('electron');
const { SpellChecker } = require('./spelling');

const SPELL_DELAY_MS = 400;
const GRAMMAR_CHUNK_SIZE = 15000;
const WORD = /\p{L}[\p{L}\p{M}'’]*/gu;
const RAW_DIRECTIVE = /^:::\s*(bibliography|chart|plot)\b/;
const MATH_ENVIRONMENT = /^\s*\\begin\{(equation|align|gather|multline|flalign|alignat)\*?\}/;

const INLINE_MASKS = [
    /`[^`]*`/g,
    /\$\$.*?\$\$/g,
    /(?<!\\)\$(?!\s)(?:\\.|[^$\\])+?\$/g,
    /<https?:\/\/[^>]*>/g,
    /https?:\/\/\S+/g,
    /[\w.+-]+@[\w-]+\.[\w.]+/g,
    /\]\([^)]*\)/g,
    /\[-?@[^\]]*\]/g,
    /(?<=^|[\s(])-?@[\w:./-]+/g,
    /\[\^[^\]]*\]/g,
    /\\[a-zA-Z]+\*?(\{[^}]*\})?/g,
    /\{[^}]*\}/g,
    /\b[\w-]+\.(png|jpe?g|gif|svg|webp|bmp|pdf|md2|md|bib|html?|js|css|txt)\b/gi,
    /^\s*[CR](?=#)/g,
    /[*_~=^#|>+\\[\]]/g
];

function blank(text) {
    return text.replace(/[^\r]/g, ' ');
}

function maskLine(line) {
    if (/^\s*:::/.test(line) || /^\s*\|[\s:|-]+\|\s*$/.test(line) || /^\s*\\(\w+|pdf\s*\[.*\])\s*$/.test(line)) return blank(line);

    let masked = line;
    for (const pattern of INLINE_MASKS) {
        masked = masked.replace(pattern, blank);
    }
    return masked;
}

function maskDocument(text) {
    const lines = text.split('\n');
    let mode = null;
    let depth = 0;

    if (/^---\s*$/.test(lines[0] || '')) mode = 'frontmatter';

    return lines.map((line, index) => {
        if (mode === 'frontmatter') {
            if (index > 0 && /^---\s*$/.test(line)) mode = null;
            return blank(line);
        }
        if (mode === 'code') {
            if (/^\s*(```|~~~)\s*$/.test(line)) mode = null;
            return blank(line);
        }
        if (mode === 'math') {
            if (line.includes('$$')) mode = null;
            return blank(line);
        }
        if (mode === 'environment') {
            if (/\\end\{/.test(line)) mode = null;
            return blank(line);
        }
        if (mode === 'raw') {
            if (/^:::\s*[\w-]+/.test(line)) depth++;
            else if (/^:::\s*$/.test(line) && --depth === 0) mode = null;
            return blank(line);
        }

        if (/^\s*(```|~~~)/.test(line)) mode = 'code';
        else if (/^\s*\$\$/.test(line) && (line.match(/\$\$/g) || []).length === 1) mode = 'math';
        else if (MATH_ENVIRONMENT.test(line) && !/\\end\{/.test(line)) mode = 'environment';
        else if (RAW_DIRECTIVE.test(line)) {
            mode = 'raw';
            depth = 1;
        }

        return mode ? blank(line) : maskLine(line);
    }).join('\n');
}

function cleanError(err) {
    return String(err && err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

class Proofing {
    constructor(monaco, editor, statusBar) {
        this.monaco = monaco;
        this.editor = editor;
        this.statusBar = statusBar;
        this.enabled = true;
        this.documentEnabled = true;
        this.language = null;
        this.british = true;
        this.cache = new Map();
        this.speller = new SpellChecker();
        this.spelling = editor.createDecorationsCollection();
        this.grammarIssues = new Map();
        this.timer = null;

        this.addWordCommand = editor.addCommand(0, (accessor, word) => this.addWord(word));
        this.ignoreIssueCommand = editor.addCommand(0, (accessor, id) => this.removeGrammarIssues([id]));

        editor.onDidChangeModelContent(event => {
            this.dropEditedGrammarIssues(event.changes);
            this.schedule();
        });
        editor.onDidChangeCursorPosition(() => this.schedule());
        this.speller.ready.then(async () => {
            this.speller.setCustomWords(await ipcRenderer.invoke('proofing:custom-words'));
            this.resetCache();
        });

        editor.addAction({
            id: 'md2.proofingSuggestions',
            label: 'Spelling and Grammar Suggestions',
            contextMenuGroupId: 'navigation',
            contextMenuOrder: 0,
            run: ed => ed.trigger('md2', 'editor.action.quickFix', null)
        });

        monaco.languages.registerCodeActionProvider(editor.getModel().getLanguageId(), {
            provideCodeActions: (model, range) => ({ actions: this.codeActions(model, range), dispose() {} })
        });

        this.schedule();
    }

    get active() {
        return this.enabled && this.documentEnabled;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        this.checkSpelling();
    }

    applyDocumentSettings(config) {
        const language = (config.language || '').toLowerCase();
        const wasActive = this.active;
        this.documentEnabled = !/^(off|false|no)$/i.test(config.spellcheck || '') && (!language || language.startsWith('en'));

        if (language !== this.language) {
            this.language = language;
            this.british = language !== 'en-us';
            this.resetCache();
        } else if (wasActive !== this.active) {
            this.checkSpelling();
        }
    }

    resetCache() {
        this.cache.clear();
        this.checkSpelling();
    }

    schedule() {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.checkSpelling(), SPELL_DELAY_MS);
    }

    isMisspelled(word) {
        if (word.length < 2 || /\p{Lu}/u.test(word.slice(1)) || !this.speller.loaded) return false;
        if (!this.cache.has(word)) this.cache.set(word, !this.speller.isCorrect(word, { british: this.british }));
        return this.cache.get(word);
    }

    checkSpelling() {
        const model = this.editor.getModel();
        if (!model || !this.active) {
            this.spelling.clear();
            return;
        }

        const masked = maskDocument(model.getValue());
        const position = this.editor.getPosition();
        const cursor = position && this.editor.hasTextFocus() ? model.getOffsetAt(position) : -1;
        const decorations = [];

        for (const match of masked.matchAll(WORD)) {
            const word = match[0].replace(/['’]+$/, '');
            const end = match.index + word.length;
            if (end === cursor || !this.isMisspelled(word)) continue;

            decorations.push({
                range: this.monaco.Range.fromPositions(model.getPositionAt(match.index), model.getPositionAt(end)),
                options: {
                    inlineClassName: 'md2-misspelled',
                    hoverMessage: { value: 'Possible spelling mistake. Right-click or press Ctrl+. for suggestions.' },
                    stickiness: this.monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges
                }
            });
        }

        this.spelling.set(decorations);
    }

    async addWord(word) {
        this.speller.addCustomWord(word);
        this.cache.set(word, false);
        this.checkSpelling();
        await ipcRenderer.invoke('proofing:add-word', word);
    }

    async checkGrammar() {
        const model = this.editor.getModel();
        const version = model.getVersionId();
        const masked = maskDocument(model.getValue());
        const chunks = [];
        let start = 0;

        while (start < masked.length) {
            let end = Math.min(masked.length, start + GRAMMAR_CHUNK_SIZE);
            if (end < masked.length) {
                const newline = masked.lastIndexOf('\n', end);
                if (newline > start) end = newline + 1;
            }
            const text = masked.slice(start, end);
            if (text.trim()) chunks.push({ offset: start, text });
            start = end;
        }

        if (!chunks.length) {
            this.statusBar.flash('Nothing to check');
            return;
        }

        this.statusBar.flash('Checking grammar…', 0);
        let result;
        try {
            result = await ipcRenderer.invoke('proofing:grammar', { chunks, language: this.language || null });
        } catch (err) {
            this.statusBar.flash(`Grammar check failed: ${cleanError(err)}`);
            return;
        }

        if (result.cancelled) {
            this.statusBar.flash('');
            return;
        }
        if (model.getVersionId() !== version) {
            this.statusBar.flash('The document changed during the check. Run it again.');
            return;
        }

        this.clearGrammar();
        const decorations = result.matches.map(match => ({
            range: this.monaco.Range.fromPositions(model.getPositionAt(match.offset), model.getPositionAt(match.offset + match.length)),
            options: {
                inlineClassName: 'md2-grammar',
                hoverMessage: { value: `**Grammar:** ${match.message}` },
                stickiness: this.monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges
            }
        }));

        const ids = model.deltaDecorations([], decorations);
        ids.forEach((id, index) => this.grammarIssues.set(id, result.matches[index]));

        const count = ids.length;
        this.statusBar.flash(count ? `${count} grammar suggestion${count === 1 ? '' : 's'}` : 'No grammar issues found');
    }

    removeGrammarIssues(ids) {
        const model = this.editor.getModel();
        model.deltaDecorations(ids, []);
        ids.forEach(id => this.grammarIssues.delete(id));
    }

    clearGrammar() {
        this.removeGrammarIssues([...this.grammarIssues.keys()]);
    }

    dropEditedGrammarIssues(changes) {
        if (!this.grammarIssues.size) return;
        const model = this.editor.getModel();
        const touched = new Set();

        for (const change of changes) {
            const range = new this.monaco.Range(
                change.range.startLineNumber, change.range.startColumn,
                change.range.startLineNumber, change.range.startColumn + Math.max(1, change.text.length)
            );
            for (const decoration of model.getDecorationsInRange(range)) {
                if (this.grammarIssues.has(decoration.id)) touched.add(decoration.id);
            }
        }

        if (touched.size) this.removeGrammarIssues([...touched]);
    }

    codeActions(model, range) {
        const actions = [];
        const position = range.getStartPosition();
        const version = model.getVersionId();
        const edit = (target, text) => ({ edits: [{ resource: model.uri, versionId: version, textEdit: { range: target, text } }] });

        const spellingRange = this.spelling.getRanges().find(candidate => candidate.containsPosition(position));
        if (spellingRange) {
            const word = model.getValueInRange(spellingRange);
            this.speller.suggest(word, 5).forEach((suggestion, index) => {
                actions.push({ title: `Change to "${suggestion}"`, kind: 'quickfix', isPreferred: index === 0, edit: edit(spellingRange, suggestion) });
            });
            actions.push({
                title: `Add "${word}" to dictionary`,
                kind: 'quickfix',
                command: { id: this.addWordCommand, title: 'Add to dictionary', arguments: [word] }
            });
        }

        for (const decoration of model.getDecorationsInRange(new this.monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column))) {
            const issue = this.grammarIssues.get(decoration.id);
            if (!issue) continue;

            issue.replacements.forEach((replacement, index) => {
                actions.push({ title: `${replacement || '(remove)'} — ${issue.message}`, kind: 'quickfix', isPreferred: index === 0 && !spellingRange, edit: edit(decoration.range, replacement) });
            });
            actions.push({
                title: 'Ignore this grammar suggestion',
                kind: 'quickfix',
                command: { id: this.ignoreIssueCommand, title: 'Ignore', arguments: [decoration.id] }
            });
        }

        return actions;
    }
}

module.exports = { Proofing, maskDocument };
