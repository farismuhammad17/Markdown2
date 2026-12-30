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

const { ipcRenderer, webUtils } = require('electron');
const path = require('path');

const { loadMonaco } = require('./editor/monaco-loader');
const { registerMd2Language } = require('./editor/md2-language');
const { createEditorCommands } = require('./editor/commands');
const { attachMathPreview } = require('./editor/math-preview');
const { Proofing } = require('./editor/proofing');
const { parseDocument } = require('./parser');
const { Preview } = require('./preview/preview');
const { buildStandaloneHtml } = require('./preview/export-html');
const { StatusBar } = require('./ui/status-bar');
const { DEFAULT_DOCUMENT } = require('./default-document');
const { errorBox } = require('./util/html');

const RENDER_DELAY_MS = 40;
const CURSOR_SYNC_DELAY_MS = 60;
const OPENABLE_FILE = /\.(md2|md|txt)$/i;
const IMAGE_FILE = /\.(png|jpe?g|gif|svg|webp|bmp)$/i;

function respond(channel, handler) {
    ipcRenderer.on(channel, async (event, id, payload) => {
        ipcRenderer.send(`${channel}:reply`, id, await handler(payload));
    });
}

function createEditor(monaco, language) {
    return monaco.editor.create(document.getElementById('editor-pane'), {
        value: DEFAULT_DOCUMENT,
        language,
        theme: 'vs-dark',
        fontSize: 15,
        tabSize: 4,
        insertSpaces: true,
        wordWrap: 'on',
        minimap: { enabled: false },
        automaticLayout: true,
        mouseWheelZoom: true,
        editContext: false
    });
}

function handlePreviewLinks(container) {
    container.addEventListener('click', event => {
        const link = event.target.closest('a[href]');
        if (!link) return;

        event.preventDefault();
        const href = link.getAttribute('href');

        if (href.startsWith('#') && href.length > 1) {
            const target = container.querySelector(`[id="${CSS.escape(href.slice(1))}"]`);
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
            ipcRenderer.send('shell:open-external', href);
        }
    });
}

function handleFileDrops(commands) {
    const hasFiles = event => event.dataTransfer && Array.from(event.dataTransfer.types).includes('Files');

    window.addEventListener('dragover', event => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
    }, true);

    window.addEventListener('drop', event => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();

        for (const file of event.dataTransfer.files) {
            const filePath = webUtils.getPathForFile(file);
            if (OPENABLE_FILE.test(filePath)) {
                ipcRenderer.send('doc:open-path', filePath);
                return;
            }
            if (IMAGE_FILE.test(filePath)) commands.insertImage(filePath);
        }
    }, true);
}

