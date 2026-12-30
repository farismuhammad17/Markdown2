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

const { app, dialog, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'];
const IMAGE_TYPES = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/bmp': 'bmp',
    'image/svg+xml': 'svg'
};

function timestamp() {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-`
        + `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function savePastedImage(documentDir, bytes, type) {
    const targetDir = documentDir
        ? path.join(documentDir, 'assets')
        : path.join(app.getPath('userData'), 'pasted-images');
    fs.mkdirSync(targetDir, { recursive: true });

    const filePath = path.join(targetDir, `image-${timestamp()}.${IMAGE_TYPES[type] || 'png'}`);
    fs.writeFileSync(filePath, Buffer.from(bytes));
    return filePath;
}

function registerIpcHandlers(win, documentManager) {
    ipcMain.on('doc:dirty', (event, dirty) => documentManager.setDirty(dirty));
    ipcMain.on('doc:open-path', (event, filePath) => documentManager.openPath(filePath));
    ipcMain.on('edit:native', (event, command) => {
        const contents = win.webContents;
        if (typeof contents[command] === 'function') contents[command]();
    });
    ipcMain.on('shell:open-external', (event, url) => {
        if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
    });

    ipcMain.handle('asset:save-image', (event, { bytes, type }) => {
        try {
            return savePastedImage(documentManager.directory, bytes, type);
        } catch (err) {
            dialog.showErrorBox('Could Not Paste Image', err.message);
            return null;
        }
    });

    ipcMain.handle('dialog:pick-bibliography', async () => {
        const result = await dialog.showOpenDialog(win, {
            title: 'Add Bibliography',
            defaultPath: documentManager.directory || undefined,
            filters: [{ name: 'BibTeX', extensions: ['bib', 'bibtex'] }, { name: 'All Files', extensions: ['*'] }],
            properties: ['openFile']
        });
        if (result.canceled) return null;
        return fs.readFileSync(result.filePaths[0], 'utf-8');
    });

    ipcMain.handle('dialog:pick-pdf', async () => {
        const result = await dialog.showOpenDialog(win, {
            title: 'Insert PDF Pages',
            defaultPath: documentManager.directory || undefined,
            filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
            properties: ['openFile']
        });
        return result.canceled ? null : result.filePaths[0];
    });

    ipcMain.handle('dialog:pick-image', async () => {
        const result = await dialog.showOpenDialog(win, {
            title: 'Insert Image',
            defaultPath: documentManager.directory || undefined,
            filters: [{ name: 'Images', extensions: IMAGE_EXTENSIONS }],
            properties: ['openFile']
        });
        return result.canceled ? null : result.filePaths[0];
    });
}

module.exports = { registerIpcHandlers };
