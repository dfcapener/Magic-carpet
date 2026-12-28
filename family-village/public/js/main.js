// Starts the village and keeps the world, clock and bottom bar in step with
// the calendar. Add ?at=2026-07-01T21:30 to the address to preview a moment.
import * as D from './dates.js';
import { World, darkness } from './world.js';
import { portrait, iconImg, mix, headroom } from './people.js';
import { store, start } from './store.js';
import { el, openPanel, closePanel, refresh, eventForm, personForm, setClock, shortLine, onColour } from './ui.js';

const $ = (id) => document.getElementById(id);
const at = new Date(new URLSearchParams(location.search).get('at') || NaN);
let shift = Number.isNaN(+at) ? 0 : at - Date.now();
const clock = () => new Date(Date.now() + shift);
setClock(clock);

const world = new World($('world'));
const EARLY = 20; // minutes ahead that people set off
const tags = new Map();

function resize() {
  world.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 3), $('dock').offsetHeight || 0);
}

// Bedtimes and getting-up time, in minutes after midnight.
const KIDS_BED = 18 * 60 + 30, BED = 22 * 60 + 30, WAKE = 7 * 60;
function sync() {
  const { members, events } = store.state, now = clock(), date = D.localISO(now), time = D.localTime(now);
  const mins = D.minutes(time);
  const late = mins >= BED || mins < WAKE, kidsLate = mins >= KIDS_BED || mins < WAKE;

  world.setPlans(members.map((member) => {
    const { now: doing, next, allDay } = D.nowAndNext(events, member.id, date, time, 0);
    const wait = next ? D.minutes(next.ev.start) - mins : Infinity;
    const trip = allDay.find((o) => o.ev.kind === 'trip');
    const kind = doing?.ev.kind || (wait <= EARLY ? next.ev.kind : '') || (trip && !late ? 'trip' : '');
    return { member, kind, soon: !doing && !!kind && wait <= EARLY, hat: allDay.some((o) => o.ev.kind === 'birthday'), asleep: !kind && (member.size === 'kid' ? kidsLate : late) };
  }), now);

  $('time').textContent = time;
  $('date').textContent = `${D.dayName(date)} ${D.dayNum(date)} ${D.monthName(date)}`;
  const upcoming = D.eventsOn(events, date).find((o) => o.first && o.ev.start > time);
  $('upnext').textContent = !members.length ? '' : upcoming ? `${D.nice(upcoming.ev.start)} ${upcoming.ev.title}` : 'Nothing else on today';

  // Countdowns: the next birthdays, parties and trips.
  const soon = [], seen = new Set();
  for (let i = 1; i <= 60 && soon.length < 3; i++) for (const o of D.eventsOn(events, D.addDays(date, i))) {
    if (!o.first || seen.has(o.ev.id) || !['birthday', 'party', 'trip'].includes(o.ev.kind) || !['none', 'yearly'].includes(o.ev.repeat)) continue;
    seen.add(o.ev.id);
    if (soon.length < 3) soon.push(el('li', {}, iconImg(o.ev.kind, 24), el('span', {}, o.ev.title), el('b', {}, i === 1 ? 'tomorrow' : `${i} days`)));
  }
  $('countdowns').replaceChildren(...soon);

  // Bottom bar and name tags
  const scroll = $('dock').scrollLeft, focus = document.activeElement?.dataset?.dock;
  $('dock').replaceChildren(...members.map((m) => {
    const b = el('button', { type: 'button', onclick: () => meet(m.id) }, el('span.face', { '--c': mix(m.shirt, '#fffaf0', 0.45) }, portrait(m, 3)), el('span', {}, el('strong', {}, m.name), el('small', {}, shortLine(m))));
    b.dataset.dock = m.id;
    return b;
  }), el('button.new', { type: 'button', 'aria-label': 'Add a character', onclick: () => personForm(null) }, '+'));
  $('dock').scrollLeft = scroll;
  if (focus) [...$('dock').children].find((b) => b.dataset.dock === focus)?.focus();
  $('dock').hidden = !members.length;
  for (const [id, t] of tags) if (!members.some((m) => m.id === id)) { t.remove(); tags.delete(id); }
  for (const m of members) {
    let t = tags.get(m.id);
    if (!t) { t = el('button.tag', { type: 'button', tabIndex: -1, 'aria-hidden': 'true', onclick: () => meet(m.id) }, el('span')); tags.set(m.id, t); $('tags').append(t); }
    const left = D.eventsOn(events, date, m.id).filter((o) => !D.isOver(o, time)).length;
    t.firstChild.replaceChildren(m.name, ...(left ? [el('b', { '--c': m.shirt, '--on': onColour(m.shirt) }, String(left))] : []));
    t.w = 0;
  }
  $('welcome').hidden = !store.loaded || members.length > 0;
  $('open-family').hidden = $('add-event').hidden = !members.length;
  $('offline').hidden = store.online;
  const foot = $('dock').offsetHeight / world.scale;
  if (Math.abs(foot - world.foot) > 1) resize();
  refresh();
}

