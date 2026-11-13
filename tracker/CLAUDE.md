# Work Tracker: codebase guide

Private, single-user web app (installable on iPhone) that tracks a manager's coaching plan:
daily/weekly/monthly checklist with counts the user confirms, tasks, direct-report 1:1s,
forwarded-email response tracking, event log, documentation summary, push reminders, and a
drag-and-drop email triage that maps admin work to the checklist.

Stack: Cloudflare Worker (API, cron, email intake) + D1 (SQLite) + static files in `public/`.
No build step, no framework, no runtime dependencies. Only dev dependency is `wrangler`.

## Rules that must not be broken

1. **Never upload or store email bodies.** `.eml` files are parsed in the browser by
   `public/triage.js`. Only reviewed fields (from, subject, date, message id, category, item, due)
   go to `/api/emails`. The server ignores body fields on purpose (`normalizeInbound`).
2. **No personal or HR data in the repo.** No names, PIP/coaching documents, real emails, or
   secrets. `.dev.vars`, `.wrangler`, `node_modules` are gitignored. Test fixtures are synthetic.
3. **Keep it dependency-free** in the browser and Worker. Do not add a framework or bundler.
4. Do not commit to any branch except the one you were given. No pull request unless asked.

## Commands (run from `tracker/`)

| Command | Purpose |
|---|---|
| `npm run check` | `node --check` on worker, app.js, sw.js. Run after every edit. |
| `npm test` | Unit tests for `triage.js` (`node --test`). Run after touching triage. |
| `npm run db:init:local` | Create the local D1 tables. Delete `.wrangler/` first if schema changed. |
| `npm run dev` | `wrangler dev --local`, default port 8787. Needs `.dev.vars` (copy `.dev.vars.example`). |
| `npm run deploy` | Deploy. Needs real `wrangler.toml` values and secrets, see README. |

Trigger the cron by hand while `dev` runs: `curl localhost:8787/cdn-cgi/handler/scheduled`.
Local smoke test: log in with curl (`POST /api/login`, keep the `tk` cookie), then hit the API.
Playwright and Chromium are preinstalled globally (`NODE_PATH=$(npm root -g) node script.cjs`).
There are no automated tests for `worker.js` or `app.js`; verify those with a smoke test.

## File map

```
tracker/
  wrangler.toml        Worker config. Placeholders: database_id, VAPID_PUBLIC, VAPID_SUBJECT, TIMEZONE
  schema.sql           D1 tables (state, subscriptions, sent, outbox, emails)
  src/worker.js        Whole backend (334 lines)
  public/
    index.html         Shell: login form, header, tab nav, #alerts, #view. Loads triage.js then app.js
    app.js             Whole client (595 lines), one IIFE
    triage.js          Email parser + classifier + deadline finder. Pure functions, unit tested
    sw.js              Service worker: offline shell cache + push handler
    styles.css         All styles, CSS variables, light/dark
    manifest.webmanifest, icon.svg, icon-*.png   PWA assets
  test/triage.test.mjs 12 unit tests with synthetic emails, incl. copied Outlook/Gmail formats
  scripts/gen-vapid.mjs  Generates the web-push key pair
  docs/gmail-forwarder.gs  Optional Apps Script that posts metadata to /api/inbound
```

## Backend (`src/worker.js`)

Entry points: `fetch` (routes `/api/*` to `handleApi`, everything else to `env.ASSETS`),
`scheduled` (cron every minute, runs `runSchedule`), `email` (Cloudflare Email Routing, headers only).

**Auth.** One shared password (`APP_PASSWORD` secret). `POST /api/login` sets cookie `tk` =
`<expiryMs>.<HMAC(SESSION_SECRET)>`, 30 days, HttpOnly. `validSession` checks it. All routes except
`/api/health`, `/api/login`, `/api/logout`, `/api/inbound` need it. `/api/inbound` uses the
`INBOUND_TOKEN` secret via `x-inbound-token` header or `?token=`. Comparisons use `safeEqual`.

**Routes**

| Route | Notes |
|---|---|
| `GET /api/state` | `{state, updatedAt}` (server clock) |
| `PUT /api/state` | body `{state, base}`. 409 with server copy if `base < server.updated_at`. Max ~900 KB |
| `POST /api/push/subscribe` / `unsubscribe` / `test`, `GET /api/push/key` | Web push registration |
| `GET /api/outbox/recent` | Newest notification from the last 3 min. The service worker calls it |
| `GET /api/emails` | Open first, then newest, limit 300 |
| `POST /api/emails` | Add one. Dedupes on `message_id`. Returns `{ok, stored}` |
| `POST /api/emails/:id/replied` and `/reopen` | Sets/clears `replied_at` |
| `PATCH /api/emails/:id` | Updates any of `note, category, item, due` that are present |
| `DELETE /api/emails/:id` | |
| `POST /api/inbound` | Webhook. `normalizeInbound` accepts Postmark-style fields and common variants |

