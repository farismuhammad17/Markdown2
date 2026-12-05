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

const { dialog } = require('electron');
const fs = require('fs');
const path = require('path');

const { requestFromRenderer } = require('./bridge');

const OPEN_FILTERS = [
    { name: 'Markdown2 Files', extensions: ['md2', 'md'] },
    { name: 'All Files', extensions: ['*'] }
];

const SAVE_FILTERS = [
    { name: 'Markdown2 Files', extensions: ['md2'] },
    { name: 'Markdown Files', extensions: ['md'] }
];

class DocumentManager {
    constructor(win) {
        this.win = win;
        this.filePath = null;
        this.dirty = false;
        this.closeConfirmed = false;
    }

    get directory() {
        return this.filePath ? path.dirname(this.filePath) : null;
    }

    updateTitle() {
        const name = this.filePath || 'Untitled.md2';
        this.win.setTitle(`Markdown2 - ${name}${this.dirty ? ' •' : ''}`);
    }

    setDirty(dirty) {
        if (this.dirty === dirty) return;
        this.dirty = dirty;
        this.updateTitle();
    }

    sendDocument(content, filePath) {
        this.filePath = filePath;
        this.dirty = false;
        this.updateTitle();
        this.win.webContents.send('doc:load', { content, filePath });
    }

    async confirmDiscard() {
        if (!this.dirty) return true;

        const { response } = await dialog.showMessageBox(this.win, {
            type: 'warning',
            buttons: ['Save', "Don't Save", 'Cancel'],
            defaultId: 0,
            cancelId: 2,
            title: 'Unsaved Changes',
            message: 'Do you want to save the changes you made?',
            detail: "Your changes will be lost if you don't save them."
        });

        if (response === 2) return false;
        if (response === 1) return true;
        return this.save(false);
    }

    async newFile(content = null) {
        if (!(await this.confirmDiscard())) return;
        this.sendDocument(content, null);
    }

    async open() {
        if (!(await this.confirmDiscard())) return;

        const result = await dialog.showOpenDialog(this.win, {
            title: 'Open Markdown2 File',
            filters: OPEN_FILTERS,
            properties: ['openFile']
        });

        if (!result.canceled && result.filePaths.length > 0) {
            this.load(result.filePaths[0]);
        }
    }

    async openPath(filePath) {
        if (!(await this.confirmDiscard())) return;
        this.load(filePath);
    }

    load(filePath) {
        try {
            this.sendDocument(fs.readFileSync(filePath, 'utf-8'), filePath);
        } catch (err) {
            dialog.showErrorBox('Could Not Open File', err.message);
        }
    }

    async save(saveAs) {
        let targetPath = this.filePath;

        if (!targetPath || saveAs) {
            const result = await dialog.showSaveDialog(this.win, {
                title: 'Save Markdown2 File',
                defaultPath: targetPath || 'untitled.md2',
                filters: SAVE_FILTERS
            });

            if (result.canceled || !result.filePath) return false;
            targetPath = result.filePath;
        }

        const content = await requestFromRenderer(this.win, 'doc:get-content');

        try {
            fs.writeFileSync(targetPath, content, 'utf-8');
        } catch (err) {
            dialog.showErrorBox('Save Failed', err.message);
            return false;
        }

        this.filePath = targetPath;
        this.dirty = false;
        this.updateTitle();
        this.win.webContents.send('doc:saved', { filePath: targetPath });
        return true;
    }

    exportPath(extension) {
        return this.filePath
            ? this.filePath.replace(/\.(md2|md|txt)$/i, `.${extension}`)
            : `document.${extension}`;
    }
}

module.exports = { DocumentManager };
