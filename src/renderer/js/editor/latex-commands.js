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

const SYMBOLS = [
    'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa',
    'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi', 'rho', 'varrho', 'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi',
    'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
    'infty', 'partial', 'nabla', 'forall', 'exists', 'nexists', 'emptyset', 'in', 'notin', 'subset', 'subseteq',
    'supset', 'supseteq', 'cup', 'cap', 'setminus', 'times', 'div', 'cdot', 'pm', 'mp', 'circ', 'bullet', 'star',
    'leq', 'geq', 'neq', 'approx', 'equiv', 'sim', 'simeq', 'cong', 'propto', 'll', 'gg', 'perp', 'parallel', 'mid',
    'to', 'gets', 'mapsto', 'implies', 'iff', 'rightarrow', 'leftarrow', 'Rightarrow', 'Leftarrow', 'leftrightarrow',
    'Leftrightarrow', 'uparrow', 'downarrow', 'land', 'lor', 'neg', 'top', 'bot', 'ldots', 'cdots', 'vdots', 'ddots',
    'quad', 'qquad', 'hbar', 'ell', 'Re', 'Im', 'aleph', 'angle', 'degree', 'prime', 'dagger', 'langle', 'rangle',
    'lfloor', 'rfloor', 'lceil', 'rceil', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'arcsin', 'arccos', 'arctan',
    'sinh', 'cosh', 'tanh', 'log', 'ln', 'exp', 'det', 'dim', 'ker', 'max', 'min', 'sup', 'inf', 'arg', 'gcd', 'Pr',
    'nonumber', 'notag'
];

const SNIPPETS = [
    ['frac', '\\frac{${1:a}}{${2:b}}', 'Fraction'],
    ['dfrac', '\\dfrac{${1:a}}{${2:b}}', 'Display-size fraction'],
    ['sqrt', '\\sqrt{${1:x}}', 'Square root'],
    ['sqrt[n]', '\\sqrt[${1:n}]{${2:x}}', 'n-th root'],
    ['sum', '\\sum_{${1:i=1}}^{${2:n}} ', 'Sum'],
    ['prod', '\\prod_{${1:i=1}}^{${2:n}} ', 'Product'],
    ['int', '\\int_{${1:a}}^{${2:b}} ${3:f(x)}\\,\\mathrm{d}${4:x}', 'Integral'],
    ['iint', '\\iint_{${1:D}} ', 'Double integral'],
    ['oint', '\\oint_{${1:C}} ', 'Contour integral'],
    ['lim', '\\lim_{${1:x \\to \\infty}} ', 'Limit'],
    ['binom', '\\binom{${1:n}}{${2:k}}', 'Binomial'],
    ['vec', '\\vec{${1:v}}', 'Vector arrow'],
    ['hat', '\\hat{${1:x}}', 'Hat'],
    ['bar', '\\bar{${1:x}}', 'Bar'],
    ['overline', '\\overline{${1:x}}', 'Overline'],
    ['underline', '\\underline{${1:x}}', 'Underline'],
    ['tilde', '\\tilde{${1:x}}', 'Tilde'],
    ['dot', '\\dot{${1:x}}', 'Dot (time derivative)'],
    ['ddot', '\\ddot{${1:x}}', 'Double dot'],
    ['overbrace', '\\overbrace{${1:x}}^{${2:label}}', 'Overbrace'],
    ['underbrace', '\\underbrace{${1:x}}_{${2:label}}', 'Underbrace'],
    ['mathbb', '\\mathbb{${1:R}}', 'Blackboard bold'],
    ['mathbf', '\\mathbf{${1:x}}', 'Bold'],
    ['mathcal', '\\mathcal{${1:L}}', 'Calligraphic'],
    ['mathrm', '\\mathrm{${1:text}}', 'Upright'],
    ['boldsymbol', '\\boldsymbol{${1:\\alpha}}', 'Bold symbol'],
    ['text', '\\text{${1:text}}', 'Text inside maths'],
    ['operatorname', '\\operatorname{${1:name}}', 'Custom operator'],
    ['left( right)', '\\left( ${1} \\right)', 'Auto-sized parentheses'],
    ['left[ right]', '\\left[ ${1} \\right]', 'Auto-sized brackets'],
    ['left\\{ right\\}', '\\left\\{ ${1} \\right\\}', 'Auto-sized braces'],
    ['left| right|', '\\left| ${1} \\right|', 'Absolute value'],
    ['norm', '\\left\\lVert ${1:x} \\right\\rVert', 'Norm'],
    ['boxed', '\\boxed{${1:x}}', 'Boxed'],
    ['color', '\\color{${1:red}}{${2:x}}', 'Colour'],
    ['tag', '\\tag{${1:1}}', 'Custom equation tag'],
    ['label', '\\label{eq:${1:name}}', 'Equation label'],
    ['ref', '\\ref{${1:label}}', 'Reference (number only)'],
    ['eqref', '\\eqref{eq:${1:name}}', 'Equation reference'],
    ['cite', '\\cite{${1:key}}', 'Citation'],
    ['matrix', '\\begin{pmatrix}\n\t${1:a} & ${2:b} \\\\\n\t${3:c} & ${4:d}\n\\end{pmatrix}', 'Matrix (round brackets)'],
    ['bmatrix', '\\begin{bmatrix}\n\t${1:a} & ${2:b} \\\\\n\t${3:c} & ${4:d}\n\\end{bmatrix}', 'Matrix (square brackets)'],
    ['vmatrix', '\\begin{vmatrix}\n\t${1:a} & ${2:b} \\\\\n\t${3:c} & ${4:d}\n\\end{vmatrix}', 'Determinant'],
    ['cases', '\\begin{cases}\n\t${1:a} & \\text{if } ${2:x > 0} \\\\\n\t${3:b} & \\text{otherwise}\n\\end{cases}', 'Piecewise'],
    ['aligned', '\\begin{aligned}\n\t${1:a} &= ${2:b} \\\\\n\t${3:c} &= ${4:d}\n\\end{aligned}', 'Aligned lines'],
    ['begin{equation}', '\\begin{equation}\n\t${1:E = mc^2}\n\t\\label{eq:${2:name}}\n\\end{equation}', 'Numbered equation'],
    ['begin{align}', '\\begin{align}\n\t${1:a} &= ${2:b} \\\\\n\t${3:c} &= ${4:d}\n\\end{align}', 'Numbered aligned equations'],
    ['begin{gather}', '\\begin{gather}\n\t${1:a = b} \\\\\n\t${2:c = d}\n\\end{gather}', 'Centred equations'],
    ['newpage', '\\newpage', 'Page break'],
    ['pdf', '\\pdf[file="${1:file.pdf}", pages=${2:1}]', 'Pages of a PDF file'],
    ['toc', '\\toc', 'Table of contents'],
    ['maketitle', '\\maketitle', 'Title block from frontmatter'],
    ['references', '\\references', 'Reference list']
];

function latexCompletions(monaco, range) {
    const kind = monaco.languages.CompletionItemKind;
    const rule = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;

    return [
        ...SYMBOLS.map(name => ({ label: `\\${name}`, kind: kind.Constant, insertText: `\\${name}`, filterText: `\\${name}`, range })),
        ...SNIPPETS.map(([name, snippet, detail]) => ({
            label: `\\${name}`,
            kind: kind.Snippet,
            detail,
            insertText: snippet.replace(/\\/g, '\\\\'),
            filterText: `\\${name}`,
            insertTextRules: rule,
            range
        }))
    ];
}

module.exports = { latexCompletions };
