// Calendar panels and forms.
import * as D from './dates.js';
import { KINDS, HAIR, EXTRAS, guessKind } from './model.js';
import { portrait, person, DOG, iconImg, make, mix, rgb, W, H } from './people.js';
import { store, send, newId } from './store.js';

const $ = (id) => document.getElementById(id);
/** el('p.big', { onclick }, 'text', child…). Text is always text, never markup. */
export function el(spec, props = {}, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const n = document.createElement(tag);
  if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('--')) n.style.setProperty(k, v);
    else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return n;
}
export const onColour = (c) => { const [r, g, b] = rgb(c); return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#3a2233' : '#ffffff'; };
const byId = (id) => store.state.members.find((m) => m.id === id);

let clock = () => new Date();
let view = null; // { who: id|null, mode: 'day'|'week'|'month', date }
export const setClock = (f) => { clock = f; };
const today = () => D.localISO(clock());

// ---- What someone says when you tap them ----------------------------------
const at = (o, t) => `${o.ev.title}${o.date === t ? '' : ' ' + D.relDay(o.date, t)}${o.ev.start ? ' at ' + D.nice(o.ev.start) : ''}`;
export function speech(m) {
  const t = today(), { now, next, allDay, today: all } = D.nowAndNext(store.state.events, m.id, t, D.localTime(clock()));
  const bits = [];
  const bday = allDay.find((o) => o.ev.kind === 'birthday');
  if (m.size === 'dog') bits.push('Woof!');
  if (bday) bits.push(`It's ${bday.ev.title} today!`);
  else if (allDay.length) bits.push(`Today: ${allDay.map((o) => o.ev.title).join(' and ')}.`);
  if (now) bits.push(`Right now: ${now.ev.title}${now.ev.end && now.last ? ' until ' + D.nice(now.ev.end) : ''}.`);
  if (next) bits.push(`${now ? 'Then' : next.date === t ? 'Next up:' : all.length ? "That's today done. Next up:" : 'Nothing on today. Next up:'} ${at(next, t)}.`);
  else if (!now && !allDay.length) bits.push(m.size === 'dog' ? 'No plans. Walk?' : 'Nothing in my diary for two weeks!');
  return bits.join(' ');
}
export function shortLine(m) {
  const t = today(), { now, next, allDay, today: all } = D.nowAndNext(store.state.events, m.id, t, D.localTime(clock()));
  if (now) return `Now: ${now.ev.title}${now.ev.end && now.last ? ', until ' + D.nice(now.ev.end) : ''}`;
  if (next && next.date === t) return `${D.nice(next.ev.start)} ${next.ev.title}`;
  if (allDay.length) return allDay[0].ev.title;
  return next ? `${all.length ? 'Done for today' : 'Free today'}. ${D.relDay(next.date, t).replace(/^on /, '').replace(/^t/, 'T')}: ${next.ev.title}` : 'Nothing coming up';
}

// ---- Calendar panel -------------------------------------------------------
export function openPanel(who, mode, date) {
  view = { who, mode: mode || (innerWidth < 760 ? 'day' : 'week'), date: date || today() };
  render(true);
  if (!$('panel').open) $('panel').showModal();
}
export const closePanel = () => $('panel').close();
export function refresh() { if ($('panel').open && view) render(false); }

function eventCard(o, big) {
  const { ev } = o, t = today(), people = ev.members.map(byId).filter(Boolean);
  const base = view.who ? byId(view.who).shirt : people.length === 1 ? people[0].shirt : '#d9a869';
  const now = o.date === t && D.isNow(o, D.localTime(clock()));
  const over = o.date < t || (o.date === t && D.isOver(o, D.localTime(clock())));
  let when = 'All day';
  if (ev.start) {
    if (o.first && o.last) when = D.nice(ev.start) + (ev.end ? ' to ' + D.nice(ev.end) : '');
    else when = o.first ? 'From ' + D.nice(ev.start) : o.last && ev.end ? 'Until ' + D.nice(ev.end) : 'All day';
  }
  const card = el('button.ev', { type: 'button', '--t': mix(base, '#fffaf0', 0.74), '--e': mix(base, '#3a2233', 0.15), onclick: () => eventForm(ev, o) });
  card.classList.toggle('now', now); card.classList.toggle('over', over);
  const heads = (big || !view.who) && el('span.heads', { title: people.map((p) => p.name).join(', ') }, people.map((p) => portrait(p, 2)));
  if (heads) heads.append(el('span', { style: 'position:absolute;clip-path:inset(50%)' }, people.map((p) => p.name).join(', ')));
  const time = el('span.t', {}, (now ? 'Now, ' : '') + (now ? when.replace(/^A/, 'a').replace(/^F/, 'f').replace(/^U/, 'u') : when));
  if (big) card.append(iconImg(ev.kind, 48), el('strong', {}, ev.title), time, ...(ev.notes ? [el('span.note', {}, ev.notes)] : []), heads);
  else card.append(iconImg(ev.kind, 24), time, el('strong', {}, ev.title), ...(heads ? [heads] : []));
  return card;
}

const range = (from) => {
  const to = D.addDays(from, 6), a = D.monthName(from), b = D.monthName(to);
  return a === b ? `${D.dayNum(from)} to ${D.dayNum(to)} ${b}` : `${D.dayNum(from)} ${a} to ${D.dayNum(to)} ${b}`;
};

function render(fresh) {
  const panel = $('panel'), m = view.who && byId(view.who), t = today();
  if (view.who && !m) return closePanel();
  const scroll = fresh ? 0 : panel.querySelector('.body')?.scrollTop || 0;
  const go = (o) => { Object.assign(view, o); render(true); };
  const events = store.state.events, { mode, date } = view;

  const top = el('div.top', { '--c': m ? mix(m.shirt, '#3a2233', 0.12) : 'var(--wood)' },
    m && el('div.who', {}, portrait(m, 5)),
    el('div.say', {}, el('h2', { id: 'panel-title' }, m ? m.name : 'Family calendar'), el('p', {}, m ? speech(m) : store.demo ? 'A preview with a made-up family. Changes stay in this browser.' : 'Everyone, all in one place. Tap an event to change it.')),
    !m && el('div.faces', {}, store.state.members.slice(0, 6).map((p) => portrait(p, 3))),
    el('button.btn.x', { type: 'button', 'aria-label': 'Close', onclick: closePanel }, '×'));

  const step = (n) => go({ date: mode === 'month' ? D.addMonths(date.slice(0, 8) + '01', n) : D.addDays(date, mode === 'week' ? n * 7 : n) });
  const title = mode === 'day' ? `${D.dayName(date)} ${D.dayNum(date)} ${D.monthName(date)}${date === t ? ' (today)' : ''}` : mode === 'week' ? range(D.weekStart(date)) : `${D.monthName(date)} ${date.slice(0, 4)}`;
  const bar = el('div.bar', {}, el('h3', { 'aria-live': 'polite' }, title),
    el('div.seg', {}, el('button.btn', { type: 'button', 'aria-label': 'Previous ' + mode, onclick: () => step(-1) }, '<'), el('button.btn', { type: 'button', onclick: () => go({ date: t }) }, 'Today'), el('button.btn', { type: 'button', 'aria-label': 'Next ' + mode, onclick: () => step(1) }, '>')),
    el('div.seg', {}, ['day', 'week', 'month'].map((v) => el('button.btn', { type: 'button', 'aria-pressed': String(v === mode), onclick: () => go({ mode: v }) }, v[0].toUpperCase() + v.slice(1)))),
    m && el('button.btn', { type: 'button', onclick: () => personForm(m) }, 'Change look'),
    !m && !store.demo && el('button.btn', { type: 'button', onclick: () => feedForm(store.state.feeds[0]) }, store.state.feeds.some((f) => f.error) ? 'Calendars (!)' : store.state.feeds.length ? 'Calendars' : 'Connect calendar'),
    el('button.btn.go', { type: 'button', onclick: () => eventForm(null, { date: mode === 'month' ? (date.slice(0, 7) === t.slice(0, 7) ? t : date.slice(0, 8) + '01') : mode === 'week' && D.weekStart(date) === D.weekStart(t) ? t : date }) }, 'Add'));

  let body;
  if (mode === 'day') {
    const list = D.eventsOn(events, date, view.who);
    body = el('div.day', {}, list.length ? list.map((o) => eventCard(o, true)) : el('p.none', {}, 'Nothing on. Lovely.'));
  } else if (mode === 'week') {
    const from = D.weekStart(date);
    body = el('div.week', {}, Array.from({ length: 7 }, (_, i) => {
      const d = D.addDays(from, i), list = D.eventsOn(events, d, view.who);
      return el('section' + (d === t ? '.today' : ''), {}, el('button.dayhead', { type: 'button', 'aria-label': `Open ${D.dayName(d)} ${D.dayNum(d)}`, onclick: () => go({ mode: 'day', date: d }) }, d === t ? 'Today' : D.dayName(d).slice(0, 3), el('b', {}, String(D.dayNum(d)))),
        list.length ? list.map((o) => eventCard(o, false)) : el('p.none', {}, 'Free'));
    }));
  } else {
    const first = date.slice(0, 8) + '01', from = D.weekStart(first), next = D.addMonths(first, 1);
    const cells = [];
    for (let d = from; d < next || D.weekday(d); d = D.addDays(d, 1)) {
      const day = d, list = D.eventsOn(events, d, view.who);
      cells.push(el('button' + (d === t ? '.today' : d < first || d >= next ? '.out' : ''), { type: 'button', 'aria-label': `${D.dayNum(d)} ${D.monthName(d)}, ${list.length} events`, onclick: () => go({ mode: 'day', date: day }) },
        el('b', {}, String(D.dayNum(d))), el('span.dots', {}, list.slice(0, 8).map((o) => iconImg(o.ev.kind, 24)))));
    }
    body = el('div.month', {}, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => el('span', {}, d)), cells);
  }
  const wrap = el('div.body', {}, body);
  panel.replaceChildren(top, bar, wrap);
  wrap.scrollTop = scroll;
  if (fresh && mode === 'week' && innerWidth < 760) wrap.querySelector('.today')?.scrollIntoView({ block: 'start' });
}

