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

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;

function plural(count, word) {
    return `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;
}

function countWords(text) {
    const body = text.replace(FRONTMATTER, '');
    const words = body.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
    return { words: words ? words.length : 0, characters: body.replace(/\s/g, '').length };
}

class StatusBar {
    constructor(preview) {
        this.preview = preview;
        this.el = {
            words: document.getElementById('status-words'),
            chars: document.getElementById('status-chars'),
            cursor: document.getElementById('status-cursor'),
            pages: document.getElementById('status-pages'),
            message: document.getElementById('status-message'),
            zoomLevel: document.getElementById('zoom-level')
        };

        document.getElementById('zoom-in').addEventListener('click', () => preview.zoomIn());
        document.getElementById('zoom-out').addEventListener('click', () => preview.zoomOut());
        document.getElementById('zoom-fit').addEventListener('click', () => preview.fitWidth());
        this.el.zoomLevel.addEventListener('click', () => preview.resetZoom());

        preview.onChange(() => this.updatePreview());
    }

    flash(text, duration = 6000) {
        clearTimeout(this.messageTimer);
        this.el.message.textContent = text;
        if (duration) this.messageTimer = setTimeout(() => (this.el.message.textContent = ''), duration);
    }

    updateText(text) {
        const { words, characters } = countWords(text);
        this.el.words.textContent = plural(words, 'word');
        this.el.chars.textContent = plural(characters, 'character');
    }

    updateCursor(position) {
        this.el.cursor.textContent = `Ln ${position.lineNumber}, Col ${position.column}`;
    }

    updatePreview() {
        this.el.pages.textContent = plural(this.preview.pageCount, 'page');
        const percent = Math.round(this.preview.effectiveZoom * 100);
        this.el.zoomLevel.textContent = `${percent}%${this.preview.zoomMode === 'fit' ? ' (fit)' : ''}`;
    }
}

module.exports = { StatusBar };