function plainText(markdown) {
    return (markdown || '').replace(/[*_`~=^]/g, '').replace(/\$([^$]*)\$/g, '$1').trim();
}

function documentMetadata(config, filePath) {
    const fallback = filePath ? path.basename(filePath).replace(/\.\w+$/, '') : 'Untitled';
    return {
        title: plainText(config.title) || fallback,
        author: (config.author || '').split(';').map(name => plainText(name)).filter(Boolean).join(', '),
        subject: plainText(config.subject),
        keywords: (config.keywords || '').split(/[,;]/).map(word => plainText(word)).filter(Boolean)
    };
}

async function start() {
    const monaco = await loadMonaco();
    let latestModel = { completions: { labels: [], citations: [] }, macros: {} };
    const editor = createEditor(monaco, registerMd2Language(monaco, () => latestModel));
    const model = editor.getModel();
    const previewPane = document.getElementById('preview-pane');
    const preview = new Preview(previewPane);
    const statusBar = new StatusBar(preview);

    const state = {
        filePath: null,
        dirty: false,
        savedVersion: model.getAlternativeVersionId(),
        pendingSaveVersion: null
    };
    const baseDir = () => (state.filePath ? path.dirname(state.filePath) : null);
    const commands = createEditorCommands(editor, baseDir);
    const proofing = new Proofing(monaco, editor, statusBar);

    let renderTimer = null;

    function placeCursorAtEnd() {
        const lastLine = model.getLineCount();
        editor.setPosition({ lineNumber: lastLine, column: model.getLineMaxColumn(lastLine) });
        editor.revealLine(lastLine);
    }

    function revealCursorInPreview() {
        const position = editor.getPosition();
        if (position && latestModel.blockLines) preview.revealSourceLine(position.lineNumber, latestModel.blockLines);
    }

    function refresh() {
        clearTimeout(renderTimer);
        const text = model.getValue();
        latestModel = parseDocument(text, { baseDir: baseDir() });
        proofing.applyDocumentSettings(latestModel.config.global);
        const followCursor = editor.hasTextFocus();
        preview.render(latestModel).then(finished => {
            if (finished && followCursor) revealCursorInPreview();
        });
        statusBar.updateText(text);
    }

    function scheduleRefresh() {
        clearTimeout(renderTimer);
        renderTimer = setTimeout(refresh, RENDER_DELAY_MS);
    }

    function updateDirty() {
        const dirty = model.getAlternativeVersionId() !== state.savedVersion;
        if (dirty === state.dirty) return;
        state.dirty = dirty;
        ipcRenderer.send('doc:dirty', dirty);
    }

    function markSaved(version = model.getAlternativeVersionId()) {
        state.savedVersion = version;
        updateDirty();
    }

    Object.assign(commands, {
        'proofing:toggle-spelling': enabled => proofing.setEnabled(enabled !== false),
        'proofing:check-grammar': () => proofing.checkGrammar(),
        'proofing:clear-grammar': () => proofing.clearGrammar(),
        'view:zoom-in': () => preview.zoomIn(),
        'view:zoom-out': () => preview.zoomOut(),
        'view:zoom-reset': () => preview.resetZoom(),
        'view:zoom-fit': () => preview.fitWidth(),
        'view:toggle-editor': () => {
            document.body.classList.toggle('editor-hidden');
            preview.applyZoom();
        },
        'view:word-wrap': () => {
            const wrapped = editor.getOption(monaco.editor.EditorOption.wordWrap) === 'on';
            editor.updateOptions({ wordWrap: wrapped ? 'off' : 'on' });
        }
    });

    ipcRenderer.on('app:command', (event, name, argument) => {
        if (commands[name]) commands[name](argument);
    });

    ipcRenderer.on('doc:load', (event, { content, filePath }) => {
        state.filePath = filePath;
        editor.setValue(content ?? DEFAULT_DOCUMENT);
        if (content == null) placeCursorAtEnd();
        else editor.setPosition({ lineNumber: 1, column: 1 });
        markSaved();
        refresh();
        editor.focus();
    });

    ipcRenderer.on('doc:saved', (event, { filePath }) => {
        const moved = filePath !== state.filePath;
        state.filePath = filePath;
        markSaved(state.pendingSaveVersion ?? undefined);
        if (moved) refresh();
    });

    respond('doc:get-content', () => {
        state.pendingSaveVersion = model.getAlternativeVersionId();
        return model.getValue();
    });

    respond('export:get-html', async () => {
        await preview.drawPdfPages();
        const { title } = documentMetadata(preview.config, state.filePath);
        return buildStandaloneHtml(preview.pagesHtml(), title);
    });

    respond('export:get-metadata', () => documentMetadata(preview.config, state.filePath));

    respond('export:get-pdf-pages', () => preview.pdfPageList());

    respond('export:prepare-pdf', async imageFiles => {
        await preview.drawPdfPages(imageFiles);
        preview.hidePdfPages(imageFiles);
    });

    respond('export:finish-pdf', () => preview.showPdfPages());

    respond('export:prepare-print', () => preview.drawPdfPages());

    let lastEdit = 0;
    editor.onDidChangeModelContent(() => {
        lastEdit = performance.now();
        updateDirty();
        scheduleRefresh();
    });
    let cursorSyncTimer = null;
    editor.onDidChangeCursorPosition(event => {
        statusBar.updateCursor(event.position);
        if (event.source === 'modelChange' || !editor.hasTextFocus() || performance.now() - lastEdit < 250) return;
        clearTimeout(cursorSyncTimer);
        cursorSyncTimer = setTimeout(revealCursorInPreview, CURSOR_SYNC_DELAY_MS);
    });

    attachMathPreview(monaco, editor, () => latestModel.macros || {});
    handlePreviewLinks(previewPane);
    handleFileDrops(commands);

    placeCursorAtEnd();
    refresh();
    editor.focus();
    ipcRenderer.send('app:ready');
}

start().catch(err => {
    console.error(err);
    document.getElementById('preview-pane').innerHTML = errorBox(`Markdown2 failed to start: ${err.message}`);
});