// ---- Shared form pieces ---------------------------------------------------
function picker(options, isOn, onPick, cls = '') {
  const buttons = options.map(({ value, label, child, colour }) => el('button' + cls, { type: 'button', title: label, 'aria-label': label, ...(colour ? { '--s': colour } : {}), onclick: () => { onPick(value); paint(); } }, child ?? label));
  const paint = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(isOn(options[i].value))));
  paint();
  return Object.assign(el('div.pick', {}, buttons), { paint });
}
const field = (label, input) => el('label.f', {}, el('span', {}, label), input);
const group = (label, ...kids) => el('fieldset', {}, el('legend', {}, label), ...kids);

function showForm(id, heading, body, { onSave, extra = [], saveLabel = 'Save' }) {
  const dlg = $('form'), err = el('p.err', { role: 'alert', hidden: true });
  const save = el('button.btn.go', { type: 'submit' }, saveLabel);
  const attempt = async (job) => {
    err.hidden = true;
    form.querySelectorAll('.end button').forEach((b) => { b.disabled = true; });
    try { await job(); dlg.close(); } catch (e) { err.textContent = e.message; err.hidden = false; } finally { form.querySelectorAll('.end button').forEach((b) => { b.disabled = false; }); }
  };
  const form = el('form', { noValidate: true, onsubmit: (e) => { e.preventDefault(); attempt(onSave); } },
    el('div.head', {}, el('h2', { id: 'form-title' }, heading), el('button.btn.x', { type: 'button', 'aria-label': 'Cancel', onclick: () => dlg.close() }, '×')),
    body, el('div.end', {}, err, ...extra.map((x) => confirmButton(x.label, x.sure, () => attempt(x.run))), save));
  dlg.replaceChildren(form);
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  return form;
}
/** Destructive buttons need a second tap. */
function confirmButton(label, sure, run) {
  const b = el('button.btn.bad', { type: 'button' }, label);
  let armed = 0;
  b.onclick = () => {
    if (armed) { clearTimeout(armed); return run(); }
    b.textContent = sure;
    armed = setTimeout(() => { armed = 0; b.textContent = label; }, 4000);
  };
  return b;
}

