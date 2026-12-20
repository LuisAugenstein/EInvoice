# EInvoice

Desktop application to create ZUGFeRD invoices and send them by email.

The actual ZUGFeRD generation is delegated to a locally installed
[PDF24](https://www.pdf24.org/de/) installation (`pdf24-Toolbox.exe`); this application
provides a simpler-to-use frontend for preparing the invoice and support for directly sending it via mail.

## Project structure

```text
src/
  main/        Electron main process (Node.js)
  preload/     Preload bridge exposing functions that require Node.js access to the Angular app via window.einvoice
  renderer/    Angular application
  shared/      Types shared between main/preload or renderer
build/         electron-builder packaging assets
dist/          Generated build output
  electron/    Electron main and preload JS
  renderer/    Angular browser build
release/       Generated packaged executables
```

## Development

Requires Node.js (tested with Node 24) and npm.

```bash
npm install
npm run dev
```

`npm run dev` starts the Angular dev server and launches Electron against it.

Other useful commands:

```bash
npm test              # Angular unit tests (Vitest)
npm run build         # Build renderer + Electron main/preload
npm start             # Build everything and launch Electron
```

## Packaging

```bash
npm run package:linux   # AppImage
npm run package:win     # Portable .exe
npm run package:mac     # DMG
npm run package         # Current platform
```
