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

const { Menu, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const { exportPdf, exportHtml, printDocument } = require('./export');
const { checkForUpdatesManually } = require('./updater');

const EXAMPLES = path.join(__dirname, '..', '..', 'examples');
const HOMEPAGE = 'https://md2.farismuhd.dev';

function buildMenu(win, documentManager) {
    const command = name => menuItem => win.webContents.send('app:command', name, menuItem && menuItem.checked);
    const item = (label, accelerator, name) => ({
        label,
        click: command(name),
        ...(accelerator ? { accelerator } : {})
    });

    const template = [
        {
            label: 'File',
            submenu: [
                { label: 'New', accelerator: 'CmdOrCtrl+N', click: () => documentManager.newFile() },
                { label: 'Open', accelerator: 'CmdOrCtrl+O', click: () => documentManager.open() },
                { type: 'separator' },
                { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => documentManager.save(false) },
                { label: 'Save As', accelerator: 'CmdOrCtrl+Shift+S', click: () => documentManager.save(true) },
                { type: 'separator' },
                { label: 'Print...', accelerator: 'CmdOrCtrl+P', click: () => printDocument(win) },
                { type: 'separator' },
                { role: 'quit' }
            ]
        },
        {
            label: 'Export',
            submenu: [
                { label: 'Save as PDF', accelerator: 'CmdOrCtrl+E', click: () => exportPdf(win, documentManager) },
                { label: 'Save as HTML', accelerator: 'CmdOrCtrl+Shift+E', click: () => exportHtml(win, documentManager) }
            ]
        },
        {
            label: 'Edit',
            submenu: [
                item('Undo', 'CmdOrCtrl+Z', 'edit:undo'),
                item('Redo', 'CmdOrCtrl+Y', 'edit:redo'),
                { type: 'separator' },
                { role: 'cut' },
                { role: 'copy' },
                {
                    label: 'Paste',
                    accelerator: 'CmdOrCtrl+V',
                    registerAccelerator: false,
                    click: () => win.webContents.paste()
                },
                item('Select All', 'CmdOrCtrl+A', 'edit:select-all'),
                { type: 'separator' },
                item('Find', 'CmdOrCtrl+F', 'edit:find'),
                item('Replace', 'CmdOrCtrl+H', 'edit:replace'),
                { type: 'separator' },
                { label: 'Check Spelling', type: 'checkbox', checked: true, click: command('proofing:toggle-spelling') },
                item('Check Grammar (LanguageTool)...', 'CmdOrCtrl+Shift+G', 'proofing:check-grammar'),
                item('Clear Grammar Suggestions', null, 'proofing:clear-grammar')
            ]
        },
        {
            label: 'Insert',
            submenu: [
                item('Equation', 'CmdOrCtrl+Shift+M', 'insert:equation'),
                item('Inline Maths', 'CmdOrCtrl+M', 'insert:inline-math'),
                { type: 'separator' },
                item('Citation', 'CmdOrCtrl+Shift+C', 'insert:citation'),
                item('Cross-reference', 'CmdOrCtrl+Shift+R', 'insert:cross-reference'),
                item('Footnote', 'CmdOrCtrl+Shift+F', 'insert:footnote'),
                item('Bibliography from .bib File...', null, 'insert:bibliography'),
                { type: 'separator' },
                item('Title Block', null, 'insert:title'),
                item('Abstract', null, 'insert:abstract'),
                item('Table of Contents', null, 'insert:toc'),
                item('References List', null, 'insert:references'),
                { type: 'separator' },
                item('Image...', null, 'insert:image'),
                item('PDF Pages...', null, 'insert:pdf'),
                item('Table', null, 'insert:table'),
                item('Chart', null, 'insert:chart'),
                item('Function Plot', null, 'insert:plot'),
                item('Code Block', null, 'insert:code'),
                item('Callout', null, 'insert:callout'),
                item('Columns', null, 'insert:columns'),
                { type: 'separator' },
                item('Page Break', 'CmdOrCtrl+Enter', 'insert:pagebreak')
            ]
        },
        {
            label: 'View',
            submenu: [
                item('Zoom In', 'CmdOrCtrl+=', 'view:zoom-in'),
                item('Zoom Out', 'CmdOrCtrl+-', 'view:zoom-out'),
                item('Actual Size', 'CmdOrCtrl+0', 'view:zoom-reset'),
                item('Fit to Width', 'CmdOrCtrl+Alt+0', 'view:zoom-fit'),
                { type: 'separator' },
                item('Toggle Editor', 'CmdOrCtrl+\\', 'view:toggle-editor'),
                item('Toggle Word Wrap', 'Alt+Z', 'view:word-wrap'),
                { type: 'separator' },
                { role: 'togglefullscreen' },
                { role: 'reload' },
                { role: 'toggleDevTools' }
            ]
        },
        {
            label: 'Help',
            submenu: [
                {
                    label: 'Syntax Guide',
                    click: () => documentManager.newFile(fs.readFileSync(path.join(EXAMPLES, 'syntax-guide.md2'), 'utf-8'))
                },
                {
                    label: 'Example Research Paper',
                    click: () => documentManager.newFile(fs.readFileSync(path.join(EXAMPLES, 'research-paper.md2'), 'utf-8'))
                },
                { type: 'separator' },
                { label: 'Check for Updates...', click: () => checkForUpdatesManually() },
                { label: 'Website', click: () => shell.openExternal(HOMEPAGE) }
            ]
        }
    ];

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { buildMenu };
