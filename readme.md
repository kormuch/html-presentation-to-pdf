# HTML Presentation to PDF

Converts any HTML slide presentation (slide deck or single page) to vector PDF with selectable text. Renders each slide in a headless browser via Playwright, then stitches the pages into a single PDF using pdf-lib.

## Requirements

- Node.js
- Dependencies: `npm install` (installs playwright and pdf-lib)
- Chromium (one-time): `npx playwright install chromium`

## Usage

```bash
# Single file
build_pdf.bat presentation.html
node build_pdf.mjs presentation.html
node build_pdf.mjs presentation.html custom_output.pdf

# Batch mode: convert all HTMLs in input/ to PDFs in output/
build_all.bat
```

Output defaults to `<input_name>.pdf` in the same directory (single file mode) or `output/` (batch mode).

## Batch Mode

1. Drop HTML files into the `input/` folder
2. Run `build_all.bat`
3. PDFs appear in `output/`

## Supported Presentation Formats

The tool auto-detects how slides are structured:

| Strategy | Detection | Navigation |
|---|---|---|
| `slide-class-goTo` | `.slide` elements + `goTo()` function | `goTo(index)` |
| `slide-class-show` | `.slide` elements + `show()` function | `show(index)` |
| `revealjs` | `Reveal` object present | `Reveal.slide(index)` |
| `impressjs` | `.step` elements + `impress()` | `impress().goto(step)` |
| `slide-class-manual` | `.slide` elements without nav function | Manual `.active` toggling |
| `section-elements` | `<section>` elements (>2) | Manual display toggling |
| `data-slide-attr` | `[data-slide]` attributes | Manual display toggling |
| `single-page` | Nothing detected | Full page as PDF |

## Logging

- **Console**: live progress
- **`build_pdf.log`** / **`build_all.log`**: bat-level log (pre-flight checks)
- **`<name>.build.log`**: script-level log (slide detection, rendering details, errors)

## Error Handling

The .bat checks before starting:
- Input file exists?
- Node.js installed?
- npm dependencies installed?
- On failure: specific fix suggestions in log

The script additionally checks:
- Playwright Chromium launchable? (most common error: forgot `npx playwright install chromium`)
- Page loaded?
- Slides detected?
- Each slide visible after navigation?

## Viewport / PDF Size

Default: 1440x810px (16:9). Adjustable via `WIDTH` and `HEIGHT` constants in `build_pdf.mjs`.

## Tech Stack

- **Node.js** -- runtime
- **Playwright** -- headless Chromium rendering
- **pdf-lib** -- PDF stitching

## Examples

- `example_churn_netflix.html` -- Customer Churn Prediction (20 slides)
- `FL Security Concepts -- Intern Explainer.htm` -- Federated Learning Security (34 slides)
