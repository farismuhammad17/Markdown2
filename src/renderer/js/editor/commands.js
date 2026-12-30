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
const { relativeAssetPath, relativeFilePath } = require('../util/assets');

const SNIPPETS = {
    table: '| ${1:Column 1} | ${2:Column 2} | ${3:Column 3} |\n|:---|:---:|---:|\n| ${4} | ${5} | ${6} |\n: ${7:Caption}',
    chart: '::: chart ${1|bar,line,area,pie,donut|}\ntitle: ${2:Chart title}\nlabels: ${3:Q1, Q2, Q3, Q4}\n${4:Series A}: ${5:12, 19, 7, 15}\n:::',
    plot: '::: plot\ntitle: ${1:Plot}\nx: ${2:-10}, ${3:10}\nf(x) = ${4:sin(x)}\n:::',
    code: '```${1:language}\n$0\n```',
    callout: '::: ${1|note,tip,warning,important|} ${2:Title}\n$0\n:::',
    columns: '::: columns\n${1:Left column}\n+++\n${2:Right column}\n:::',
    pagebreak: '\\\\newpage\n',
    equation: '\\$\\$\n${1:E = mc^2}\n\\$\\$ {#eq:${2:label}}',
    abstract: '::: abstract\n${1:Summarise the paper here.}\n:::',
    toc: '\\\\toc\n',
    references: '\\\\references\n',
    title: '\\\\maketitle\n'
};

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

function escapeSnippet(text) {
    return text.replace(/[\\$}]/g, '\\$&');
}

function insertBlockSnippet(editor, snippet) {
    const model = editor.getModel();
    const position = editor.getPosition();
    const line = model.getLineContent(position.lineNumber);
    const prefix = line.trim() ? '\n\n' : '';

    if (line.trim()) {
        editor.setPosition({ lineNumber: position.lineNumber, column: line.length + 1 });
    }

    editor.focus();
    editor.getContribution('snippetController2').insert(`${prefix}${snippet}\n`);
}

function insertInline(editor, snippet, suggest = false) {
    editor.focus();
    editor.getContribution('snippetController2').insert(snippet);
    if (suggest) editor.trigger('markdown2', 'editor.action.triggerSuggest', {});
}

function ensureFrontmatter(editor, defaults) {
    const model = editor.getModel();
    const text = model.getValue();
    const match = text.match(FRONTMATTER);
    const existing = match ? match[1] : '';
    const missing = Object.entries(defaults)
        .filter(([key]) => !new RegExp(`^${key}\\s*:`, 'mi').test(existing))
        .map(([key, value]) => `${key}: ${value}`);
    if (!missing.length) return;

    if (match) {
        const insertAt = model.getPositionAt(match[0].lastIndexOf('---'));
        const range = new monaco.Range(insertAt.lineNumber, 1, insertAt.lineNumber, 1);
        editor.executeEdits('markdown2', [{ range, text: `${missing.join('\n')}\n` }]);
    } else {
        editor.executeEdits('markdown2', [{ range: new monaco.Range(1, 1, 1, 1), text: `---\n${missing.join('\n')}\n---\n\n` }]);
    }
}

function appendToDocument(editor, text) {
    const model = editor.getModel();
    const lastLine = model.getLineCount();
    const lastColumn = model.getLineMaxColumn(lastLine);
    const range = new monaco.Range(lastLine, lastColumn, lastLine, lastColumn);
    editor.pushUndoStop();
    editor.executeEdits('markdown2', [{ range, text, forceMoveMarkers: true }]);
    editor.pushUndoStop();
    editor.revealLine(model.getLineCount());
}

function imageMarkdown(filePath, baseDir) {
    return `![${'${1:alt text}'}](${escapeSnippet(relativeAssetPath(filePath, baseDir))})`;
}