// ---- Event form -----------------------------------------------------------
export function eventForm(ev, occ = {}) {
  if (ev?.from) return importedCard(ev, occ);
  const everyone = store.state.members;
  if (!everyone.length) return personForm(null);
  const e = ev ? { ...ev } : {
    id: newId(), title: '', kind: 'other', date: occ.date || today(), endDate: null, start: '16:00', end: '17:00', repeat: 'none', until: null, skip: [], notes: '',
    members: view && $('panel').open && view.who ? [view.who] : [],
  };
  const chosen = new Set(e.members);
  const title = el('input', { id: 'ev-title', value: e.title, maxLength: 80, autocomplete: 'off', placeholder: 'Football practice' });
  const date = el('input', { id: 'ev-date', type: 'date', value: e.date });
  const endDate = el('input', { id: 'ev-enddate', type: 'date', value: e.endDate || e.date });
  const allDay = el('input', { id: 'ev-allday', type: 'checkbox', checked: !e.start });
  const start = el('input', { id: 'ev-start', type: 'time', value: e.start || '16:00' });
  const end = el('input', { id: 'ev-end', type: 'time', value: e.start ? e.end || '' : '17:00' });
  const repeat = el('select', { id: 'ev-repeat' }, Object.entries(D.REPEATS).map(([v, l]) => el('option', { value: v }, l)));
  repeat.value = e.repeat;
  const until = el('input', { id: 'ev-until', type: 'date', value: e.until || '' });
  const notes = el('textarea', { id: 'ev-notes', value: e.notes, maxLength: 500, placeholder: 'Shin pads, water bottle…' });
  const times = el('div.row', {}, field('Starts', start), field('Ends', end)), untilF = field('Stop repeating after (optional)', until);
  const sync = () => { times.hidden = allDay.checked; untilF.hidden = repeat.value === 'none'; };
  allDay.onchange = repeat.onchange = sync;
  let lastDate = e.date;
  date.onchange = () => { // keep the length when the first day moves
    if (D.isDate(date.value) && D.isDate(endDate.value)) { endDate.value = D.addDays(date.value, Math.max(0, D.toNum(endDate.value) - D.toNum(lastDate))); lastDate = date.value; }
  };
  let lastStart = start.value;
  start.onchange = () => {
    if (!D.isTime(start.value)) return;
    if (D.isTime(end.value) && D.isTime(lastStart)) {
      const len = Math.max(0, D.minutes(end.value) - D.minutes(lastStart)), m = Math.min(1439, D.minutes(start.value) + len);
      end.value = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    }
    lastStart = start.value;
  };
  sync();

  const all = { value: '*', label: 'Everyone' };
  const who = picker([...everyone.map((m) => ({ value: m.id, label: m.name, child: el('span', { style: 'display:flex;align-items:center;gap:8px' }, el('span.face', {}, portrait(m, 2)), m.name) })), ...(everyone.length > 1 ? [all] : [])],
    (v) => (v === '*' ? chosen.size === everyone.length : chosen.has(v)),
    (v) => { if (v === '*') { const full = chosen.size === everyone.length; chosen.clear(); if (!full) everyone.forEach((m) => chosen.add(m.id)); } else if (!chosen.delete(v)) chosen.add(v); });
  let picked = !!ev;
  const kinds = picker(Object.entries(KINDS).map(([value, label]) => ({ value, label, child: el('span', { style: 'display:flex;align-items:center;gap:8px' }, iconImg(value, 24), label) })), (v) => v === e.kind, (v) => { e.kind = v; picked = true; });
  title.oninput = () => { if (!picked) { e.kind = guessKind(title.value); kinds.paint(); } };

  const repeats = ev && ev.repeat !== 'none';
  const extra = [];
  if (repeats && occ.start) extra.push({ label: 'Skip this one', sure: `Skip ${D.dayNum(occ.start)} ${D.monthName(occ.start)}?`, run: () => send({ type: 'skipEvent', id: ev.id, date: occ.start }) });
  if (ev) extra.push({ label: repeats ? 'Delete all' : 'Delete', sure: repeats ? 'Delete every one?' : 'Really delete?', run: () => send({ type: 'deleteEvent', id: ev.id }) });

  showForm('event', ev ? 'Change event' : 'New event', [
    repeats && el('p.hint', {}, 'This repeats, so changes apply to every one.'),
    field('What is it?', title), group('Who is going?', who),
    el('div.row', {}, field(repeats ? 'First day' : 'Day', date), field('Last day', endDate)),
    el('label.check', {}, allDay, 'All day'), times, group('What sort of thing?', kinds),
    el('div.row', {}, field('Repeats', repeat), untilF), field('Notes', notes),
  ].filter(Boolean), {
    extra,
    onSave: () => send({ type: 'saveEvent', item: { ...e, title: title.value, members: [...chosen], date: date.value, endDate: endDate.value || null, start: allDay.checked ? null : start.value || null, end: allDay.checked ? null : end.value || null, repeat: repeat.value, until: until.value || null, notes: notes.value } }),
  });
  if (!ev) title.focus();
}

