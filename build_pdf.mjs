// Usage: node build_pdf.mjs <input.html> [output.pdf]
// Converts any HTML slide presentation to a multi-page vector PDF.
// Supports: custom .slide+goTo(), reveal.js, impress.js, generic section/article,
//           or falls back to full-page PDF for non-slide HTML.
// Requires: playwright, pdf-lib

import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import path from 'path';
import fs from 'fs';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const WIDTH = 1440;
const HEIGHT = 810;
const SLIDE_WAIT_MS = 500;

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------
let logLines = [];

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  logLines.push(line);
}

function writeLog(logPath) {
  fs.writeFileSync(logPath, logLines.join('\n') + '\n', 'utf8');
}

// ---------------------------------------------------------------------------
// Slide detection strategies (run inside the browser via page.evaluate)
// ---------------------------------------------------------------------------

// Returns { strategy, count, navigate } or null
// navigate is a string: either a function name to call, or "manual:<selector>"
const DETECT_SLIDES_FN = function () {
  // Strategy 1: .slide elements + goTo() function (custom decks like the thesis explainer)
  const slides = document.querySelectorAll('.slide');
  if (slides.length > 1 && typeof window.goTo === 'function') {
    return { strategy: 'slide-class-goTo', count: slides.length, navigate: 'goTo' };
  }

  // Strategy 2: .slide elements + show() function
  if (slides.length > 1 && typeof window.show === 'function') {
    return { strategy: 'slide-class-show', count: slides.length, navigate: 'show' };
  }

  // Strategy 3: reveal.js
  if (typeof window.Reveal !== 'undefined' && typeof Reveal.getTotalSlides === 'function') {
    return { strategy: 'revealjs', count: Reveal.getTotalSlides(), navigate: 'revealjs' };
  }

  // Strategy 4: impress.js
  const impressSteps = document.querySelectorAll('.step');
  if (impressSteps.length > 1 && typeof window.impress === 'function') {
    return { strategy: 'impressjs', count: impressSteps.length, navigate: 'impressjs' };
  }

  // Strategy 5: .slide elements without navigation function -- we toggle .active manually
  if (slides.length > 1) {
    return { strategy: 'slide-class-manual', count: slides.length, navigate: 'manual:.slide' };
  }

  // Strategy 6: <section> elements (common in many frameworks)
  const sections = document.querySelectorAll('section');
  if (sections.length > 2) {
    return { strategy: 'section-elements', count: sections.length, navigate: 'manual:section' };
  }

  // Strategy 7: [data-slide] elements
  const dataSlides = document.querySelectorAll('[data-slide]');
  if (dataSlides.length > 1) {
    return { strategy: 'data-slide-attr', count: dataSlides.length, navigate: 'manual:[data-slide]' };
  }

  // No slides detected -- single-page fallback
  return { strategy: 'single-page', count: 1, navigate: 'none' };
};

