import test from 'node:test';
import assert from 'node:assert/strict';
await import('../public/triage.js');
const T = globalThis.Triage;
const NOW = new Date(2026, 10, 12); // Thu Nov 12 2026

const plain = `From: "Finance Team" <finance@org.example>
To: you@org.example
Subject: Reminder: Concur expense reports
Date: Mon, 9 Nov 2026 09:15:00 -0800
Message-ID: <abc123@org.example>

Hi all,

Please submit your Concur expense reports by Friday so payroll can close.
Thanks,
Finance
`;

test('plain email: category, deadline, action, id', () => {
  const r = T.analyze(plain, { now: NOW });
  assert.equal(r.cat, 'timesheet');
  assert.equal(r.due, '2026-11-13');
  assert.match(r.action, /submit your Concur expense reports/);
  assert.equal(r.isRequest, true);
  assert.equal(r.addr, 'finance@org.example');
  assert.equal(r.messageId, 'abc123@org.example');
  assert.equal(r.subject, 'Reminder: Concur expense reports');
});

const multi = `From: =?UTF-8?B?Sm9zw6kgUGFydG5lcg==?= <jose@funder.example>
Subject: =?UTF-8?B?TW9udGhseSBzdGF0cyByZXBvcnQg4oCTIE9jdG9iZXI=?=
Date: Tue, 10 Nov 2026 14:00:00 +0000
Content-Type: multipart/alternative; boundary="BOUND"

--BOUND
Content-Type: text/html; charset=utf-8
Content-Transfer-Encoding: quoted-printable

<p>Hello,</p><p>The funder report is due on 11/20.=20Please send the outreach numbers.</p>
--BOUND
Content-Type: text/plain; charset=utf-8
Content-Transfer-Encoding: quoted-printable

Hello,

The funder report is due on 11/20. Please send the outreach numbers.
--BOUND--
`;

test('multipart, encoded words, QP body', () => {
  const r = T.analyze(multi, { now: NOW });
  assert.equal(r.name, 'José Partner');
  assert.equal(r.subject, 'Monthly stats report – October');
  assert.equal(r.cat, 'report');
  assert.equal(r.due, '2026-11-20');
});

test('no deadline cue means no due date', () => {
  const r = T.analyze(`Subject: Lunch\n\nLet us meet at 12/15 for lunch and talk about the van.`, { now: NOW });
  assert.equal(r.due, '');
});

test('pasted text without headers uses first line as subject', () => {
  const r = T.analyze(`Budget approval needed\nPlease approve the invoice by Nov 18.`, { now: NOW });
  assert.equal(r.subject, 'Budget approval needed');
  assert.equal(r.cat, 'budget');
  assert.equal(r.due, '2026-11-18');
});

test('quoted reply history is ignored for classification', () => {
  const raw = `From: a@x.example\nSubject: Quick note\nDate: Wed, 11 Nov 2026 10:00:00 -0800\n\nSounds good, thanks.\n\nOn Tue, Nov 10, 2026 at 9:00 AM Finance <f@x.example> wrote:\n> Please submit your timesheet and Concur reports by Friday.\n`;
  const r = T.analyze(raw, { now: NOW });
  assert.notEqual(r.cat, 'timesheet');
  assert.equal(r.due, '');
});

test('learned sender category overrides keywords', () => {
  const r = T.analyze(plain, { now: NOW, senderCats: { 'finance@org.example': 'budget' } });
  assert.equal(r.cat, 'budget');
  assert.equal(r.confidence, 'learned');
});

test('relative dates', () => {
  const base = new Date(2026, 10, 12);
  assert.equal(T.findDue('Please reply by tomorrow', base).date, '2026-11-13');
  assert.equal(T.findDue('due next Monday', base).date, '2026-11-23');
  assert.equal(T.findDue('submit by end of month', base).date, '2026-11-30');
  assert.equal(T.findDue('deadline: Dec 5', base).date, '2026-12-05');
});

test('recurring subjects detected', () => {
  const day = 864e5, t0 = Date.UTC(2026, 5, 3);
  const mails = [0, 1, 2, 3, 4].map((i) => ({ subject: `Monthly stats report ${i}`, received_at: t0 + i * 30 * day }));
  const r = T.recurrence(mails);
  assert.equal(r.per, 'month');
  assert.equal(r.n, 5);
});

// ---------- copied email text ----------
test('Outlook desktop copy: From/Sent/To/Subject block', () => {
  const raw = `From: Pat Example <pat@agency.example>
Sent: Wednesday, November 11, 2026 3:12 PM
To: Manager <me@org.example>
Cc: Team <team@org.example>
Subject: RE: Timesheet approvals

Please approve all timesheets by Friday so payroll can run.

From: Someone Else <else@org.example>
Sent: Tuesday, November 10, 2026 9:00 AM
Subject: Timesheet approvals

Old thread text about the van budget invoice contract.
`;
  const r = T.analyze(raw, { now: NOW });
  assert.equal(r.addr, 'pat@agency.example');
  assert.equal(r.subject, 'Timesheet approvals');
  assert.equal(new Date(r.date).getDate(), 11);
  assert.equal(new Date(r.date).getHours(), 15);
  assert.equal(r.cat, 'timesheet');
  assert.equal(r.due, '2026-11-13');
  assert.match(r.messageId, /^paste-/);
});

test('Outlook on the web copy: subject line, avatar, sender, date', () => {
  const raw = `Monthly outcomes report

PE
Pat Example <pat@funder.example>
​
To: Manager
Wed 11/11/2026 10:05 AM
Hi, the quarterly outcomes report is due 11/20. Can you send the numbers?`;
  const r = T.analyze(raw, { now: NOW });
  assert.equal(r.subject, 'Monthly outcomes report');
  assert.equal(r.addr, 'pat@funder.example');
  assert.equal(r.name, 'Pat Example');
  assert.equal(new Date(r.date).getHours(), 10);
  assert.equal(r.cat, 'report');
  assert.equal(r.due, '2026-11-20');
});

test('Gmail copy: label noise, relative time, "to me"', () => {
  const raw = `Van maintenance this week
Inbox

Fleet Desk <fleet@org.example>
9:41 AM (2 hours ago)
to me

The van is due for repair. Please book it by Monday.`;
  const r = T.analyze(raw, { now: NOW });
  assert.equal(r.subject, 'Van maintenance this week');
  assert.equal(r.addr, 'fleet@org.example');
  assert.equal(new Date(r.date).getDate(), 12);
  assert.equal(r.cat, 'facility');
  assert.equal(r.due, '2026-11-16');
});

test('same paste twice gives the same id; plain prose is not mistaken for headers', () => {
  const raw = `From: a@x.example\nSent: 11/11/2026 8:00 AM\nSubject: Hi\n\nBody`;
  assert.equal(T.analyze(raw, { now: NOW }).messageId, T.analyze(raw, { now: NOW }).messageId);
  const prose = T.analyze(`Can you cover the shift on Friday?\nWe are short staffed and need coverage by Thursday.`, { now: NOW });
  assert.equal(prose.subject, 'Can you cover the shift on Friday?');
  assert.equal(prose.addr, '');
  assert.equal(prose.cat, 'schedule');
});