/** Events from a connected calendar can be read here, but only changed there. */
function importedCard(ev, occ) {
  const names = ev.members.map(byId).filter(Boolean).map((m) => m.name).join(', ');
  const day = `${D.dayName(ev.date)} ${D.dayNum(ev.date)} ${D.monthName(ev.date)}`;
  const last = ev.endDate ? ` to ${D.dayName(ev.endDate)} ${D.dayNum(ev.endDate)} ${D.monthName(ev.endDate)}` : '';
  const time = ev.start ? `, ${D.nice(ev.start)}${ev.end ? ' to ' + D.nice(ev.end) : ''}` : ', all day';
  showForm('event', ev.title, [el('p', {}, day + last + time), el('p', {}, names), ev.notes && el('p.hint', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, ev.notes),
    el('p.hint', {}, `This comes from ${ev.from}. Change it there and it updates here.`)].filter(Boolean), { saveLabel: 'OK', onSave: async () => {} });
}

// ---- Connected calendars --------------------------------------------------
export function feedForm(feed) {
  const { feeds, members } = store.state, f = feed || { id: newId(), name: feeds.length ? '' : 'Apple Calendar', members: [] };
  const chosen = new Set(f.members);
  const name = el('input', { id: 'feed-name', value: f.name, maxLength: 40, autocomplete: 'off' });
  const url = el('input', { id: 'feed-url', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: feed ? 'Saved. Paste a new link to replace it' : 'webcal://…' });
  const tabs = feeds.length && picker([...feeds.map((x) => ({ value: x.id, label: x.name })), { value: '', label: '+ Another' }], (v) => v === (feed ? f.id : ''), (v) => feedForm(feeds.find((x) => x.id === v)));
  const who = picker(members.map((m) => ({ value: m.id, label: m.name })), (v) => chosen.has(v), (v) => { if (!chosen.delete(v)) chosen.add(v); });
  const seen = feed?.checked && new Date(feed.checked);
  showForm('feed', 'Connected calendars', [tabs,
    feed && el('p' + (feed.error ? '.err' : '.hint'), {}, feed.error ? `${feed.error}. Showing the last copy.` : `Working. Last checked at ${seen ? D.nice(D.localTime(seen)) : 'start-up'}.`),
    !feed && el('ol', { style: 'margin:0;padding-left:24px' }, ['On your iPhone, open Calendar and tap Calendars.', 'Tap the (i) next to the family calendar.', 'Turn on Public Calendar, tap Share Link, then Copy.', 'Paste it below.'].map((t) => el('li', {}, t))),
    !feed && el('p.hint', {}, "Only the calendar's owner can turn this on. Anyone who has the link can read that calendar, so don't pass it around."),
    field('Name', name), field('Link', url),
    group('Who is it for, when the title names nobody?', who), el('p.hint', {}, "Something called \"Sam's swimming\" goes to Sam. Pick nobody here to mean everyone."),
  ].filter(Boolean), {
    saveLabel: feed ? 'Save' : 'Connect',
    extra: feed ? [{ label: 'Disconnect', sure: 'Remove its events?', run: () => send({ type: 'deleteFeed', id: f.id }) }] : [],
    onSave: () => send({ type: 'saveFeed', item: { id: f.id, name: name.value, url: url.value, members: [...chosen] } }),
  });
}

