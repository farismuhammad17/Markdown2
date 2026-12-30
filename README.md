# Markdown2

A Markdown PDF editor with live preview. This application allows you to write Markdown and see the rendered output in real-time, as well as export your documents to PDF format.

## Features

- Live, paginated preview with zoom (Ctrl+= / Ctrl+- / Ctrl+0, or Ctrl+scroll over the preview)
- LaTeX maths via KaTeX: inline `$...$`, display `$$...$$`, `\begin{align}` and numbered equations, custom macros, and a live preview
- Citations from a BibTeX bibliography stored inside the document (APA, IEEE or Harvard), with an automatic reference list
- Cross-references to figures, tables, equations and sections, all numbered automatically
- Footnotes placed at the bottom of the page they belong to
- Title block, abstract, table of contents with page numbers, numbered sections
- Headers and footers with page numbers, links, title, author, date and current section
- Paragraphs, lists, tables and code continue across page breaks
- Export to PDF (Ctrl+E) with bookmarks, clickable links and title/author metadata, or standalone HTML (Ctrl+Shift+E), and print (Ctrl+P)
- Merge other PDFs, or selected pages of them, anywhere in the document
- Images, tables, charts, function plots, code blocks, callouts, columns and page breaks
- Paste or drag images straight into the editor
- Works fully offline: Latin Modern (Computer Modern) fonts are bundled
- Spell checking as you type, plus optional grammar checking through LanguageTool (Edit > Check Grammar)
- The preview follows your cursor, keeping what you are editing in view
- Updates itself automatically from GitHub releases

Open **Help > Syntax Guide** for a live example of every feature, and **Help > Example Research Paper** for a complete paper.

## Syntax reference

### Document settings

Every document can start with a settings block between two `---` lines. Each line is `key: value`; empty values are ignored, so you only fill in what you need. **File > New** creates a document with every setting listed at its default.

```
---
title: My Paper
author: Ada Lovelace; Alan Turing
font-size: 11pt
footer-center: Page \page of \pages
---
```

**Document information**

| Setting | Default | Meaning |
|:--|:--|:--|
| `title` | | Document title, used by `\maketitle`, headers/footers and the PDF metadata |
| `subtitle` | | Shown under the title by `\maketitle` |
| `author` | | One or more authors, separated by `;` |
| `affiliation` | | Shown under the authors by `\maketitle` |
| `date` | | Any text, or `today` for the current date |
| `keywords` | | Comma-separated; shown under the abstract and stored in the PDF |
| `subject` | | Stored in the PDF metadata |
| `language` | `en-US` | `en-US` checks American spelling; empty or another `en` variant (`en-GB`, `en-IN` ...) also accepts British spellings; a non-English language turns spell checking off |
| `spellcheck` | `on` | `off` turns spell checking off for this document |

**Page**

| Setting | Default | Meaning |
|:--|:--|:--|
| `size` | | `A3`, `A4`, `A5`, `B5`, `Letter` or `Legal` (sets `width` and `height`) |
| `orientation` | | `landscape` swaps width and height |
| `width`, `height` | `210mm`, `297mm` | Page size in any CSS unit (`mm`, `cm`, `in`, `pt`, `px`) |
| `margin-top`, `margin-right`, `margin-bottom`, `margin-left` | `20mm` each | Page margins |
| `border-width`, `border-color`, `border-style` | `0px`, `#000000`, `solid` | Border around the page (`solid`, `dashed`, `dotted`, `double`) |
| `background` | `#ffffff` | Page colour |

**Text**

| Setting | Default | Meaning |
|:--|:--|:--|
| `font-family` | `"Computer Modern Serif", serif` | Bundled fonts: `Computer Modern Serif`, `Computer Modern Sans`, `Computer Modern Typewriter` (also available as `Latin Modern Roman`, `Latin Modern Sans`, `Latin Modern Mono`); any installed font also works |
| `font-size` | `10pt` | Body text size |
| `line-height` | `1.5` | Line spacing |
| `text-align` | `left` | `left`, `center`, `right` or `justify` |
| `color` | `#111111` | Text colour |

**Headers, footers and page numbers**

| Setting | Default | Meaning |
|:--|:--|:--|
| `header-left`, `header-center`, `header-right` | | Text at the top of every page |
| `footer-left`, `footer-center`, `footer-right` | | Text at the bottom of every page |
| `header-line`, `footer-line` | `off` | `on` draws a thin rule under the header / above the footer |
| `first-page-header`, `first-page-footer` | `on` | `off` hides the header / footer on page 1 |
| `first-page-number` | `1` | The number the first page gets; every page number (including the table of contents) counts on from it |

Header and footer text can contain:

