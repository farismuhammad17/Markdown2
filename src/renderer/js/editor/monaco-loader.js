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

const path = require('path');
const { pathToFileURL } = require('url');

const APP_ROOT = path.join(__dirname, '..', '..', '..', '..');
const MONACO_VS = path.join(APP_ROOT, 'node_modules', 'monaco-editor', 'min', 'vs');

function loadMonaco() {
    const amdRequire = window.require;
    amdRequire.config({ paths: { vs: pathToFileURL(MONACO_VS).href } });

    return new Promise((resolve, reject) => {
        amdRequire(['vs/editor/editor.main'], () => resolve(window.monaco), reject);
    });
}

module.exports = { loadMonaco };
