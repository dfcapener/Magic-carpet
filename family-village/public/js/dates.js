// Calendar maths. Everything is a "floating" local date (YYYY-MM-DD) and time
// (HH:MM), so clock changes can never shift an event. Day arithmetic is done
// on whole UTC day numbers. Shared by the browser, the server and the tests.

const DAY = 86400000;
export const toNum = (iso) => Date.parse(iso + 'T00:00:00Z') / DAY;
export const toISO = (num) => new Date(num * DAY).toISOString().slice(0, 10);
export const addDays = (iso, n) => toISO(toNum(iso) + n);
/** 0 = Monday … 6 = Sunday. */
export const weekday = (iso) => (toNum(iso) + 3) % 7;
export const weekStart = (iso) => addDays(iso, -weekday(iso));

const pad = (n) => String(n).padStart(2, '0');
export const localISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s)
  && !Number.isNaN(toNum(s)) && toISO(toNum(s)) === s;
export const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12), nm = (total % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
}

export const REPEATS = {
  none: 'Never',
  daily: 'Every day',
  weekdays: 'Every weekday',
  weekly: 'Every week',
  fortnightly: 'Every 2 weeks',
  monthly: 'Every month',
  yearly: 'Every year',
};

/** Does a repeat of `ev` begin on this date? */
export function startsOn(ev, date) {
  if (date < ev.date) return false;
  if (ev.until && date > ev.until) return false;
  if (ev.skip && ev.skip.includes(date)) return false;
  if (date === ev.date) return ev.repeat !== 'weekdays' || weekday(date) < 5;
  const gap = toNum(date) - toNum(ev.date);
  switch (ev.repeat) {
    case 'daily': return true;
    case 'weekdays': return weekday(date) < 5;
    case 'weekly': return gap % 7 === 0;
    case 'fortnightly': return gap % 14 === 0;
    // Clamped, so the 31st falls on the last day of shorter months.
    case 'monthly':
    case 'yearly': {
      const [y0, m0] = ev.date.split('-').map(Number);
      const [y, m] = date.split('-').map(Number);
      const months = (y - y0) * 12 + (m - m0);
      if (ev.repeat === 'yearly' && months % 12) return false;
      return addMonths(ev.date, months) === date;
    }
    default: return false;
  }
}

/** Length in days beyond the first (0 for a one-day event). */
export const spanDays = (ev) => (ev.endDate ? toNum(ev.endDate) - toNum(ev.date) : 0);

/**
 * Everything happening on `date`, sorted. Each entry is
 * { ev, date, start, first, last } where `start` is the date that repeat began.
 */
export function eventsOn(events, date, memberId = null) {
  const out = [];
  for (const ev of events) {
    if (memberId && !ev.members.includes(memberId)) continue;
    const span = spanDays(ev);
    for (let back = 0; back <= span; back++) {
      const start = addDays(date, -back);
      if (startsOn(ev, start)) out.push({ ev, date, start, first: back === 0, last: back === span });
    }
  }
  const key = (o) => (o.ev.start && o.first ? o.ev.start : '');
  return out.sort((a, b) => key(a).localeCompare(key(b)) || a.ev.title.localeCompare(b.ev.title));
}

/** Is this occurrence under way at `time` on its date? Timed events only. */
export function isNow(occ, time) {
  const { ev, first, last } = occ;
  if (!ev.start) return false;
  const from = first ? ev.start : '00:00';
  const to = last ? (ev.end || endOf(ev.start)) : '24:00';
  return time >= from && time < to;
}
/** Events without an end time are treated as an hour long. */
function endOf(start) {
  const m = Math.min(minutes(start) + 60, 1440);
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
export const isOver = (occ, time) => !!occ.ev.start && occ.last && time >= (occ.ev.end || endOf(occ.ev.start));

/** What a person is doing now, and what is next within `horizon` days. */
export function nowAndNext(events, memberId, date, time, horizon = 14) {
  const today = eventsOn(events, date, memberId);
  const now = today.find((o) => isNow(o, time)) || null;
  let next = today.find((o) => o.first && o.ev.start && o.ev.start > time) || null;
  for (let i = 1; !next && i <= horizon; i++) {
    next = eventsOn(events, addDays(date, i), memberId).find((o) => o.first) || null;
  }
  return { now, next, allDay: today.filter((o) => !o.ev.start), today };
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayName = (iso) => DAYS[weekday(iso)];
export const dayNum = (iso) => Number(iso.slice(8));
export const monthName = (iso) => MONTHS[Number(iso.slice(5, 7)) - 1];
export function relDay(iso, today) {
  const d = toNum(iso) - toNum(today);
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d > 1 && d < 7) return `on ${dayName(iso)}`;
  return `on ${dayNum(iso)} ${monthName(iso)}`;
}
/** 16:00 -> 4pm, 16:30 -> 4:30pm */
export function nice(hhmm) {
  const h = Number(hhmm.slice(0, 2)), m = hhmm.slice(3);
  return `${h % 12 || 12}${m === '00' ? '' : ':' + m}${h < 12 ? 'am' : 'pm'}`;
}
