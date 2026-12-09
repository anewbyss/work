# SparkInk

Two browser apps that work on their own, with no Claude account:

- **SparkInk Notes**: handwriting notebooks. Write with a finger or pencil, import photos or PDFs, and type pages up. Drawn tables, diagrams, charts and checkboxes come through as tables, lists and figure notes.
- **SparkInk Agenda**: meeting agendas, with SparkInk Notes built in as a tab, so handwritten notes go straight into an agenda. The Tracker keeps action items from every meeting, flags overdue ones and carries open ones into the next agenda.

Everything is saved in the browser on the device (IndexedDB) and works offline. Typing up handwriting is chosen in **Reader settings**:

- **On this device, the default**: free, no key, nothing leaves the device, works offline after a one-time download of about 95 MB (served from `reader/` on this site). It finds each line of writing on the page (`web/hwr-layout.js`) and reads it with TrOCR, a neural network trained on handwriting (Microsoft, MIT licence), through Transformers.js in a worker (`web/hwr-worker.js`). Reads joined-up writing far better than the old Tesseract reader; check names and crowded parts. It cannot tidy text, so Refine is hidden. The model is pinned and checked by `scripts/fetch-model.mjs`, which `npm run build` runs first (into `vendor/`, not committed).
- **Your own API key**: Anthropic (Claude), OpenCode Zen, or Hermes from Nous Research (text only: it can tidy typed notes but cannot read handwriting).

**Pens and tablets.** Drawing uses Pointer Events, so any active pen works the same way: Apple Pencil on iPad, S Pen and other styluses on Android, Wacom, Surface and other Windows Ink pens, and drawing tablets on Mac and PC. Pressure is used where the pen reports it. The eraser end (Wacom, Surface) or side button (S Pen) erases. Apple Pencil double-tap and squeeze are only given to native apps, not web pages, so SparkInk has stand-ins: a round button at the page corner in Notes and an Eraser button on the Agenda pad swap pen and eraser with one tap, X does the same on a keyboard, and holding Space erases in Notes. Once a pen has been used, a resting hand never draws; fingers scroll and zoom instead. Passive rubber-tip styluses look like a finger to the browser: tick "Fingers write" in Notes to use one.

## Layout

| Path | What it is |
|---|---|
| `src/ink-to-text.html`, `src/agenda-desk.html` | The apps. Same source as the Claude artifacts. |
| `web/` | Start page, `standalone.js` (storage, downloads and the reader without Claude), service worker, licence check and its settings |
| `scripts/build.mjs` | Builds `dist/`: the site you host |
| `scripts/check.mjs` | Release checks (see below) |
| `scripts/licence.mjs` | Makes signing keys and issues licence keys |
| `tests/unit`, `tests/e2e` | Node unit tests; Playwright tests in Chrome, Safari (Mac and iPad) and Firefox |
| `docs/RELEASING.md` | How to release, and the checklist for starting to sell |

## Commands

```sh
npm ci
npx playwright install chromium webkit   # once
npm run build      # makes dist/
npm run serve      # http://localhost:4173
npm test           # build, checks, unit and browser tests
```

`E2E_PROJECTS=chromium npm run test:e2e` runs the browser tests in Chrome only.

## Release checks

`npm run check` fails the build when:

- a script will not parse as ES2020, or uses something older Safari lacks (regex lookbehind, `.at()`, `findLast`, `structuredClone`, `Object.hasOwn`, `toSorted`)
- a page loads anything from a host not on the allowed list
- a page is missing its language, title or viewport, or is over the size budget
- a secret is found: an API key, a private key, or any file under `keys/`
- licensing is switched on without a public key and an https store link

GitHub Actions runs all of this, plus the browser tests and accessibility scans, on every pull request (`.github/workflows/ci.yml`).

## Updating from the Claude artifacts

The artifacts are the design source. After changing one, copy its HTML over `src/ink-to-text.html` or `src/agenda-desk.html`, then run `npm test`. The build adds the standalone parts; don't add them to `src/`.

## Hosting

`dist/` is a plain static site, published to GitHub Pages by `.github/workflows/pages.yml` each time the Checks workflow passes on `main` (Pages must be on, with **Source: GitHub Actions**, in the repository's Settings → Pages). Any other static host works too: each tagged release attaches a zip of `dist/` to upload anywhere.

## Licensing

A licence check is built in and **switched off** (`web/licence-config.js`). See `docs/RELEASING.md` before switching it on.
