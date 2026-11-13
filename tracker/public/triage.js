// Email triage: parses a dropped .eml file (or pasted text), guesses a category, finds a deadline
// and a requested action. Runs in the browser only. The message text is never uploaded or stored.
(function (root) {
  'use strict';

  // area keys match AREAS in app.js; item keys match checklist item ids
  const CATS = [
    { id: 'timesheet', label: 'Timesheets and Concur', area: 'admin', item: 'timesheet',
      re: /timesheet|time sheet|time card|payroll|concur|expense report|reimburs|per diem|mileage/g },
    { id: 'report', label: 'Reports, data and funders', area: 'jd', item: 'report',
      re: /report|statistic|\bstats\b|outcomes|funder|data entry|\btier\b|hmis|dashboard|quarterly|metrics|deliverable|survey results|numbers/g },
    { id: 'budget', label: 'Budget, invoices and contracts', area: 'jd', item: 'budget',
      re: /budget|invoice|contract|purchase order|\bpo\b|spending|fiscal|billing|grant|p-?card|credit card|expenditure/g },
    { id: 'schedule', label: 'Scheduling and coverage', area: 'jd', item: '',
      re: /schedule|shift|coverage|on[- ]call|staffing|time off|\bpto\b|vacation|swap|roster|call-?out/g },
    { id: 'staff', label: 'Staff performance and HR', area: 'staff', item: 'concern',
      re: /performance|disciplin|write[- ]?up|corrective|\bhr\b|human resources|coaching|evaluation|probation|attendance|complaint|grievance|\bpip\b|one-on-one|supervision/g },
    { id: 'training', label: 'Training and certifications', area: 'jd', item: '',
      re: /training|\bcpr\b|narcan|food handler|certif|orientation|absorb|course|webinar|workshop/g },
    { id: 'facility', label: 'Facility, van and supplies', area: 'jd', item: 'kitchen',
      re: /facility|maintenance|repair|\bvan\b|vehicle|supplies|inventory|kitchen|sanitation|cleaning|donation|pantry|delivery|accessib|\bada\b/g },
    { id: 'event', label: 'Events and community', area: 'jd', item: 'event',
      re: /\bevent\b|community|volunteer|fundrais|drop-?in|barbecue|celebration|recreation|activity|activities/g },
    { id: 'school', label: 'Schools and districts', area: 'jd', item: 'school',
      re: /school|district|teacher|counselor|student|principal|superintendent|\bgsa\b/g },
    { id: 'coordination', label: 'Partner and provider coordination', area: 'comm', item: 'inbox',
      re: /referral|provider|partner|collaborat|coordinat|service coordination|housing|shelter|law enforcement|outreach|\bcase\b|intake|meeting/g },
    { id: 'admin', label: 'General admin and systems', area: 'admin', item: '',
      re: /calendar|invite|lattice|password|access|\bform\b|policy|announcement|all staff|compliance|update/g },
    { id: 'other', label: 'Other', area: 'admin', item: '', re: /$^/g },
  ];

  // ---------- header and body decoding ----------
  const dec = (bytes, cs) => { try { return new TextDecoder(cs || 'utf-8').decode(bytes); } catch (e) { return new TextDecoder('utf-8').decode(bytes); } };
  const b64bytes = (s) => { const bin = atob(s.replace(/[^A-Za-z0-9+/=]/g, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const qpBytes = (s, header) => {
    s = header ? s.replace(/_/g, ' ') : s.replace(/=\r?\n/g, '');
    const out = [];
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.substr(i + 1, 2))) { out.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; }
      else out.push(s.charCodeAt(i) & 255);
    }
    return Uint8Array.from(out);
  };
  function decodeWords(s) {
    return String(s || '')
      .replace(/\?=\s+=\?/g, '?==?')
      .replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (m, cs, enc, text) => {
        try { return dec(enc.toLowerCase() === 'b' ? b64bytes(text) : qpBytes(text, true), cs); } catch (e) { return text; }
      });
  }
  function splitMessage(t) {
    const m = t.match(/\r?\n\r?\n/);
    const i = m ? m.index : t.length;
    const head = t.slice(0, i);
    const body = m ? t.slice(i + m[0].length) : '';
    const headers = {};
    head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/).forEach((l) => {
      const k = l.indexOf(':');
      if (k > 0) { const n = l.slice(0, k).trim().toLowerCase(); if (!(n in headers)) headers[n] = l.slice(k + 1).trim(); }
    });
    return { headers, body };
  }
  const param = (h, name) => { const m = String(h || '').match(new RegExp(name + '\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))', 'i')); return m ? (m[1] || m[2]) : ''; };
  function htmlToText(h) {
    return h.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)));
  }
  function partText(headers, body) {
    const cte = String(headers['content-transfer-encoding'] || '').toLowerCase();
    const cs = param(headers['content-type'], 'charset') || 'utf-8';
    if (cte === 'base64') return dec(b64bytes(body), cs);
    if (cte === 'quoted-printable') return dec(qpBytes(body, false), cs);
    return body;
  }
  function extractText(headers, body, depth) {
    depth = depth || 0;
    const ct = String(headers['content-type'] || 'text/plain').toLowerCase();
    if (ct.startsWith('multipart/') && depth < 6) {
      const b = param(headers['content-type'], 'boundary');
      let plain = '', html = '';
      if (b) {
        body.split('--' + b).slice(1).forEach((chunk) => {
          if (/^--/.test(chunk)) return;
          const p = splitMessage(chunk.replace(/^\r?\n/, ''));
          const r = extractText(p.headers, p.body, depth + 1);
          if (!plain && r.plain) plain = r.plain;
          if (!html && r.html) html = r.html;
        });
      }
      return { plain, html };
    }
    if (ct.startsWith('text/html')) return { plain: '', html: htmlToText(partText(headers, body)) };
    if (ct.startsWith('text/')) return { plain: partText(headers, body), html: '' };
    return { plain: '', html: '' };
  }
  function parseAddr(raw) {
    const s = decodeWords(raw).trim();
    const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
    if (m) return { name: m[1].trim(), addr: m[2].trim().toLowerCase() };
    const e = s.match(/[^\s<>,;]+@[^\s<>,;]+/);
    return { name: '', addr: e ? e[0].toLowerCase() : s.toLowerCase() };
  }
  function cleanBody(t) {
    let s = String(t || '').replace(/\r/g, '');
    const cut = [/^On .{5,200}wrote:\s*$/m, /^-{2,}\s*Original Message\s*-{2,}/mi, /^_{5,}\s*$/m, /^From:\s.+\n(?:Sent|Date):/m, /^-- ?$/m];
    cut.forEach((re) => { const m = s.match(re); if (m) s = s.slice(0, m.index); });
    s = s.split('\n').filter((l) => !/^\s*>/.test(l)).join('\n');
    return s.replace(/https?:\/\/\S+/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 4000);
  }

  // ---------- copied email text (Outlook, Outlook on the web, Gmail, iPhone Mail) ----------
  // Browsers disagree on Date.parse for loose formats (Safari is strict), so read them by hand.
  const MONTH_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
  function looseDate(s, now) {
    now = now || new Date();
    const t = String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\bat\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (/\d{1,2} [a-z]{3} \d{4} \d\d:\d\d(:\d\d)? ?([+-]\d{4}|gmt|utc|[a-z]{3})/.test(t) || /^\d{4}-\d\d-\d\dt/.test(t)) {
      const d = new Date(s.replace(/\([^)]*\)/g, ''));
      if (!isNaN(d)) return { d, time: true };
    }
    let y, mo, da, m;
    if ((m = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/))) { y = +m[1]; mo = +m[2] - 1; da = +m[3]; }
    else if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/))) { y = +m[3]; if (y < 100) y += 2000; mo = +m[1] - 1; da = +m[2]; }
    else if ((m = t.match(new RegExp('\\b' + MONTH_RE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?,?(?:\\s+(\\d{4}))?\\b')))) { mo = MONTHS.indexOf(m[1]); da = +m[2]; y = m[3] ? +m[3] : now.getFullYear(); }
    else if ((m = t.match(new RegExp('\\b(\\d{1,2})\\s+' + MONTH_RE + ',?(?:\\s+(\\d{4}))?\\b')))) { mo = MONTHS.indexOf(m[2]); da = +m[1]; y = m[3] ? +m[3] : now.getFullYear(); }
    else if (/\byesterday\b/.test(t)) { const d = addD(now, -1); y = d.getFullYear(); mo = d.getMonth(); da = d.getDate(); }
    else if (/\btoday\b/.test(t) || /^(?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s*)?\d{1,2}:\d{2}/.test(t)) { y = now.getFullYear(); mo = now.getMonth(); da = now.getDate(); }
    if (y === undefined || mo < 0 || mo > 11 || da < 1 || da > 31) return null;
    const tm = t.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(a\.?m\.?|p\.?m\.?)?/);
    let hh = 0, mm = 0;
    if (tm) { hh = +tm[1] % (tm[3] ? 12 : 24); mm = +tm[2]; if (tm[3] && tm[3][0] === 'p') hh += 12; }
    const d = new Date(y, mo, da, hh, mm);
    return isNaN(d) ? null : { d, time: !!tm };
  }
  const HEADER_LABEL = /^(from|sent|date|to|cc|bcc|subject|importance|reply-to|attachments?|sensitivity)\s*:\s*(.*)$/i;
  const ADDR_LINE = /^(?:"?[^<>@\n]{0,80}"?\s*)?<[^<>\s@]+@[^<>\s]+>\s*$|^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i;
  function isRfc822(t) {
    const head = t.slice(0, (t.match(/\r?\n\r?\n/) || { index: t.length }).index);
    return /^(received|return-path|message-id|mime-version|content-type|delivered-to|x-[\w-]+)\s*:/im.test(head);
  }
  function parsePasted(raw, now) {
    const lines = String(raw || '').replace(/\r/g, '').replace(/[​‌‍﻿]/g, '').split('\n');
    let from = '', subject = '', subjectCand = '', date = null, saw = false, start = -1, firstText = -1;
    const limit = Math.min(lines.length, 40);
    for (let i = 0; i < limit; i++) {
      const t = lines[i].trim();
      if (!t) continue;
      if (firstText < 0) firstText = i;
      let m;
      if ((m = t.match(HEADER_LABEL))) {
        const k = m[1].toLowerCase(), v = m[2].trim();
        if (k === 'from' && !from) from = v;
        else if (k === 'subject' && !subject) subject = v;
        else if ((k === 'sent' || k === 'date') && !date) { const r = looseDate(v, now); if (r) date = r.d; }
        saw = true; continue;
      }
      if (ADDR_LINE.test(t) && !from) { from = t; saw = true; continue; }
      if (t.length < 70 && /\d/.test(t)) {
        const r = looseDate(t, now);
        const rest = t.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\d+|[:,/.\-]|\b(am|pm|at|today|yesterday|gmt|utc|[a-z]{3,9}day|[a-z]{3}\.?)\b|\s/g, '');
        if (r && rest.length <= 3 && (r.time || /\d{4}/.test(t))) { if (!date) date = r.d; saw = true; continue; }
      }
      if (saw && /^to\b/i.test(t) && t.length < 80) continue; // Gmail "to me", Outlook web "To: …" without colon
      if (/^[A-Z]{1,3}$/.test(t)) continue; // avatar initials in Outlook on the web
      if (!saw) {
        if (!subjectCand) { subjectCand = t; continue; }
        if (t.split(/\s+/).length <= 3 && t.length < 30) continue; // folder or label noise such as "Inbox"
        break; // ordinary text before any header: this paste has no header block
      }
      start = i; break;
    }
    if (!saw) return null;
    if (start < 0) start = limit;
    const name = !subject && subjectCand && from && subjectCand === from.replace(/\s*<.*$/, '') ? '' : subjectCand;
    return { from, subject: subject || name, date, body: lines.slice(start).join('\n') };
  }
  // Stable id for a pasted email so pasting it twice does not track it twice.
  function pasteId(addr, subject, date) {
    if (!addr || !date) return '';
    const s = addr + '|' + String(subject || '').toLowerCase() + '|' + Math.floor(date.getTime() / 6e4);
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); }
    return 'paste-' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }

  function parseEmail(raw, now) {
    const text = String(raw || '').replace(/^﻿/, '');
    if (!isRfc822(text)) {
      const p = parsePasted(text, now);
      if (p) {
        const a = parseAddr(p.from);
        const subj = p.subject.replace(/^\s*((re|fwd?|fw)\s*:\s*)+/i, '').trim().slice(0, 200);
        return {
          from: a.name ? `${a.name} <${a.addr}>` : a.addr, name: a.name, addr: a.addr,
          subject: subj, date: p.date, messageId: pasteId(a.addr, subj, p.date), body: cleanBody(p.body), pasted: true,
        };
      }
      // Pasted text with no headers: first line is the subject
      const lines = text.trim().split(/\r?\n/);
      return { from: '', name: '', addr: '', subject: (lines[0] || '').slice(0, 200), date: null, messageId: '', body: cleanBody(lines.slice(1).join('\n') || text), pasted: true };
    }
    const { headers, body } = splitMessage(text);
    const t = extractText(headers, body);
    const a = parseAddr(headers.from || '');
    const d = headers.date ? new Date(headers.date) : null;
    return {
      from: a.name ? `${a.name} <${a.addr}>` : a.addr, name: a.name, addr: a.addr,
      subject: decodeWords(headers.subject || '').replace(/^\s*((re|fwd?)\s*:\s*)+/i, '').trim(),
      date: d && !isNaN(d) ? d : null,
      messageId: (headers['message-id'] || '').replace(/[<>\s]/g, ''),
      body: cleanBody(t.plain || t.html),
    };
  }

  // ---------- classification ----------
  function count(re, text, cap) {
    re.lastIndex = 0;
    const m = text.match(re);
    return Math.min(m ? m.length : 0, cap);
  }
  function classify(subject, body, addr, senderCats) {
    if (addr && senderCats && senderCats[addr]) return { cat: senderCats[addr], score: 99, confidence: 'learned' };
    const s = String(subject || '').toLowerCase(), b = String(body || '').toLowerCase();
    let best = { cat: 'other', score: 0 };
    CATS.forEach((c) => {
      if (c.id === 'other') return;
      const score = count(c.re, s, 3) * 3 + count(c.re, b, 4);
      if (score > best.score) best = { cat: c.id, score };
    });
    best.confidence = best.score >= 6 ? 'high' : best.score >= 3 ? 'medium' : 'low';
    return best;
  }
  const classifyBasic = (subject, addr, senderCats) => classify(subject, '', addr, senderCats);

  // ---------- deadlines ----------
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const WDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  function parseDateExpr(str, base) {
    const s = str.toLowerCase();
    let m;
    if ((m = s.match(/^(?:today|eod|end of (?:the )?day|close of business|cob)/))) return new Date(base);
    if ((m = s.match(/^tomorrow/))) return addD(base, 1);
    if ((m = s.match(/^end of (?:the )?week|^eow/))) { const d = new Date(base); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return d; }
    if ((m = s.match(/^end of (?:the )?month|^eom/))) return new Date(base.getFullYear(), base.getMonth() + 1, 0);
    if ((m = s.match(/^(?:(next|this)\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*/))) {
      const target = WDAYS.indexOf(m[2]);
      let diff = (target - base.getDay() + 7) % 7;
      if (m[1] === 'next') diff += 7;
      return addD(base, diff);
    }
    if ((m = s.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/))) {
      let y = m[3] ? Number(m[3]) : base.getFullYear();
      let d = new Date(y, MONTHS.indexOf(m[1]), Number(m[2]));
      if (!m[3] && d < addD(base, -30)) d = new Date(y + 1, d.getMonth(), d.getDate());
      return d;
    }
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/))) {
      let y = m[3] ? Number(m[3]) : base.getFullYear();
      if (y < 100) y += 2000;
      if (Number(m[1]) < 1 || Number(m[1]) > 12 || Number(m[2]) < 1 || Number(m[2]) > 31) return null;
      let d = new Date(y, Number(m[1]) - 1, Number(m[2]));
      if (!m[3] && d < addD(base, -30)) d = new Date(y + 1, d.getMonth(), d.getDate());
      return d;
    }
    return null;
  }
  // Only dates that follow a deadline cue count, so meeting times and signatures are not mistaken for due dates.
  function findDue(text, base) {
    const t = String(text || '');
    const cue = /\b(?:by|before|due(?: on| date)?|deadline(?: is)?|no later than|until|submit(?:ted)? by|on or before)\s*[:\-]?\s*(?:the\s+)?/gi;
    const found = [];
    let m;
    while ((m = cue.exec(t))) {
      const tail = t.slice(cue.lastIndex, cue.lastIndex + 40);
      const d = parseDateExpr(tail, base);
      if (d && !isNaN(d) && d >= addD(base, -3) && d <= addD(base, 180)) found.push({ d, phrase: (m[0] + tail.split(/[.\n,;]/)[0]).trim().slice(0, 60) });
    }
    if (!found.length) return null;
    found.sort((a, b) => a.d - b.d);
    return { date: iso(found[0].d), phrase: found[0].phrase };
  }

  // ---------- requested action ----------
  const REQUEST = /\b(please|can you|could you|would you|need you to|we need|i need|requesting|reminder|action required|kindly|make sure|don't forget|submit|send|complete|review|approve|respond|confirm|provide)\b/i;
  function findAction(subject, body) {
    const sentences = String(body || '').replace(/\n+/g, '. ').split(/(?<=[.!?])\s+/);
    for (const raw of sentences) {
      const s = raw.replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim();
      if (s.length < 12 || s.length > 220) continue;
      if (/^(hi|hello|hey|dear|thanks|thank you|good (morning|afternoon))\b/i.test(s)) continue;
      if (REQUEST.test(s)) return { text: s.length > 140 ? s.slice(0, 137) + '…' : s, isRequest: true };
    }
    return { text: String(subject || '').trim().slice(0, 140), isRequest: false };
  }

  // ---------- one call for a dropped email ----------
  function analyze(raw, opts) {
    opts = opts || {};
    const now = opts.now || new Date();
    const e = parseEmail(raw, now);
    const received = e.date || now;
    const base = new Date(received.getFullYear(), received.getMonth(), received.getDate());
    const c = classify(e.subject, e.body, e.addr, opts.senderCats);
    const due = findDue(e.subject + '. ' + e.body, base);
    const act = findAction(e.subject, e.body);
    const cat = CATS.find((x) => x.id === c.cat) || CATS[CATS.length - 1];
    return {
      from: e.from, name: e.name, addr: e.addr, subject: e.subject, date: received.toISOString(), messageId: e.messageId,
      cat: cat.id, confidence: c.confidence, due: due ? due.date : '', duePhrase: due ? due.phrase : '',
      action: act.text, isRequest: act.isRequest,
    };
  }

  // ---------- recurring patterns across tracked emails ----------
  const norm = (s) => String(s || '').toLowerCase().replace(/\b(re|fwd?)\s*:/g, '').replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g, '').replace(/\d+/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  function recurrence(emails) {
    const groups = {};
    emails.forEach((m) => { const k = norm(m.subject); if (k.length >= 6) (groups[k] = groups[k] || []).push(m); });
    let best = null;
    Object.values(groups).forEach((g) => {
      if (g.length < 3) return;
      const ts = g.map((m) => m.received_at).sort((a, b) => a - b);
      const gaps = ts.slice(1).map((t, i) => (t - ts[i]) / 864e5).sort((a, b) => a - b);
      const med = gaps[Math.floor(gaps.length / 2)];
      if (med >= 5 && med <= 45 && (!best || g.length > best.n)) best = { n: g.length, days: Math.round(med), per: med >= 20 ? 'month' : 'week', sample: g[0].subject };
    });
    return best;
  }

  const api = { CATS, parseEmail, parsePasted, looseDate, parseAddr, classify, classifyBasic, findDue, findAction, analyze, recurrence, decodeWords, parseDateExpr };
  root.Triage = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