// ---- Character maker ------------------------------------------------------
const SKIN = ['#fbdcc0', '#f2c29b', '#e0a878', '#c68642', '#a0643c', '#7a4a2e', '#543322'];
const HAIRC = ['#2b2030', '#4a2f28', '#7a4526', '#a8652e', '#c0502a', '#e0a040', '#f0d488', '#b9b6c6', '#f4f0ee', '#d95fae', '#4a8fd6'];
const SHIRT = ['#e5484d', '#e8792e', '#e0b020', '#58b04a', '#2f9c8c', '#3f7fd6', '#5b5bd6', '#8f4fc4', '#d95fae', '#8a5a35', '#4a4a5a', '#e8e4dc'];
const LEGS = ['#4a4a6a', '#2f4f7f', '#6b4a35', '#3f6b4a', '#8a3a48', '#c9b48a'];
const NAMES = { none: 'None', short: 'Short', long: 'Long', bun: 'Bun', ponytail: 'Ponytail', curly: 'Curly', spiky: 'Spiky', glasses: 'Glasses', beard: 'Beard', cap: 'Cap', bow: 'Bow', grownup: 'Grown-up', kid: 'Kid', dog: 'Dog' };
const COAT = ['#3b3436', '#5c4038', '#8a5a35', '#c0803f', '#e3b778', '#8f8a94', '#f0e6d6'];
const MARKS = ['#d8a273', '#f3e3cc', '#a0643c', '#ffffff', '#8f8a94', '#3b3436'];

