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

const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const path = require('path');

const { DocumentManager } = require('./document');
const { buildMenu } = require('./menu');
const { registerIpcHandlers } = require('./ipc');
const { setupAutoUpdates } = require('./updater');
const { registerProofingHandlers } = require('./proofing');

const RENDERER_ENTRY = path.join(__dirname, '..', 'renderer', 'index.html');
const ICON = path.join(__dirname, '..', '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const APP_ID = 'dev.farismuhd.markdown2';
const OPENABLE_EXTENSIONS = /\.(md2|md|txt)$/i;

let mainWindow = null;
let documentManager = null;

function isExternalUrl(url) {
    return /^(https?:|mailto:)/i.test(url);
}

function guardNavigation(win) {
    win.webContents.on('will-navigate', (event, url) => {
        event.preventDefault();
        if (isExternalUrl(url)) shell.openExternal(url);
    });

    win.webContents.setWindowOpenHandler(({ url }) => {
        if (isExternalUrl(url)) shell.openExternal(url);
        return { action: 'deny' };
    });
}

function fileFromArgv(argv) {
    return argv.slice(app.isPackaged ? 1 : 2).find(arg => OPENABLE_EXTENSIONS.test(arg)) || null;
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        show: false,
        icon: ICON,
        backgroundColor: '#2b2b2b',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            spellcheck: false
        }
    });

    documentManager = new DocumentManager(mainWindow);

    guardNavigation(mainWindow);
    registerIpcHandlers(mainWindow, documentManager);
    registerProofingHandlers(mainWindow);
    buildMenu(mainWindow, documentManager);

    mainWindow.on('close', async (event) => {
        if (documentManager.closeConfirmed) return;
        event.preventDefault();
        if (await documentManager.confirmDiscard()) {
            documentManager.closeConfirmed = true;
            mainWindow.close();
        }
    });

    mainWindow.once('ready-to-show', () => mainWindow.show());
    ipcMain.once('app:ready', () => {
        const initialFile = fileFromArgv(process.argv);
        if (initialFile) documentManager.load(initialFile);
        else documentManager.updateTitle();
        setupAutoUpdates(mainWindow);
    });

    mainWindow.loadFile(RENDERER_ENTRY);
}

if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

app.whenReady().then(() => {
    if (process.platform === 'darwin' && !app.isPackaged) {
        app.dock.setIcon(path.join(__dirname, '..', '..', 'assets', 'icon.png'));
    }

    const allowed = new Set(['clipboard-read', 'clipboard-sanitized-write']);
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        callback(allowed.has(permission));
    });
    session.defaultSession.setPermissionCheckHandler((webContents, permission) => allowed.has(permission));

    createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