// ---------------------------------------------------------------------------
// Navigation function (runs inside the browser)
// ---------------------------------------------------------------------------
// arg is { index, navMethod } -- Playwright evaluate only accepts 1 argument
const NAVIGATE_FN = function (arg) {
  const { index, navMethod } = arg;
  if (navMethod === 'goTo') {
    window.goTo(index);
  } else if (navMethod === 'show') {
    window.show(index);
  } else if (navMethod === 'revealjs') {
    Reveal.slide(index);
  } else if (navMethod === 'impressjs') {
    const steps = document.querySelectorAll('.step');
    if (steps[index]) impress().goto(steps[index]);
  } else if (navMethod.startsWith('manual:')) {
    const sel = navMethod.replace('manual:', '');
    const elements = document.querySelectorAll(sel);
    elements.forEach((el, i) => {
      if (i === index) {
        el.style.display = '';
        el.classList.add('active');
      } else {
        el.style.display = 'none';
        el.classList.remove('active');
      }
    });
  }
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const inputArg = process.argv[2];
  if (!inputArg) {
    console.error('Usage: node build_pdf.mjs <input.html> [output.pdf]');
    process.exit(1);
  }

  const inputPath = path.resolve(inputArg);
  const outputPath = process.argv[3]
    ? path.resolve(process.argv[3])
    : inputPath.replace(/\.html?$/i, '.pdf');
  const logPath = outputPath.replace(/\.pdf$/i, '.build.log');

  log('=== html-presentation-to-pdf ===');
  log(`Input:    ${inputPath}`);
  log(`Output:   ${outputPath}`);
  log(`Log:      ${logPath}`);
  log(`Viewport: ${WIDTH}x${HEIGHT}`);

  // Check input exists
  if (!fs.existsSync(inputPath)) {
    log(`[FEHLER] Input-Datei nicht gefunden: ${inputPath}`);
    writeLog(logPath);
    process.exit(1);
  }
  log(`[OK] Input-Datei existiert (${(fs.statSync(inputPath).size / 1024).toFixed(0)} KB)`);

  // Launch browser
  let browser;
  try {
    log('[...] Playwright Chromium starten...');
    browser = await chromium.launch();
    log('[OK] Browser gestartet');
  } catch (err) {
    log(`[FEHLER] Playwright Chromium konnte nicht gestartet werden.`);
    log(`         Fehlermeldung: ${err.message}`);
    if (err.message.includes('Executable doesn\'t exist') || err.message.includes('browserType.launch')) {
      log('');
      log('  => Playwright-Browser sind nicht installiert.');
      log('  => Loesung: Im Projektordner ausfuehren:');
      log('     npx playwright install chromium');
      log('');
    }
    writeLog(logPath);
    process.exit(1);
  }

  let page;
  try {
    page = await browser.newPage();
    await page.setViewportSize({ width: WIDTH, height: HEIGHT });

    // Navigate to file
    const fileUrl = 'file:///' + inputPath.replace(/\\/g, '/');
    log(`[...] Seite laden: ${fileUrl}`);
    await page.goto(fileUrl, { waitUntil: 'networkidle', timeout: 30000 });
    log('[OK] Seite geladen');

    // Wait for any animations/fonts
    await page.waitForTimeout(1000);

    // Remove @media print and @page CSS rules
    const removedRules = await page.evaluate(() => {
      let count = 0;
      for (const sheet of document.styleSheets) {
        try {
          const rules = sheet.cssRules;
          for (let i = rules.length - 1; i >= 0; i--) {
            const r = rules[i];
            if (r.type === CSSRule.MEDIA_RULE && r.conditionText === 'print') {
              sheet.deleteRule(i); count++;
            } else if (r.cssText && r.cssText.startsWith('@page')) {
              sheet.deleteRule(i); count++;
            }
          }
        } catch (e) { /* cross-origin stylesheet, skip */ }
      }
      return count;
    });
    if (removedRules > 0) log(`[OK] ${removedRules} @media print / @page Regeln entfernt`);

    // Hide nav bars, footers, controls that shouldn't be in PDF
    await page.evaluate(() => {
      const navSelectors = ['.slide-nav', '.reveal .controls', '.impress-toolbar'];
      navSelectors.forEach(sel => {
        document.querySelectorAll(sel).forEach(el => { el.style.display = 'none'; });
      });
    });

    // Detect slides
    log('[...] Slides erkennen...');
    const detection = await page.evaluate(DETECT_SLIDES_FN);
    log(`[OK] Strategie: "${detection.strategy}" -- ${detection.count} Slide(s) erkannt`);
    log(`     Navigation: ${detection.navigate}`);

    // Build PDF
    const pdf = await PDFDocument.create();

    if (detection.count === 1 && detection.navigate === 'none') {
      // Single-page fallback: render entire page as PDF
      log('[...] Einzelseite rendern (kein Slide-Deck erkannt)...');
      const pdfBytes = await page.pdf({
        width: `${WIDTH}px`,
        printBackground: true,
      });
      const srcDoc = await PDFDocument.load(pdfBytes);
      const pageIndices = srcDoc.getPageIndices();
      const copiedPages = await pdf.copyPages(srcDoc, pageIndices);
      copiedPages.forEach(p => pdf.addPage(p));
      log(`[OK] ${pageIndices.length} Seite(n) gerendert`);

    } else {
      // Multi-slide rendering
      for (let i = 0; i < detection.count; i++) {
        const navMethod = detection.navigate;

        await page.evaluate(NAVIGATE_FN, { index: i, navMethod });
        await page.waitForTimeout(SLIDE_WAIT_MS);

        // Verify that something is visible
        const isVisible = await page.evaluate(() => {
          const active = document.querySelector('.slide.active, .step.active, section:not([style*="display: none"])');
          return active !== null;
        });

        const pdfBytes = await page.pdf({
          width: `${WIDTH}px`,
          height: `${HEIGHT}px`,
          printBackground: true,
        });

        const srcDoc = await PDFDocument.load(pdfBytes);
        const [copiedPage] = await pdf.copyPages(srcDoc, [0]);
        pdf.addPage(copiedPage);

        const status = isVisible ? 'OK' : 'WARNUNG: kein sichtbares Element';
        if ((i + 1) % 5 === 0 || i === 0 || i === detection.count - 1) {
          log(`  Slide ${i + 1} / ${detection.count} [${status}]`);
        }
      }
      log(`[OK] Alle ${detection.count} Slides gerendert`);
    }

    // Save
    const pdfData = await pdf.save();
    fs.writeFileSync(outputPath, pdfData);
    const sizeMB = (pdfData.length / (1024 * 1024)).toFixed(1);
    log(`[OK] PDF geschrieben: ${outputPath} (${sizeMB} MB, ${pdf.getPageCount()} Seiten)`);

  } catch (err) {
    log(`[FEHLER] ${err.message}`);
    log(`         Stack: ${err.stack}`);
    writeLog(logPath);
    await browser.close();
    process.exit(1);
  }

  await browser.close();
  log('[OK] Browser geschlossen');
  log('=== Fertig ===');
  writeLog(logPath);
}

main();
