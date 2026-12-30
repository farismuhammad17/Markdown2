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

const { latexCompletions } = require('./latex-commands');

const LANGUAGE_ID = 'md2';

const INLINE_RULES = [
    [/`[^`]+`/, 'variable'],
    [/\$\$[^$]+\$\$/, 'number'],
    [/\$(?=\S)(?:\\.|[^$\\])+?\$/, 'number'],
    [/\^\[/, 'string.escape'],
    [/\[\^[^\]]+\]/, 'string.escape'],
    [/\[-?@[^\]]+\]/, 'tag'],
    [/@[A-Za-z0-9_][\w:./-]*[\w]/, 'tag'],
    [/\\(ref|eqref|cite|citet|citep)\{[^}]*\}/, 'tag'],
    [/\*\*[^*]+\*\*/, 'strong'],
    [/__[^_]+__/, 'strong'],
    [/\*[^*\s][^*]*\*/, 'emphasis'],
    [/~~[^~]+~~/, 'comment'],
    [/==[^=]+==/, 'string'],
    [/!?\[[^\]]*\]\([^)]*\)/, 'string.link'],
    [/\\./, 'string.escape'],
    [/[^`*_~=![\\$@^]+/, ''],
    [/./, '']
];

const LANGUAGE = {
    defaultToken: '',
    start: 'start',
    tokenizer: {
        start: [
            [/^---\s*$/, { token: 'delimiter', switchTo: '@frontmatter' }],
            [/^/, { token: '', switchTo: '@root' }]
        ],
        frontmatter: [
            [/^---\s*$/, { token: 'delimiter', switchTo: '@root' }],
            [/^\s*PAGE\s+\d+\s*:/i, 'keyword'],
            [/^(\s*)([\w-]+)(\s*:)(.*)$/, ['', 'attribute.name', 'delimiter', 'attribute.value']]
        ],
        root: [
            [/^\s*(```|~~~).*$/, { token: 'string', next: '@code' }],
            [/^\s*\$\$(?!.*\$\$).*$/, { token: 'number', next: '@displayMath' }],
            [/^\s*\\begin\{(equation|align|gather|multline|flalign|alignat)\*?\}.*$/, { token: 'number', next: '@environment' }],
            [/^\s*\\(newpage|pagebreak|clearpage|toc|tableofcontents|maketitle|references|printbibliography)\s*$/, 'keyword'],
            [/^\s*\\pdf\s*\[.*\]\s*$/, 'keyword'],
            [/^\s*\[\^[^\]]+\]:/, 'string.escape'],
            [/^:::.*$/, 'keyword'],
            [/^\s*\+\+\+\s*$/, 'keyword'],
            [/^\s*[CR]?#{1,6}\s.*$/, 'type'],
            [/^\s*(-{3,}|\*{3,}|_{3,})\s*$/, 'delimiter'],
            [/^\s*[CR]?!\[.*$/, 'string.link'],
            [/^\s*\|.*$/, 'number'],
            [/^\s*:\s.*$/, 'comment'],
            [/^\s*>/, 'comment'],
            [/^\s*([-*+]|\d+[.)])(?=\s)/, 'keyword'],
            ...INLINE_RULES
        ],
        displayMath: [
            [/.*\$\$.*$/, { token: 'number', next: '@pop' }],
            [/.*$/, 'number']
        ],
        environment: [
            [/.*\\end\{\w+\*?\}.*$/, { token: 'number', next: '@pop' }],
            [/.*$/, 'number']
        ],
        code: [
            [/^\s*(```|~~~)\s*$/, { token: 'string', next: '@pop' }],
            [/.*$/, 'variable.source']
        ]
    }
};

const COMPLETION_KEYWORDS = [
    ['chart bar', '::: chart bar\ntitle: ${1:Title}\nlabels: ${2:A, B, C}\n${3:Series}: ${4:1, 2, 3}\n:::'],
    ['chart line', '::: chart line\ntitle: ${1:Title}\nlabels: ${2:Jan, Feb, Mar}\n${3:Series}: ${4:1, 2, 3}\n:::'],
    ['chart pie', '::: chart pie\ntitle: ${1:Title}\nlabels: ${2:A, B, C}\n${3:Share}: ${4:50, 30, 20}\n:::'],
    ['plot', '::: plot\nx: ${1:-10}, ${2:10}\nf(x) = ${3:sin(x)}\n:::'],
    ['note', '::: note ${1:Note}\n$0\n:::'],
    ['tip', '::: tip ${1:Tip}\n$0\n:::'],
    ['warning', '::: warning ${1:Warning}\n$0\n:::'],
    ['center', '::: center\n$0\n:::'],
    ['abstract', '::: abstract\n$0\n:::'],
    ['bibliography', '::: bibliography\n@article{${1:key},\n    author = {${2:Last, First}},\n    title = {${3:Title}},\n    journal = {${4:Journal}},\n    year = {${5:2026}}\n}\n:::'],
    ['columns', '::: columns\n${1:Left}\n+++\n${2:Right}\n:::']
];

