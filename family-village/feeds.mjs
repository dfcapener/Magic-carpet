// Reads calendars published as iCalendar links (iCloud, Google, schools).
// Repeats are worked out here, by ical.js, into plain single entries.
import ICAL from 'ical.js';

const DAY = 86400000;
const MAX = 10 * 1024 * 1024;

export async function download(url) {
  const signal = AbortSignal.timeout(20000);
  let res;
  try {
    for (let hop = 0; ; hop++) {
      if (new URL(url).protocol !== 'https:') throw new Error('redirected somewhere insecure');
      res = await fetch(url, { signal, redirect: 'manual', headers: { accept: 'text/calendar' } });
      const next = res.status >= 300 && res.status < 400 && res.headers.get('location');
      if (!next) break;
      if (hop === 5) throw new Error('too many redirects');
      await res.body?.cancel();
      url = new URL(next, url).href;
    }
  } catch { throw new Error("Couldn't reach that calendar"); }
  if (res.status === 404 || res.status === 410 || res.status === 403) throw new Error('That calendar is not shared any more');
  if (!res.ok) throw new Error(`The calendar's server had a problem (${res.status})`);
  const chunks = [];
  let size = 0;
  for await (const c of res.body) {
    if ((size += c.length) > MAX) throw new Error('That calendar is too big');
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** Offset of a named zone at a moment, for files that name a zone without defining it. */
function zoneOffset(tz, ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
}

/** Entries from a month ago to 13 months ahead. */
export function readCalendar(text, now = Date.now()) {
  let root;
  try { root = new ICAL.Component(ICAL.parse(text)); } catch { throw new Error("That link isn't a calendar"); }
  if (Array.isArray(root.jCal[0]) || root.name !== 'vcalendar') throw new Error("That link isn't a calendar");

  // Zones come from the file itself, so two calendars can't affect each other.
  const zones = new Map(root.getAllSubcomponents('vtimezone').map((z) => [z.getFirstPropertyValue('tzid'), new ICAL.Timezone(z)]));
  const from = now - 31 * DAY, to = now + 396 * DAY, out = [];
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (t) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;
  const hhmm = (t) => `${pad(t.hour)}:${pad(t.minute)}`;

  /** Exact moment, or null when the entry means "whatever the local clock says". */
  const moment = (t, tzid) => {
    if (t.zone === ICAL.Timezone.utcTimezone || t.timezone === 'Z') return t.toUnixTime() * 1000;
    if (!tzid) return null;
    const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second), zone = zones.get(tzid);
    if (zone) return wall - zone.utcOffset(t) * 1000;
    try { return wall - zoneOffset(tzid, wall - zoneOffset(tzid, wall)); } catch { return null; }
  };

  const add = (event, start, end, key) => {
    if (event.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    const base = { id: `${event.uid}/${key}`.replace(/\s/g, '').slice(0, 300), title: (event.summary || 'Busy').trim().slice(0, 120), notes: [event.location, event.description].filter(Boolean).join('\n').trim().slice(0, 500) };
    const rough = Date.UTC(start.year, start.month - 1, start.day), roughEnd = Date.UTC(end.year, end.month - 1, end.day);
    if (roughEnd < from || rough > to || roughEnd - rough > 366 * DAY) return;
    if (start.isDate) {
      const last = new Date(Math.max(rough, roughEnd - DAY)).toISOString().slice(0, 10); // the end day itself is not included
      out.push({ ...base, date: iso(start), endDate: last > iso(start) ? last : null, start: null, end: null });
      return;
    }
    const s = event.component.getFirstProperty('dtstart'), e = event.component.getFirstProperty('dtend') || s;
    const a = moment(start, s.getParameter('tzid')), b = moment(end, e.getParameter('tzid'));
    if (a !== null && b !== null) out.push({ ...base, from: a, to: Math.max(a, b) });
    else out.push({ ...base, date: iso(start), endDate: iso(end) > iso(start) ? iso(end) : null, start: hhmm(start), end: hhmm(end) });
  };

  // Changed single dates sit beside the repeating entry they belong to.
  const masters = [], changed = new Map();
  for (const c of root.getAllSubcomponents('vevent')) {
    if (!c.getFirstPropertyValue('dtstart')) continue;
    for (const name of ['dtstart', 'dtend', 'recurrence-id']) {
      const p = c.getFirstProperty(name), z = p && zones.get(p.getParameter('tzid'));
      if (z) { const v = p.getFirstValue(); v.zone = z; p.setValue(v); }
    }
    const uid = c.getFirstPropertyValue('uid');
    if (c.hasProperty('recurrence-id')) changed.set(uid, [...(changed.get(uid) || []), c]);
    else masters.push(c);
  }
  for (const c of masters) {
    try {
      const uid = c.getFirstPropertyValue('uid'), event = new ICAL.Event(c, { exceptions: changed.get(uid) || [] });
      changed.delete(uid);
      if (!event.isRecurring()) { add(event, event.startDate, event.endDate, 'once'); continue; }
      const each = event.iterator();
      let t;
      for (let n = 0; n < 20000 && (t = each.next()); n++) {
        if (Date.UTC(t.year, t.month - 1, t.day) > to) break;
        const o = event.getOccurrenceDetails(t);
        add(o.item, o.startDate, o.endDate, t.toString());
      }
    } catch (err) { console.error('Skipped a calendar entry that made no sense:', err.message); }
  }
  // An invitation to just one date of a repeat has no parent entry.
  for (const list of changed.values()) for (const c of list) {
    try { const e = new ICAL.Event(c); add(e, e.startDate, e.endDate, e.recurrenceId.toString()); } catch { /* unreadable */ }
  }
  return out;
}