function meet(id) { world.wave(id); openPanel(id); }

function placeTags() {
  const s = world.scale, list = world.people.map((p) => ({ p, t: tags.get(p.member.id) })).filter((o) => o.t).sort((a, b) => a.p.y - b.p.y);
  const done = [];
  for (const { p, t } of list) {
    t.style.display = world.inside(p) ? 'none' : '';
    if (world.inside(p)) continue;
    if (!t.w) { t.w = t.firstChild.offsetWidth; }
    const w = Math.max(56, t.w), body = (30 - headroom(p.member)) * s;
    const x = Math.max(2, Math.min(innerWidth - w - 2, p.x * s - w / 2));
    let y = p.y * s + 3;
    // Nudge name tags apart when people stand together.
    for (const d of done) if (x < d.x + d.w + 3 && x + w + 3 > d.x && y < d.y + 26 && y + 26 > d.y) y = d.y + 26;
    done.push({ x, y, w });
    t.style.width = w + 'px';
    t.style.height = y + 24 - (p.y * s - body) + 'px';
    t.style.zIndex = Math.round(p.y);
    t.style.transform = `translate(${Math.round(x)}px, ${Math.round(p.y * s - body)}px)`;
  }
}

let last = 0, minute = '';
function frame(ms) {
  requestAnimationFrame(frame);
  if (ms - last < 30) return; // ~30fps is plenty and kind to old tablets
  const dt = Math.min(0.1, (ms - last) / 1000);
  last = ms;
  const m = D.localISO(clock()) + D.localTime(clock());
  if (m !== minute) { minute = m; sync(); }
  world.update(dt);
  world.draw();
  placeTags();
}

// The preview opens in daylight, and tapping its clock steps through the day.
if (store.demo) {
  const TIMES = [['daytime', '11:00'], ['evening', '17:45'], ['night', '23:00'], ['the real time', null]];
  const hint = el('span', { id: 'try' }), box = $('clock');
  let k = 0;
  const show = () => {
    const [h, m] = (TIMES[k][1] || '').split(':'), d = new Date();
    shift = TIMES[k][1] ? d.setHours(h, m, 0, 0) - Date.now() : 0;
    const next = `Tap for ${TIMES[(k + 1) % TIMES.length][0]}`;
    hint.textContent = next; box.setAttribute('aria-label', next); minute = '';
  };
  const step = () => { k = (k + 1) % TIMES.length; show(); };
  box.append(hint); box.setAttribute('role', 'button'); box.tabIndex = 0;
  box.style.cssText = 'pointer-events:auto;cursor:pointer';
  box.onclick = step;
  box.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); step(); } };
  if (Number.isNaN(+at)) show(); else hint.textContent = 'Tap to change the time';
  if (!Number.isNaN(+at)) k = TIMES.length - 1;
}

$('open-family').onclick = () => openPanel(null, innerWidth < 760 ? 'day' : 'week');
$('add-event').onclick = () => eventForm(null);
$('first-person').onclick = () => personForm(null);
for (const d of [$('panel'), $('form')]) d.addEventListener('click', (e) => { if (e.target === d && d === $('panel')) d.close(); });

// Left alone, the screen goes back to the village. Half-typed forms stay put.
let touched = Date.now();
for (const t of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(t, () => { touched = Date.now(); }, { passive: true, capture: true });
setInterval(() => { if ($('panel').open && !$('form').open && Date.now() - touched > 120000) closePanel(); }, 5000);

// Stops the screen sleeping, where the browser allows it (https or localhost).
const stayAwake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', stayAwake);
stayAwake();

addEventListener('resize', resize);
resize();
start(sync, D.localISO(clock()));
requestAnimationFrame(frame);
document.fonts?.ready.then(() => { for (const t of tags.values()) t.w = 0; });
window.__village = { world, store, darkness };