**Push.** `vapidJwt` signs an ES256 JWT with WebCrypto. `pushOne` sends an **empty** push (no
payload encryption). `notify` writes a row to `outbox`, then pushes to every subscription. On push
the service worker fetches `/api/outbox/recent` and shows it. 404/410 from a push service deletes
the subscription.

**Scheduler (`runSchedule`).** Reads the state JSON, uses `state.settings.tz` (fallback `TIMEZONE`).
`localParts` gives local date, `HH:MM`, weekday. `once(key)` inserts into `sent` and returns whether
it was new, which prevents duplicates. Sends: the user's reminders at their exact minute; 15:30
unrecorded-daily nudge; 09:00 overdue tasks; 09:00 and 15:00 emails waiting over 2 business days
(`businessDaysSince`). `maintenance` prunes `sent`/`outbox` older than 14 days at 03:00.

**D1 tables.** `state` (single row id=1, whole JSON), `subscriptions`, `sent`, `outbox`, `emails`
(`message_id` unique; `category/item/due` are text slugs/ISO date, validated by `slug`/`isoDay`).
Schema changes in `schema.sql` only apply to fresh databases. For an existing deployed DB write an
`ALTER TABLE` and run it with `wrangler d1 execute tracker-db --remote --command ...`.

## Client (`public/app.js`)

Style: one IIFE, module-level `let` state, HTML built with template strings and `innerHTML`,
event delegation on `#view` and `#alerts`. No virtual DOM. `render()` rebuilds the whole active tab,
so inputs lose focus on re-render. Avoid calling `render()` from typing handlers.

**State `S`** (also the JSON stored on the server, version `v:2`; `norm()` fills defaults):
`settings{staff,start,end,tz}`, `counts{}`, `log[]`, `team[]`, `oneones{}`, `tasks[]`,
`reminders[]`, `fired{}`, `senderCats{}`, `custom[]`, `updatedAt`.
- `counts` keys: `d:YYYY-MM-DD`, `w:<Monday date>`, `m:YYYY-MM` → `{itemId: number}`.
  Missing = not recorded. This matters for "zero" items (see below).
- `oneones[<Monday>][personId]` = date string when a 1:1 was marked (truthy).
- Dates everywhere are local `YYYY-MM-DD` strings via `fmt`/`parse`. Never use `toISOString` for these.

**Checklist model: `ITEMS`** (top of file). Each: `id, per ('day'|'week'|'month'), area, src, label,
kind, target, hint`. `kind:'min'` means count must reach `target` (`'staff'` = team size).
`kind:'zero'` means the count must be 0 and must be explicitly confirmed (otherwise "Not recorded").
Daily items count weekdays only. Custom items from the Admin map are appended by `syncCustom()`
at the start of every `render()`, tagged `custom:true`. Do not cache references to `ITEMS` entries.
`status(it,n)` → `{k:'met'|'short'|'bad'|'none', t}`. `computeSummary` and `buildSummary` produce the
progress numbers; open (unfinished) periods are left out unless already met.

**Sync.** `save()` stamps `S.updatedAt`, writes localStorage, debounces `pushState()` (600 ms).
`serverAt` is the server's clock value from the last GET/PUT and is sent as `base`; it is a different
clock from `S.updatedAt` (client clock). On 409 the server copy replaces local state. Offline: retries
every 15 s. `initStore()` picks the newer of local and remote. `api()` shows the login screen on 401.

**Tabs** (`render()` maps `tab` to a renderer): `today renderToday`, `check renderCheck`, `tasks
renderTasks`, `mail renderMail`, `map renderMap`, `team renderTeam`, `rem renderRem`, `log renderLog`,
`sum renderSum`. Click handling is one big `onClick` switch on `data-act`; forms are handled in the
`submit` listener by form id; field changes in the `change` listener.

**Reminders in the page.** `activeAlerts()` computes banners (reminders due in the last 3 hours not
dismissed, a 15:30 unrecorded nudge, overdue tasks). `S.fired[date|id]` stores dismiss/snooze.
These banners duplicate what the server pushes; they are the fallback while the app is open.

