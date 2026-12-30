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

const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

function resolveAsset(src, baseDir) {
    if (/^(https?:|data:|file:)/i.test(src)) return src;
    let decoded = src;
    try {
        decoded = decodeURIComponent(src);
    } catch {
        decoded = src;
    }
    const absolute = path.isAbsolute(decoded) ? decoded : path.resolve(baseDir || os.homedir(), decoded);
    return pathToFileURL(absolute).href;
}

function relativeFilePath(filePath, baseDir) {
    const target = baseDir ? path.relative(baseDir, filePath) : filePath;
    return target.split(path.sep).join('/');
}

function relativeAssetPath(filePath, baseDir) {
    return relativeFilePath(filePath, baseDir).replace(/ /g, '%20');
}

module.exports = { resolveAsset, relativeAssetPath, relativeFilePath };