| Write | Shows |
|:--|:--|
| `\page` (or `{n}`) | The current page number |
| `\pages` (or `{total}`) | The last page number |
| `\title`, `\author`, `\date` | The values from the settings |
| `\section` | The current top-level section heading |
| `**bold**`, `*italic*` | Formatting |
| `[text](https://...)`, `<https://...>`, `<mailto:...>` | Clickable links (also clickable in the exported PDF) |

Example: `footer-center: Page \page of \pages` and `header-right: [My website](https://example.com)`.

The older `page-numbers: left|center|right` with `page-number-format:` still works and is the same as setting a footer.

**Numbering and labels**

| Setting | Default | Meaning |
|:--|:--|:--|
| `number-sections` | `false` | `true` numbers headings (1, 1.1, 1.1.1 ...); a number such as `2` starts numbering at `##` |
| `number-figures` | `true` | Numbers images, charts and plots that have a caption or label |
| `number-tables` | `true` | Numbers tables that have a caption or label |
| `number-equations` | `false` | `true` numbers every display equation, not only labelled ones |
| `figure-prefix`, `table-prefix`, `equation-prefix`, `section-prefix` | `Figure`, `Table`, `Equation`, `Section` | Words used in captions and cross-references |
| `toc-title` | `Contents` | Heading of the table of contents |
| `toc-depth` | `3` | Deepest heading level listed in the table of contents |
| `abstract-title` | `Abstract` | Heading of the abstract |

**Citations**

| Setting | Default | Meaning |
|:--|:--|:--|
| `citation-style` | `apa` | `apa`, `ieee` or `harvard` |
| `bibliography` | | A `.bib` file next to the document (comma-separate several); not needed if the bibliography is inside the document |
| `references-title` | `References` | Heading of the reference list |
| `nocite` | `false` | `all` lists every bibliography entry, not only cited ones |

**Maths macros**: a line such as `\R: \mathbb{R}` or `\norm: \left\lVert #1 \right\rVert` defines a LaTeX command for the whole document.

**Per-page settings**: write `PAGE 2:` followed by indented settings to change only that page, for example:

```
PAGE 1:
    margin-top: 40mm
    footer-center:
```

### Text

