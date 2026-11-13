# Work Tracker

A private, single-user web app for tracking a coaching plan: daily and weekly checklist with
counts you confirm, tasks, direct-report 1:1s, forwarded-email response tracking, an event log,
and a documentation summary. It installs on an iPhone Home Screen and sends **push reminders
from the server**, so they arrive when the app is closed.

Runs on the Cloudflare free tier: one Worker (API, scheduler, email intake), a D1 database,
and static files. No server to keep alive.

## What is stored

- Your checklist counts, tasks, team names, log entries and reminders, as one JSON document.
- Email **metadata and labels only**: sender, subject, received time, replied time, the category
  you confirmed, and a due date. Message bodies are never uploaded or stored. When you drop a
  `.eml` file, it is read and analyzed in your browser, and only the fields you review and save
  are sent to the server. The server-side intake code ignores body fields on purpose.
- Tasks you create from an email contain the sentence you chose to keep, which you can edit
  before saving. Check that it does not include youth names or case details.
- Push subscriptions (one per device).

## Setup (about 15 minutes)

You need a free Cloudflare account and Node 20 or later.

1. **Install and sign in**
   ```
   cd tracker
   npm install
   npx wrangler login
   ```
2. **Create the database.** Copy the printed `database_id` into `wrangler.toml`.
   ```
   npx wrangler d1 create tracker-db
   npm run db:init
   ```
3. **Make the push keys**
   ```
   npm run vapid
   ```
   Put the `VAPID_PUBLIC` value into `wrangler.toml`, and set `VAPID_SUBJECT` to
   `mailto:` plus your own email. Then save the private key:
   ```
   npx wrangler secret put VAPID_PRIVATE_JWK     # paste the JSON line
   ```
4. **Set the secrets**
   ```
   npx wrangler secret put APP_PASSWORD          # the password you will sign in with
   npx wrangler secret put SESSION_SECRET        # any long random string
   npx wrangler secret put INBOUND_TOKEN         # any long random string, used for email intake
   ```
   Set `TIMEZONE` in `wrangler.toml` if you are not on Pacific time.
5. **Deploy**
   ```
   npm run deploy
   ```
   Wrangler prints your `https://work-tracker.<you>.workers.dev` address.

## Put it on your iPhone (iOS 16.4 or later)

1. Open the address in **Safari** and sign in.
2. Share button, **Add to Home Screen**.
3. Open the app **from the Home Screen icon**. Push only works from there.
4. Reminders tab, **Turn on push**, allow notifications, then **Send a test**.

If the test does not arrive: check Settings > Notifications > Tracker, and confirm the
Worker's cron trigger is listed under the Worker's Settings in the Cloudflare dashboard.

## Getting emails in

**Paste (recommended).** Open the email, select all, copy, and paste it anywhere in the app or
into the box on the Email tab. Copy the header lines (From, Sent, Subject) too so the sender and time
are kept. On iPhone, use **Paste from clipboard**. Pasting the same email twice does not track it twice.

**Drag and drop.** On the Email tab, or anywhere in the app on a computer, drop
`.eml` files. In Outlook on the web or the new Outlook, drag a message to the desktop to get an
`.eml`. For classic Outlook `.msg` files, use Save As > `.eml` or paste the text. The app then:

1. guesses a category (timesheets, reports, budget, scheduling, staff, training, facility, events,
   schools, partner coordination, general admin) from the subject and message,
2. finds a deadline, but only when a date follows a cue such as "by", "due" or "no later than",
3. pulls out the sentence that asks you to do something, as a suggested task,
4. maps the category to the matching checklist item and shows it all for you to correct.

Saving remembers each sender's category, so repeat senders sort themselves. The **Admin map**
tab then shows volume by category, upcoming deadlines, which checklist item each kind of work
lands on, and repeating patterns (for example a monthly report email), with a button to add a
repeating item to your checklist.

The classifier is keyword-based, so expect to correct some guesses. Tests are in
`test/triage.test.mjs` (`npm test`).

**Automatic options.** These store metadata only and cannot find deadlines, because they never see
the message text.

- **Gmail script, no domain needed.** Forward or filter the emails you want counted into a
  Gmail account, label them `to-track`, and run `docs/gmail-forwarder.gs` as a time-driven
  Apps Script. Check your employer's rules on forwarding work email before doing this.
- **Cloudflare Email Routing.** If you have a domain on Cloudflare, route an address to this
  Worker. The Worker's `email()` handler reads headers only. Set `ALLOWED_FORWARDERS` to a
  comma-separated list of senders you accept.
- **Inbound webhook.** `POST /api/inbound` with header `x-inbound-token` and JSON using
  Postmark-style fields (`From`, `FromName`, `Subject`, `Date`, `MessageID`). Mailgun- and
  SendGrid-style names are also accepted.
- **By hand.** The Email tab has an "Add one by hand" form.

Emails that arrive automatically are sorted by subject and sender only.

Marking an email replied is manual. Reply time is measured from the received time to the
moment you press **Mark replied**.

## What the scheduler sends

Every minute the Worker checks your reminders (time, days of week, local time zone) and sends a
push when one is due. It also sends:

- 3:30 pm weekdays: daily checklist items still not recorded
- 9:00 am weekdays: overdue tasks
- 9:00 am and 3:00 pm weekdays: forwarded emails waiting more than 2 business days

## Local development

```
cp .dev.vars.example .dev.vars        # then edit the values
npm run db:init:local
npm run dev                           # http://localhost:8787
```
Trigger the scheduler by hand: `curl http://localhost:8787/cdn-cgi/handler/scheduled`.

## Limits worth knowing

- One user, one shared password. There is no password reset. Change it with
  `wrangler secret put APP_PASSWORD`, which also keeps existing sessions until they expire (30 days);
  change `SESSION_SECRET` too to sign everyone out.
- Push is sent without a message body and the app fetches the text after the push arrives.
  This keeps the implementation small, and requires the device to have a connection.
- Sync is last-write-wins per document. Editing on two devices at once keeps the newer save.
- Back up from the Summary tab (Save backup file) now and then.