export function personForm(m) {
  const any = (a) => a[Math.floor(Math.random() * a.length)];
  const used = store.state.members.map((x) => x.shirt), spare = SHIRT.filter((c) => !used.includes(c));
  const p = m ? { ...m } : { id: newId(), name: '', size: 'grownup', hair: 'short', extra: 'none', skin: '#f2c29b', hairColor: '#7a4526', shirt: any(spare.length ? spare : SHIRT), trousers: LEGS[0] };
  const name = el('input', { id: 'who-name', value: p.name, maxLength: 16, autocomplete: 'off' });
  const stage = make(W, H); stage.className = 'pix';
  let n = 0;
  const poses = ['stand', 'walk1', 'stand', 'walk2', 'stand', 'cheer'];
  const show = () => { const x = stage.getContext('2d'); x.clearRect(0, 0, W, H); x.drawImage(person(p, 'down', poses[n % 6]), 0, 0); };
  const pickers = [];
  const pick = (key, list, swatch) => {
    const k = picker(list.map((v) => ({ value: v, label: swatch ? `${key} ${list.indexOf(v) + 1}` : NAMES[v], colour: swatch && v, child: swatch ? '' : undefined })), (v) => p[key] === v, (v) => { p[key] = v; show(); }, swatch ? '.sw' : '');
    pickers.push(k);
    return k;
  };
  const kinds = picker(['grownup', 'kid', 'dog'].map((v) => ({ value: v, label: NAMES[v] })), (v) => p.size === v, (v) => {
    const was = p.size;
    p.size = v;
    // Coats and hair come in different colours, so start afresh when swapping.
    if (v === 'dog' && was !== 'dog') Object.assign(p, DOG);
    if (v !== 'dog' && was === 'dog') Object.assign(p, { hair: 'short', extra: 'none', skin: SKIN[1], hairColor: HAIRC[2], shirt: SHIRT[5], trousers: LEGS[0] });
    swap();
    show();
  });
  const looks = el('div.opts');
  const swap = () => {
    pickers.length = 0;
    looks.replaceChildren(...(p.size === 'dog' ? [group('Coat', pick('hairColor', COAT, true)), group('Muzzle and legs', pick('skin', MARKS, true)), group('Harness (also their calendar colour)', pick('shirt', ['#d98f9a', ...SHIRT], true)), group('Extra', pick('extra', ['none', 'bow']))] : humanLooks()));
  };
  const humanLooks = () => [group('Hair', pick('hair', HAIR)), group('Hair colour', pick('hairColor', HAIRC, true)),
    group('Skin', pick('skin', SKIN, true)), group('Top (also their calendar colour)', pick('shirt', SHIRT, true)), group('Trousers', pick('trousers', LEGS, true)), group('Extra', pick('extra', EXTRAS))];
  const opts = el('div.opts', {}, field('Name', name), group('Who is it?', kinds), looks);
  swap();
  const shuffle = el('button.btn', { type: 'button', onclick: () => { Object.assign(p, p.size === 'dog' ? { hairColor: any(COAT), skin: any(MARKS), shirt: any(SHIRT), extra: any(['none', 'bow']) } : { hair: any(HAIR), extra: any(EXTRAS), hairColor: any(HAIRC), shirt: any(SHIRT), trousers: any(LEGS) }); pickers.forEach((k) => k.paint()); show(); } }, 'Shuffle');
  show();
  const timer = setInterval(() => { if (!stage.isConnected) return clearInterval(timer); n++; show(); }, 380);
  showForm('person', m ? `Change ${m.name}` : 'New character', el('div.maker', {}, el('div.stage', {}, stage, shuffle), opts), {
    extra: m ? [{ label: 'Move out', sure: 'Remove them and their events?', run: () => send({ type: 'deleteMember', id: m.id }) }] : [],
    onSave: () => send({ type: 'saveMember', item: { ...p, name: name.value } }),
  });
  if (!m) name.focus();
}
