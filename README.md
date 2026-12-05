# Markdown2

A Markdown PDF editor with live preview. This application allows you to write Markdown and see the rendered output in real-time, as well as export your documents to PDF format.

## Features

- Live, paginated preview with zoom (Ctrl+= / Ctrl+- / Ctrl+0, or Ctrl+scroll over the preview)
- LaTeX maths via KaTeX: inline `$...$`, display `$$...$$`, `\begin{align}` and numbered equations, custom macros, and a live preview
- Citations from a BibTeX bibliography stored inside the document (APA, IEEE or Harvard), with an automatic reference list
- Cross-references to figures, tables, equations and sections, all numbered automatically
- Footnotes placed at the bottom of the page they belong to
- Title block, abstract, table of contents with page numbers, numbered sections
- Headers and footers with page numbers, title, author, date and current section
- Paragraphs, lists, tables and code continue across page breaks
- Export to PDF (Ctrl+E) with bookmarks, clickable links and title/author metadata, or standalone HTML (Ctrl+Shift+E), and print (Ctrl+P)
- Images, tables, charts, function plots, code blocks, callouts, columns and page breaks
- Paste or drag images straight into the editor
- Works fully offline: Latin Modern (Computer Modern) fonts are bundled
- Spell checking as you type, plus optional grammar checking through LanguageTool (Edit > Check Grammar)
- The preview follows your cursor, keeping what you are editing about a third of the way down
- Updates itself automatically from GitHub releases

Open **Help > Syntax Guide** for a live example of every feature, and **Help > Example Research Paper** for a complete paper.

## Syntax

| Element | Syntax |
|:--|:--|
| Headings | `# H1` ... `###### H6`, prefix `C` or `R` to align, `{#sec:id}` to label, `{-}` to skip numbering |
| Inline | `**bold**` `*italic*` `__underline__` `~~strike~~` `==highlight==` `` `code` `` `H~2~O` `x^2^` |
| Maths | `$x^2$`, `$$ ... $$ {#eq:name}`, `\begin{align} ... \end{align}` |
| Cross-reference | `@fig:name`, `@eq:name`, `\eqref{eq:name}`, `-@tbl:name` for the number only |
| Citation | `[@key]`, `[@a; @b, p. 4]`, `@key`, `\cite{key}` |
| Bibliography | `::: bibliography` with BibTeX inside, or `bibliography: refs.bib` |
| Footnote | `^[inline note]` or `[^name]` with `[^name]: text` |
| Paper parts | `\maketitle`, `::: abstract`, `\toc`, `\references` |
| Link | `[text](https://...)` |
| Image | `C![alt](path.png "Caption"){width=50% #fig:name}` |
| Table | GitHub-style pipe table, optional `: Caption {#tbl:name style=grid striped}` line below |
| Chart | `::: chart bar {#fig:name}` ... `:::` (`bar`, `line`, `area`, `pie`, `donut`) |
| Plot | `::: plot` with `f(x) = sin(x)` lines |
| Callout | `::: note`, `::: tip`, `::: warning`, `::: important` |
| Layout | `::: center`, `::: right`, `::: justify`, `::: columns` with `+++` |
| Page break | `\newpage` |

## Project layout

```
src/
    main/                Electron main process
        main.js          app and window setup
        menu.js          application menu
        document.js      open / save / unsaved-changes handling
        export.js        PDF, HTML and print
        ipc.js           clipboard, image and dialog handlers
        updater.js       automatic updates from GitHub releases
        proofing.js      spelling language, dictionary and grammar checks
        bridge.js        request/reply helper for talking to the renderer
    renderer/
        index.html
        styles/          fonts, app layout, page content, print rules
        js/
            app.js       renderer entry point
            editor/      Monaco loading, md2 language, completions, maths preview, proofing, commands
            parser/      frontmatter, blocks, inline, maths, BibTeX, citations, cross-references
            charts/      SVG charts, function plots, expression parser
            preview/     pagination, headers/footers, zoom, HTML export
            ui/          status bar
            util/        shared helpers
assets/                  app icons and the spelling dictionary
fonts/                   Latin Modern fonts (GUST Font License)
examples/
    syntax-guide.md2
    research-paper.md2
```

## Development

```
npm install
npm start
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
