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

const { parseFrontmatter } = require('./frontmatter');
const { parseBlocks } = require('./blocks');
const { createContext } = require('./context');
const { resolveDocument } = require('./resolve');

function parseDocument(rawText, { baseDir = null } = {}) {
    const { global, pages, macros, body } = parseFrontmatter(rawText);
    const ctx = createContext({ config: global, macros, baseDir });
    const blocks = parseBlocks(body.split(/\r?\n/), ctx);
    const resolved = resolveDocument(blocks, ctx);
    const frontmatterLines = rawText.slice(0, rawText.length - body.length).split('\n').length;

    return {
        config: { global, pages },
        blocks: resolved.blocks,
        blockLines: resolved.blocks.map(block => block.line + frontmatterLines),
        footnotes: resolved.footnotes,
        completions: resolved.completions,
        macros
    };
}

module.exports = { parseDocument };
