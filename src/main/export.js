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

const { dialog } = require('electron');
const fs = require('fs');

const { requestFromRenderer } = require('./bridge');

const { PDFDocument } = require('pdf-lib');
const { openSources, mergePages } = require('./merge-pdf');

function applyMetadata(pdf, metadata) {
    if (metadata.title) pdf.setTitle(metadata.title, { showInWindowTitleBar: true });
    if (metadata.author) pdf.setAuthor(metadata.author);
    if (metadata.subject) pdf.setSubject(metadata.subject);
    if (metadata.keywords.length) pdf.setKeywords(metadata.keywords);
    pdf.setCreator('Markdown2');
    pdf.setProducer('Markdown2');
    pdf.setCreationDate(new Date());
    pdf.setModificationDate(new Date());
}

async function createPdf(win) {
    const metadata = await requestFromRenderer(win, 'export:get-metadata');
    const { pageCount, pages } = await requestFromRenderer(win, 'export:get-pdf-pages');
    const sources = await openSources(pages);
    const imageFiles = [...new Set(pages.map(page => page.file))].filter(file => !sources.has(file));

    let pdfData;
    await requestFromRenderer(win, 'export:prepare-pdf', imageFiles);
    try {
        pdfData = await win.webContents.printToPDF({
            printBackground: true,
            preferCSSPageSize: true,
            margins: { marginType: 'none' },
            generateTaggedPDF: true,
            generateDocumentOutline: true
        });
    } finally {
        await requestFromRenderer(win, 'export:finish-pdf');
    }

    const pdf = await PDFDocument.load(pdfData, { updateMetadata: false });
    await mergePages(pdf, pages, pageCount, sources);
    applyMetadata(pdf, metadata);
    return Buffer.from(await pdf.save());
}

async function exportPdf(win, documentManager) {
    const result = await dialog.showSaveDialog(win, {
        title: 'Export as PDF',
        defaultPath: documentManager.exportPath('pdf'),
        filters: [{ name: 'PDF Documents', extensions: ['pdf'] }]
    });

    if (result.canceled || !result.filePath) return;

    try {
        fs.writeFileSync(result.filePath, await createPdf(win));
    } catch (err) {
        dialog.showErrorBox('PDF Export Failed', err.message);
    }
}

async function exportHtml(win, documentManager) {
    const result = await dialog.showSaveDialog(win, {
        title: 'Export as HTML',
        defaultPath: documentManager.exportPath('html'),
        filters: [{ name: 'HTML Documents', extensions: ['html'] }]
    });

    if (result.canceled || !result.filePath) return;

    try {
        const html = await requestFromRenderer(win, 'export:get-html');
        fs.writeFileSync(result.filePath, html, 'utf-8');
    } catch (err) {
        dialog.showErrorBox('HTML Export Failed', err.message);
    }
}

async function printDocument(win) {
    await requestFromRenderer(win, 'export:prepare-print');
    win.webContents.print({ printBackground: true }, (success, reason) => {
        if (!success && reason !== 'cancelled' && reason !== 'Print job canceled') {
            dialog.showErrorBox('Print Failed', reason);
        }
    });
}

module.exports = { createPdf, exportPdf, exportHtml, printDocument };