const LABEL_KINDS = { figure: 'Figure', table: 'Table', equation: 'Equation', section: 'Section' };

function isInsideMath(model, position) {
    const before = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
    const dollars = (before.replace(/\\\$/g, '').replace(/\$\$/g, '').match(/\$/g) || []).length;
    if (dollars % 2 === 1) return true;

    let start = position.lineNumber;
    while (start > 1 && position.lineNumber - start < 60 && !/^\s*$/.test(model.getLineContent(start - 1))) start--;

    let inside = false;
    for (let line = start; line <= position.lineNumber; line++) {
        let text = model.getLineContent(line);
        if (line === position.lineNumber) text = before;
        if (/^\s*\\begin\{/.test(text)) inside = true;
        if (/\\end\{/.test(text)) inside = false;
        if (((text.match(/\$\$/g) || []).length) % 2 === 1) inside = !inside;
    }
    return inside;
}

function registerMd2Language(monaco, getDocumentInfo = () => ({})) {
    monaco.languages.register({ id: LANGUAGE_ID, extensions: ['.md2'] });
    monaco.languages.setMonarchTokensProvider(LANGUAGE_ID, LANGUAGE);
    monaco.languages.setLanguageConfiguration(LANGUAGE_ID, {
        autoClosingPairs: [
            { open: '(', close: ')' },
            { open: '[', close: ']' },
            { open: '{', close: '}' },
            { open: '`', close: '`' }
        ],
        surroundingPairs: [
            { open: '*', close: '*' },
            { open: '_', close: '_' },
            { open: '`', close: '`' },
            { open: '=', close: '=' },
            { open: '~', close: '~' }
        ]
    });

    monaco.languages.registerCompletionItemProvider(LANGUAGE_ID, {
        triggerCharacters: [':'],
        provideCompletionItems(model, position) {
            const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
            if (!/^:::\s*\w*$/.test(linePrefix)) return { suggestions: [] };

            const range = new monaco.Range(position.lineNumber, 1, position.lineNumber, position.column);
            return {
                suggestions: COMPLETION_KEYWORDS.map(([label, snippet]) => ({
                    label: `::: ${label}`,
                    kind: monaco.languages.CompletionItemKind.Snippet,
                    insertText: snippet,
                    insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                    range
                }))
            };
        }
    });

    monaco.languages.registerCompletionItemProvider(LANGUAGE_ID, {
        triggerCharacters: ['\\'],
        provideCompletionItems(model, position) {
            const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
            const match = linePrefix.match(/\\[A-Za-z[\]{}|]*$/);
            if (!match) return { suggestions: [] };
            if (!isInsideMath(model, position) && !/^\s*\\\w*$/.test(linePrefix) && !/\\(r|e|c)\w*$/.test(match[0])) {
                return { suggestions: [] };
            }

            const range = new monaco.Range(position.lineNumber, position.column - match[0].length, position.lineNumber, position.column);
            return { suggestions: latexCompletions(monaco, range) };
        }
    });

    monaco.languages.registerCompletionItemProvider(LANGUAGE_ID, {
        triggerCharacters: ['@', '{', ','],
        provideCompletionItems(model, position) {
            const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
            const at = linePrefix.match(/-?@([\w:./-]*)$/);
            const braced = linePrefix.match(/\\(ref|eqref|cite|citet|citep)\{(?:[^}]*,)?\s*([\w:./-]*)$/);
            if (!at && !braced) return { suggestions: [] };

            const typed = at ? at[1] : braced[2];
            const range = new monaco.Range(position.lineNumber, position.column - typed.length, position.lineNumber, position.column);
            const info = getDocumentInfo().completions || { labels: [], citations: [] };
            const kind = monaco.languages.CompletionItemKind;
            const wantsLabels = !braced || braced[1] === 'ref' || braced[1] === 'eqref';
            const wantsCitations = !braced || braced[1].startsWith('cite');

            const suggestions = [
                ...(wantsLabels ? info.labels : []).map(label => ({
                    label: label.key,
                    kind: kind.Reference,
                    detail: LABEL_KINDS[label.kind] || 'Label',
                    insertText: label.key,
                    range
                })),
                ...(wantsCitations ? info.citations : []).map(entry => ({
                    label: entry.key,
                    kind: kind.Value,
                    detail: entry.title,
                    insertText: entry.key,
                    range
                }))
            ];
            return { suggestions };
        }
    });

    return LANGUAGE_ID;
}

module.exports = { registerMd2Language };
