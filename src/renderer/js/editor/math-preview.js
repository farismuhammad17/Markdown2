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

const { renderMath, prepareDisplayMath, mathAvailable } = require('../parser/math');

const INLINE_MATH = /(?<![\\$])\$(?![\s$])((?:\\.|[^$\\])+?)(?<![\s\\])\$(?!\d)/g;
const DISPLAY_MATH = /\$\$([\s\S]+?)\$\$|\\begin\{(equation|align|gather|multline|flalign|alignat)(\*?)\}[\s\S]*?\\end\{\2\3\}/g;
const UPDATE_DELAY_MS = 120;

function findDisplayMath(model, offset) {
    const text = model.getValue();
    DISPLAY_MATH.lastIndex = 0;
    let match;

    while ((match = DISPLAY_MATH.exec(text)) !== null) {
        if (match.index > offset) return null;
        const end = match.index + match[0].length;
        if (offset <= end) {
            const tex = match[1] !== undefined ? match[1] : match[0];
            return { tex: prepareDisplayMath(tex).tex, display: true, end: model.getPositionAt(end) };
        }
    }
    return null;
}

function findInlineMath(model, position) {
    const line = model.getLineContent(position.lineNumber);
    INLINE_MATH.lastIndex = 0;
    let match;

    while ((match = INLINE_MATH.exec(line)) !== null) {
        const start = match.index + 1;
        const end = start + match[0].length;
        if (position.column > start && position.column <= end) {
            return { tex: match[1], display: false, end: { lineNumber: position.lineNumber, column: end } };
        }
    }
    return null;
}

function attachMathPreview(monaco, editor, getMacros) {
    if (!mathAvailable()) return;

    const node = document.createElement('div');
    node.className = 'md2-math-preview';
    let anchor = null;
    let timer = null;

    const widget = {
        getId: () => 'md2.mathPreview',
        getDomNode: () => node,
        getPosition: () => (anchor ? {
            position: anchor,
            preference: [monaco.editor.ContentWidgetPositionPreference.BELOW, monaco.editor.ContentWidgetPositionPreference.ABOVE]
        } : null)
    };
    editor.addContentWidget(widget);

    function update() {
        const model = editor.getModel();
        const position = editor.getPosition();
        const selection = editor.getSelection();
        if (!model || !position || !editor.hasTextFocus() || !selection.isEmpty()) {
            hide();
            return;
        }

        const found = findInlineMath(model, position) || findDisplayMath(model, model.getOffsetAt(position));
        if (!found || !found.tex.trim()) {
            hide();
            return;
        }

        node.innerHTML = renderMath(found.tex, { display: found.display, macros: { ...getMacros() } });
        node.style.display = 'block';
        anchor = found.end;
        editor.layoutContentWidget(widget);
    }

    function hide() {
        if (!anchor) return;
        anchor = null;
        node.style.display = 'none';
        editor.layoutContentWidget(widget);
    }

    const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(update, UPDATE_DELAY_MS);
    };

    editor.onDidChangeCursorPosition(schedule);
    editor.onDidChangeModelContent(schedule);
    editor.onDidBlurEditorText(hide);
    node.style.display = 'none';
}

module.exports = { attachMathPreview };
