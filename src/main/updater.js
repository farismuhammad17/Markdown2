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

const { app, dialog } = require('electron');

let autoUpdater = null;
try {
    ({ autoUpdater } = require('electron-updater'));
} catch {
    autoUpdater = null;
}

let win = null;
let manualCheck = false;

function setupAutoUpdates(mainWindow) {
    win = mainWindow;
    if (!autoUpdater || !app.isPackaged) return;

    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('update-downloaded', async info => {
        const { response } = await dialog.showMessageBox(win, {
            type: 'info',
            buttons: ['Restart Now', 'Later'],
            defaultId: 0,
            cancelId: 1,
            title: 'Update Ready',
            message: `Markdown2 ${info.version} is ready to install.`,
            detail: 'Restart now, or it will be installed the next time you close Markdown2.'
        });
        if (response === 0) autoUpdater.quitAndInstall();
    });

    autoUpdater.on('update-not-available', () => {
        if (!manualCheck) return;
        manualCheck = false;
        dialog.showMessageBox(win, { type: 'info', message: `You're on the latest version (${app.getVersion()}).` });
    });

    autoUpdater.on('error', err => {
        if (manualCheck) dialog.showErrorBox('Update Check Failed', err.message);
        manualCheck = false;
    });

    autoUpdater.checkForUpdates().catch(() => {});
}

function checkForUpdatesManually() {
    if (!autoUpdater || !app.isPackaged) {
        dialog.showMessageBox(win, { type: 'info', message: 'Updates are only available in the installed app.' });
        return;
    }
    manualCheck = true;
    autoUpdater.checkForUpdates().catch(() => {});
}

module.exports = { setupAutoUpdates, checkForUpdatesManually };