| Write | Result |
|:--|:--|
| A blank line | Starts a new paragraph |
| `\` or two spaces at the end of a line | Line break inside a paragraph |
| `**bold**` | **bold** |
| `*italic*` | *italic* |
| `__underline__` | underlined text |
| `~~strike~~` | struck-through text |
| `==highlight==` | highlighted text |
| `` `code` `` | inline code |
| `H~2~O` | subscript |
| `x^2^` | superscript |
| `[text](https://example.com)` | a link |
| `[text](#section-id)` | a link to a heading in the same document |
| `<https://example.com>` | the address as a link |
| `![alt](icon.png)` | a small image inside a line of text |
| `\*` | a literal `*`; works for `` \ ` * _ ~ = ^ [ ] ( ) ! \| # { } + - . > $ @ `` |

### Headings

`#` to `######` followed by a space make headings of level 1 to 6.

- `C# Title` centres a heading and `R# Title` right-aligns it.
- `## Methods {#sec:methods}` gives the heading a label for cross-references.
- `## Preface {-}` leaves the heading out of section numbering.

### Lists and quotes

```
- Bullet (also * or +)
    - Nested by four spaces
    - [ ] Open task
    - [x] Done task
1. Numbered
2. Numbered

> A quote
> > A nested quote
```

`---`, `***` or `___` on their own line draw a horizontal rule.

### Images

```
C![Alt text](images/photo.png "Caption"){width=50% #fig:photo}
```

- `C` centres the image and `R` right-aligns it (or use `align=center` / `align=right` in the braces).
- Options in the braces: `width`, `height`, `align`, `caption`, and `#fig:name` to label it.
- Paths are relative to the saved document; wrap paths with spaces in `<...>`, e.g. `![x](<my photo.png>)`.
- Images with a caption or label are numbered ("Figure 1: ...").
- You can paste an image (Ctrl+V) or drag one into the editor; it is saved to an `assets` folder next to the document.

### PDF pages

Merge another PDF into the document, or only some of its pages, by writing on a line of its own:

```
\pdf[file="appendix.pdf"]
\pdf[file="reports/2025 results.pdf", pages=1, 2, 5-8]
\pdf[file="/home/ada/scans/form.pdf", pages=3-]
```

- `file` is absolute, or relative to the saved document. **Insert > PDF Pages** picks a file for you.
- `pages` is optional; without it every page is added. Pages appear in the order you list them: `5-8` is a range, `3-` runs to the last page and `4-1` is reversed.
- Each page takes up a whole page and keeps its own size. It counts towards page numbers but gets no header or footer.
- In exported PDFs the original pages are merged in, so their text stays selectable. Print and HTML export use images of the pages, as does PDF export for files with copy protection. Files that need a password to open cannot be added.
- `\pdf` cannot be used inside another block, such as a callout or columns.

### Tables

```
| Left | Centre | Right |
|:-----|:------:|------:|
| a    | b      | c     |
: Caption {#tbl:results style="grid striped"}
```

- The colons in the divider row set each column's alignment.
- The optional `: Caption` line underneath adds a numbered caption; `#tbl:name` labels the table, and `style=` can be `grid`, `striped` or both.
- Write `\|` for a literal pipe; maths in cells may contain `|`.
- Long tables continue onto the next page with the header row repeated.

### Code

````
```python
print("hello")
```
````

`~~~` works the same way. Long code blocks continue across pages.

### Maths

| Write | Result |
|:--|:--|
| `$E = mc^2$` | Inline maths |
| `$$ ... $$` on its own lines | Display equation |
| `$$ ... $$ {#eq:name}` | Numbered, labelled equation |
| `$$ ... $$ {-}` | Never numbered |
| `\begin{equation} ... \end{equation}` | Numbered equation (also `align`, `gather`, `multline`, `flalign`, `alignat`) |
| `\begin{align*} ... \end{align*}` | The starred version is unnumbered |
| `\label{eq:name}` inside an equation | Labels it, as in LaTeX |
| `\nonumber` or `\notag` | Removes the number |
| `\tag{A}` | A custom tag |
| `\$` | A literal dollar sign |

Everything KaTeX supports works: fractions, roots, matrices (`pmatrix`, `bmatrix`, `vmatrix`), `cases`, `aligned`, colours, `\boxed`, `\text`, `\operatorname` and so on. In the editor, typing `\` inside maths suggests commands, and a rendered preview appears under the cursor.

### Cross-references

Label something (`{#fig:...}`, `{#tbl:...}`, `{#eq:...}`, `{#sec:...}`), then refer to it anywhere:

| Write | Result |
|:--|:--|
| `@fig:photo` | Figure 1 |
| `-@fig:photo` | 1 |
| `@eq:energy` | Equation (2) |
| `\eqref{eq:energy}` | (2) |
| `\ref{tbl:results}` | 3 |
| `@sec:methods` | Section 2.1 (or the heading text if sections are not numbered) |

Typing `@` in the editor suggests your labels and citation keys.

### Citations and bibliography

Put BibTeX entries in a `::: bibliography` block, usually at the end of the document, so the references travel with the file. **Insert > Bibliography from .bib File** copies a `.bib` file in for you. To keep them in a separate file instead, set `bibliography: refs.bib`.

```
::: bibliography
@article{smith2020,
    author = {Smith, John and Jones, Kate},
    title = {A Study of Things},
    journal = {Journal of Things},
    year = {2020}
}
:::
```

| Write | APA result |
|:--|:--|
| `[@smith2020]` | (Smith & Jones, 2020) |
| `[@smith2020, p. 12]` | (Smith & Jones, 2020, p. 12) |
| `[@smith2020; @lee2018]` | (Smith & Jones, 2020; Lee, 2018) |
| `@smith2020` | Smith and Jones (2020) |
| `\cite{smith2020}`, `\citep{...}`, `\citet{...}` | LaTeX equivalents |

The reference list appears where you write `\references` (or `\printbibliography`), or at the end of the document if you don't.

### Footnotes

```
A sentence with a note.^[The note text.]

A sentence with a named note.[^detail]

[^detail]: The note text, defined anywhere.
    Indented lines continue the note.
```

Footnotes are numbered automatically and placed at the bottom of the page where they are referenced.

### Paper structure

| Write | Result |
|:--|:--|
| `\maketitle` | Title block from `title`, `subtitle`, `author`, `affiliation` and `date` |
| `::: abstract` ... `:::` | Abstract, followed by the `keywords` |
| `\toc` (or `\tableofcontents`) | Table of contents with page numbers |
| `\references` | The reference list |
| `\newpage` (or `\pagebreak`, `\clearpage`) | Starts a new page |

### Charts

```
::: chart bar {#fig:sales}
title: Quarterly results
labels: Q1, Q2, Q3, Q4
Revenue: 12, 19, 14, 22
Costs: 8, 11, 9, 13
:::
```

- Types: `bar`, `line`, `area`, `pie`, `donut`.
- Every line that is not an option is a data series: `Name: value, value, ...`.
- Options: `title`, `labels` (or `x`), `x-label`, `y-label`, `width` (e.g. `60%`), `height` (in px, default 320), `min`, `max`, `legend: off`, `stacked: on` (bar charts), `colors: #hex, #hex`, `caption`, `label`.

### Function plots

```
::: plot
title: Trigonometry
x: -2pi, 2pi
y: -2, 2
f(x) = sin(x)
g(x) = cos(x)
Damped: exp(-x^2/4) * sin(3x)
:::
```

- Each function is `f(x) = ...`, `y = ...` or `Name: ...` (the name appears in the legend).
- Options: `x` and `y` ranges, `x-label`, `y-label`, `grid: off`, `samples`, `legend`, `colors`, `width`, `height`, `caption`, `label`.
- Expressions support `+ - * / ^`, brackets, implicit multiplication (`2x`, `3sin(x)`), the constants `pi`, `e`, `tau`, and the functions `sin cos tan asin acos atan sinh cosh tanh sqrt cbrt abs exp ln log log2 floor ceil round sign min max pow`.

### Callouts and layout

```
::: note Optional title
Text inside a box.
:::
```

| Block | Result |
|:--|:--|
| `::: note`, `::: tip`, `::: warning`, `::: important` | Coloured callout boxes; text after the name is the title |
| `::: center`, `::: right`, `::: left`, `::: justify` | Aligns everything inside |
| `::: columns` ... `+++` ... `:::` | Side-by-side columns separated by `+++` lines |
| `::: columns 2 1` | Column width ratios (here the first column is twice as wide) |

Blocks can be nested, e.g. a chart inside a column.

## Keyboard shortcuts

| Shortcut | Action |
|:--|:--|
| Ctrl+N / Ctrl+O | New / open |
| Ctrl+S / Ctrl+Shift+S | Save / save as |
| Ctrl+E / Ctrl+Shift+E | Export PDF / export HTML |
| Ctrl+P | Print |
| Ctrl+F / Ctrl+H | Find / replace |
| Ctrl+= / Ctrl+- / Ctrl+0 / Ctrl+Alt+0 | Zoom in / out / actual size / fit to width |
| Ctrl+\ | Show or hide the editor |
| Alt+Z | Word wrap |
| Ctrl+Enter | Page break |
| Ctrl+M / Ctrl+Shift+M | Inline maths / equation |
| Ctrl+Shift+C / Ctrl+Shift+R / Ctrl+Shift+F | Citation / cross-reference / footnote |
| Ctrl+. or right-click | Spelling and grammar suggestions |
| Ctrl+Shift+G | Check grammar (LanguageTool, online) |

## Project layout

```
src/
    main/                Electron main process
        main.js          app and window setup
        menu.js          application menu
        document.js      open / save / unsaved-changes handling
        export.js        PDF, HTML and print
        merge-pdf.js     merging \pdf pages into the exported PDF
        ipc.js           image and dialog handlers
        updater.js       automatic updates from GitHub releases
        proofing.js      custom dictionary and grammar checks
        bridge.js        request/reply helper for talking to the renderer
    renderer/
        index.html
        styles/          fonts, app layout, page content, print rules
        js/
            app.js       renderer entry point
            editor/      Monaco loading, md2 language, completions, maths preview, spelling, commands
            parser/      frontmatter, blocks, inline, maths, BibTeX, citations, cross-references
            charts/      SVG charts, function plots, expression parser
            preview/     pagination, merged PDF pages, headers/footers, zoom, HTML export
            ui/          status bar
            util/        shared helpers
assets/                  app icons and the spelling dictionary
fonts/                   Latin Modern fonts (GUST Font License)
examples/
    syntax-guide.md2
    research-paper.md2
```

## Development

Needs Node.js 22.12 or newer (releases are built with 24).

```
npm install
npm start
```

On Ubuntu 24.04 and newer, if the app stops with an error about the SUID sandbox helper, run this once after each Electron install or update:

```
sudo chown root:root node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
```

## Releasing

Every push to `main` builds Windows, macOS and Linux installers on GitHub Actions and publishes them as a GitHub release. Installed copies of the app update themselves from those releases.

```
git add .
git commit -m "your message"
git push origin main
```

Put `[skip ci]` in the commit message to push without making a release.

## Third-party licences

The fonts in `fonts/` are Latin Modern by GUST e-foundry, distributed under the GUST Font License (see `fonts/GUST-FONT-LICENSE.txt`). Maths rendering uses [KaTeX](https://katex.org) (MIT) and PDF metadata uses [pdf-lib](https://pdf-lib.js.org) (MIT). The spelling dictionary in `assets/dictionaries/` is built from the SCOWL English word lists by Kevin Atkinson (see `assets/dictionaries/LICENSE-en-US.txt`).

---

*This project is licensed under the Apache 2.0 license. See [LICENSE](./LICENSE) for more information*
