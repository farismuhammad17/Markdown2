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

const { app, clipboard, dialog, ipcMain, nativeImage, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'];
const IMAGE_FORMATS = ['image/png', 'PNG', 'image/jpeg', 'image/bmp'];

function readClipboardText() {
    try {
        return clipboard.readText() || '';
    } catch {
        return '';
    }
}

function readClipboardImage() {
    try {
        if (typeof clipboard.readImage === 'function') {
            const image = clipboard.readImage();
            if (image && !image.isEmpty()) return image;
        }

        if (typeof clipboard.readBuffer === 'function') {
            const available = clipboard.availableFormats();
            for (const format of IMAGE_FORMATS) {
                if (!available.includes(format)) continue;
                const image = nativeImage.createFromBuffer(clipboard.readBuffer(format));
                if (!image.isEmpty()) return image;
            }
        }
    } catch (err) {
        console.warn('Could not read image from clipboard:', err.message);
    }
    return null;
}

function timestamp() {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-`
        + `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function savePastedImage(documentDir) {
    const image = readClipboardImage();
    if (!image) return null;

    const targetDir = documentDir
        ? path.join(documentDir, 'assets')
        : path.join(app.getPath('userData'), 'pasted-images');
    fs.mkdirSync(targetDir, { recursive: true });

    const filePath = path.join(targetDir, `image-${timestamp()}.png`);
    fs.writeFileSync(filePath, image.toPNG());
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

    ipcMain.handle('clipboard:read', () => {
        const text = readClipboardText();
        return { text, hasImage: !text && readClipboardImage() !== null };
    });

    ipcMain.handle('clipboard:save-image', () => {
        try {
            return savePastedImage(documentManager.directory);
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