**Email flow.** Paste is the main path: a `paste` listener on `document` (ignored inside other
fields) and the Email tab's box both call `readPasted`, which clears the box. `.eml` drop is secondary.
`handleFiles` / `readPasted` → `addPending` (calls `Triage.analyze`) → `PENDING[]` →
`renderPending` cards → `savePending`: POST `/emails` (metadata), optionally push a task into
`S.tasks` (only if the email was newly stored), remember `S.senderCats[addr]=category`.
`loadMail` caches `MAIL` for 20 s; rows without a stored category are classified by subject with
`Triage.classifyBasic` (not persisted). `renderMap` builds per-category counts, deadlines, and
`Triage.recurrence` patterns; `addcustom` adds a weekly/monthly custom checklist item.

**Gotchas**
- `const` arrow helpers (`uid`, `wkKey`, `CAT`, `mailCat`) are defined mid-file; function
  declarations hoist but these do not. Do not call them from code that runs before their line.
- `renderRow0` builds a row; `renderRow` wraps it to add `data-ds` so clicks on the Today tab act on
  today's date instead of the selected week day.
- `sel` is the selected day in the Checklist/Team tabs; `today` is fixed at load time.
- `KEYDATES` (30/60/90-day review dates) and `settings.start/end` are hard-coded for one plan period.

## Triage (`public/triage.js`)

Exposes `window.Triage` (and `globalThis.Triage` in tests): `CATS`, `parseEmail`, `classify`,
`classifyBasic`, `findDue`, `findAction`, `analyze`, `recurrence`, `parseAddr`, `decodeWords`.
- `parseEmail`: header unfolding, RFC 2047 encoded words, multipart recursion, base64/quoted-printable
  with charset, HTML-to-text fallback, quoted-reply and signature stripping, 4000-char cap.
  Only text with RFC 822 markers (Received, Message-ID, MIME-Version, Content-Type, ...) takes that path.
  Everything else goes to `parsePasted`, which reads copied header blocks from Outlook desktop
  (From/Sent/To/Subject), Outlook on the web (subject line, initials, `Name <addr>`, `Wed 11/11/2026 10:05 AM`)
  and Gmail (`9:41 AM (2 hours ago)`, `to me`). Dates go through `looseDate`, not `Date.parse`,
  because Safari rejects loose formats. Pasted emails get a stable `paste-<hash>` message id from
  sender + subject + minute, so pasting the same email twice is deduped by the server.
  If no header block is found, the first line is the subject.
- `classify`: per category regex hit counts, subject ×3, body ×1 (capped). Learned sender overrides.
  Confidence thresholds: ≥6 high, ≥3 medium, else low.
- `findDue`: only dates that follow a cue word ("by", "due", "no later than", ...) are accepted,
  within −3 to +180 days of the email's date. This avoids treating meeting times as deadlines.
- Each entry in `CATS` has `id, label, area, item, re`. `area` is an `AREAS` key in app.js and
  `item` is an `ITEMS` id, so changing either requires matching changes in app.js.
- `.msg` (Outlook binary) is not supported on purpose; the UI tells the user to save as `.eml`.

## Service worker (`public/sw.js`)

Network-first cache for same-origin GETs, never caches `/api/`. Bump `CACHE` when changing the shell
file list. `push` handler fetches `/api/outbox/recent` and always shows a notification (iOS requires
that). `notificationclick` focuses the app and navigates to `/#<tab>`.

## Known limits and ideas for next work

Verified locally: API, auth, state sync, scheduler dedupe, VAPID signature, `.eml` drop flow, Admin map,
no console errors. **Not verified:** real iOS push, real Cloudflare deploy, real Outlook drags, paste from real Outlook/Gmail
(formats were modeled by hand; tune `parsePasted` with real copies if the sender or date is missed).

Reasonable next tasks, smallest first:
1. Add an automated test for `worker.js` routes using `wrangler`'s `unstable_dev` or Miniflare.
2. Login rate limiting (currently a fixed 600 ms delay on failure).
3. Move `KEYDATES` and plan dates into `settings` and an editable UI.
4. Let the user edit category keywords in the UI (`CATS` is code today).
5. Split `app.js` into ES modules with a small `<script type="module">` setup (keep no bundler).
6. Add real DB migrations (`migrations/` + a `db:migrate` script).
7. Optional: server-side "mark replied" detection is not possible without bodies; keep it manual.

When changing code: make small targeted edits, run `npm run check` and `npm test`, and smoke test
anything that touches the API or rendering. Do not rewrite `app.js` wholesale.
