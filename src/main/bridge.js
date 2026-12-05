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

const { ipcMain } = require('electron');

let nextRequestId = 0;

function requestFromRenderer(win, channel, payload) {
    const id = ++nextRequestId;
    const replyChannel = `${channel}:reply`;

    return new Promise(resolve => {
        const onReply = (event, replyId, data) => {
            if (replyId !== id) return;
            ipcMain.removeListener(replyChannel, onReply);
            resolve(data);
        };

        ipcMain.on(replyChannel, onReply);
        win.webContents.send(channel, id, payload);
    });
}

module.exports = { requestFromRenderer };
