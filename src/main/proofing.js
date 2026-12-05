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

const { app, dialog, ipcMain, net } = require('electron');
const fs = require('fs');
const path = require('path');

const LANGUAGETOOL_URL = 'https://api.languagetool.org/v2/check';
const DISABLED_RULES = ['WHITESPACE_RULE', 'CONSECUTIVE_SPACES', 'COMMA_PARENTHESIS_WHITESPACE'];

function settingsPath() {
    return path.join(app.getPath('userData'), 'settings.json');
}

function readSettings() {
    try {
        return JSON.parse(fs.readFileSync(settingsPath(), 'utf-8'));
    } catch {
        return {};
    }
}

function writeSettings(settings) {
    try {
        fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 4));
    } catch (err) {
        console.warn('Could not save settings:', err.message);
    }
}

function dictionaryPath() {
    return path.join(app.getPath('userData'), 'dictionary.txt');
}

function readCustomWords() {
    try {
        return fs.readFileSync(dictionaryPath(), 'utf-8').split(/\r?\n/).filter(Boolean);
    } catch {
        return [];
    }
}

function addCustomWord(word) {
    const words = new Set(readCustomWords());
    if (words.has(word)) return;
    words.add(word);
    fs.writeFileSync(dictionaryPath(), [...words].sort().join('\n') + '\n');
}

async function confirmUpload(win) {
    const settings = readSettings();
    if (settings.grammarConsent) return true;

    const { response, checkboxChecked } = await dialog.showMessageBox(win, {
        type: 'question',
        buttons: ['Check Grammar', 'Cancel'],
        defaultId: 0,
        cancelId: 1,
        title: 'Grammar Check',
        message: 'Send this document to LanguageTool?',
        detail: 'Grammar checking uses the free LanguageTool service (languagetool.org). The text of your document is sent to their server to be checked. Maths, code, links and settings are left out.',
        checkboxLabel: "Don't ask again",
        checkboxChecked: false
    });

    if (response !== 0) return false;
    if (checkboxChecked) writeSettings({ ...settings, grammarConsent: true });
    return true;
}

async function checkChunk(chunk, language) {
    const body = new URLSearchParams({
        text: chunk.text,
        language: language || 'auto',
        disabledRules: DISABLED_RULES.join(','),
        disabledCategories: 'TYPOS'
    });

    const response = await net.fetch(LANGUAGETOOL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: body.toString()
    });

    if (response.status === 429) throw new Error('LanguageTool is busy (too many checks). Try again in a minute.');
    if (!response.ok) throw new Error(`LanguageTool returned an error (${response.status}).`);

    const result = await response.json();
    return result.matches.map(match => ({
        offset: chunk.offset + match.offset,
        length: match.length,
        message: match.message,
        replacements: match.replacements.slice(0, 5).map(replacement => replacement.value)
    }));
}

function registerProofingHandlers(win) {
    ipcMain.handle('proofing:custom-words', () => readCustomWords());
    ipcMain.handle('proofing:add-word', (event, word) => addCustomWord(word));

    ipcMain.handle('proofing:grammar', async (event, { chunks, language }) => {
        if (!(await confirmUpload(win))) return { cancelled: true };

        const matches = [];
        for (const chunk of chunks) {
            matches.push(...await checkChunk(chunk, language));
        }
        return { matches };
    });
}

module.exports = { registerProofingHandlers };
