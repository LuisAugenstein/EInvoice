# EInvoice

Desktop application to create ZUGFeRD invoices and send them by email.

The actual ZUGFeRD generation is delegated to a locally installed
[PDF24](https://www.pdf24.org/de/) installation (`pdf24-Toolbox.exe`); this application
provides a simpler-to-use Windows desktop frontend for preparing the invoice and sending it by mail.

PDF24 Toolbox is Windows-only, so this application also only targets Windows.

## Project structure

```text
build/         electron-builder packaging assets (app icon)
config/        PDF24 invoice template and user configuration template
e2e/           Playwright end-to-end test with mock SMTP server
dist/          Generated build output
  electron/    Electron main and preload JS
  renderer/    Angular browser build
src/
  main/        Electron main process (Node.js)
  preload/     Preload bridge exposing functions that require Node.js access to the Angular app via window.einvoice
  renderer/    Angular application
  shared/      Types shared between main/preload or renderer
release/       Generated packaged executables
```

## Development

Requires Node.js (tested with Node 24) and npm.

```bash
npm install
npm run dev
```

`npm run dev` starts the Angular dev server and launches Electron against it.

For UI development without PDF24 (e.g. on Linux), enable debug mode:

```bash
EINVOICE_DEBUG_PDF24=1 npm run dev
```

In debug mode PDF24 is not required: invoice generation waits 2 seconds to simulate processing and
copies `debug/example-invoice.pdf` to the archive path instead.

## End-to-end test

```bash
npm test
```

starts the e2e test expecting PDF24 Creator to be installed.

1. Starts a local mock SMTP server
2. Builds a test configuration from `config/einvoice.config.template.jsonc` (in a temporary directory)
3. Launches Electron, fills the invoice form, generates the ZUGFeRD PDF with the installed PDF24 Toolbox
4. Checks the generated PDF (header, file name, extracted text and totals) and attaches it to the mail
5. Verifies the email recipient, subject, body and PDF attachment received by the mock SMTP server

## Packaging

Build the portable Windows executable on Windows:

```bash
npm run package:win
```

The portable `.exe` is written to `release/`.

When you start the packaged `.exe` for the first time, it copies the template config files
(`einvoice.config.template.jsonc` and `invoice-template.jsonc`) to the Windows AppData folder
(`%APPDATA%\EInvoice\`) and asks you to fill in `einvoice.config.jsonc` there. Fill in your data,
then restart the app to use it.