function createEditorCommands(editor, getBaseDir) {
    editor.onDidChangeModelContent(event => {
        if (event.isUndoing || event.isRedoing || event.changes.length !== 1 || !/^`+$/.test(event.changes[0].text)) return;

        setTimeout(() => {
            const position = editor.getPosition();
            if (!position) return;
            const line = editor.getModel().getLineContent(position.lineNumber);
            const before = line.slice(0, position.column - 1);
            const after = line.slice(position.column - 1);
            if (!/(^|[^`])```$/.test(before) || !/^`(?!`)/.test(after)) return;

            const { lineNumber, column } = position;
            editor.executeEdits('markdown2', [{ range: new monaco.Range(lineNumber, column, lineNumber, column + 1), text: '' }]);
        }, 0);
    });

    editor.getDomNode().addEventListener('paste', async event => {
        const data = event.clipboardData;
        if (!data || data.getData('text/plain')) return;

        const item = Array.from(data.items).find(entry => entry.kind === 'file' && entry.type.startsWith('image/'));
        if (!item) return;

        event.preventDefault();
        event.stopPropagation();
        const file = item.getAsFile();
        const bytes = new Uint8Array(await file.arrayBuffer());
        const saved = await ipcRenderer.invoke('asset:save-image', { bytes, type: file.type });
        if (saved) insertBlockSnippet(editor, imageMarkdown(saved, getBaseDir()));
    }, true);

    async function insertImage(filePath = null) {
        const target = filePath || await ipcRenderer.invoke('dialog:pick-image');
        if (target) insertBlockSnippet(editor, imageMarkdown(target, getBaseDir()));
    }

    async function insertPdf() {
        const target = await ipcRenderer.invoke('dialog:pick-pdf');
        if (target) insertBlockSnippet(editor, escapeSnippet(`\\pdf[file="${relativeFilePath(target, getBaseDir())}"]`));
    }

    async function addBibliography() {
        const content = await ipcRenderer.invoke('dialog:pick-bibliography');
        if (!content) return;
        ensureFrontmatter(editor, { 'citation-style': 'apa' });
        appendToDocument(editor, `\n\n::: bibliography\n${content.trim()}\n:::\n`);
    }

    function runEditorAction(actionId, nativeFallback) {
        if (editor.hasTextFocus() || !nativeFallback) {
            editor.focus();
            editor.trigger('menu', actionId, null);
        } else {
            ipcRenderer.send('edit:native', nativeFallback);
        }
    }

    return {
        'edit:undo': () => runEditorAction('undo', 'undo'),
        'edit:redo': () => runEditorAction('redo', 'redo'),
        'edit:select-all': () => runEditorAction('editor.action.selectAll', 'selectAll'),
        'edit:find': () => runEditorAction('actions.find'),
        'edit:replace': () => runEditorAction('editor.action.startFindReplaceAction'),
        'insert:image': () => insertImage(),
        'insert:pdf': insertPdf,
        'insert:table': () => insertBlockSnippet(editor, SNIPPETS.table),
        'insert:chart': () => insertBlockSnippet(editor, SNIPPETS.chart),
        'insert:plot': () => insertBlockSnippet(editor, SNIPPETS.plot),
        'insert:code': () => insertBlockSnippet(editor, SNIPPETS.code),
        'insert:callout': () => insertBlockSnippet(editor, SNIPPETS.callout),
        'insert:columns': () => insertBlockSnippet(editor, SNIPPETS.columns),
        'insert:pagebreak': () => insertBlockSnippet(editor, SNIPPETS.pagebreak),
        'insert:equation': () => insertBlockSnippet(editor, SNIPPETS.equation),
        'insert:inline-math': () => insertInline(editor, '\\$${1:x^2}\\$'),
        'insert:footnote': () => insertInline(editor, '^[${1:Footnote text}]'),
        'insert:citation': () => insertInline(editor, '[@$1]', true),
        'insert:cross-reference': () => insertInline(editor, '@$1', true),
        'insert:abstract': () => insertBlockSnippet(editor, SNIPPETS.abstract),
        'insert:toc': () => insertBlockSnippet(editor, SNIPPETS.toc),
        'insert:references': () => insertBlockSnippet(editor, SNIPPETS.references),
        'insert:title': () => {
            ensureFrontmatter(editor, { title: 'Title', author: 'Author Name', date: 'today' });
            insertBlockSnippet(editor, SNIPPETS.title);
        },
        'insert:bibliography': addBibliography,
        insertImage
    };
}

module.exports = { createEditorCommands };
