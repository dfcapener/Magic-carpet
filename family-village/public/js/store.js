// Where the family's data comes from. At home it is the village server, with
// live updates. In the shareable preview (<meta name="village" content="demo">)
// it is sample data kept in this browser only.
import { applyChange, placeImported } from './model.js';
import { DOG } from './people.js';
import { addDays, weekStart } from './dates.js';

export const newId = () => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(36).padStart(2, '0')).join('');

const DEMO = document.querySelector('meta[name="village"]')?.content === 'demo';

export const store = { state: { members: [], events: [] }, demo: DEMO, online: false, loaded: false };
let tell = () => {};
const accept = (state) => {
  // Entries from connected calendars join the family's own events.
  const feeds = new Map((state.feeds || []).map((f) => [f.id, f]));
  const extra = (state.imported || []).filter((r) => feeds.has(r.feed)).map((r) => placeImported(r, feeds.get(r.feed), state.members));
  store.state = { ...state, feeds: state.feeds || [], events: [...state.events, ...extra] };
  store.online = true; store.loaded = true; tell(); };

export function start(onChange, today) {
  tell = onChange;
  if (DEMO) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('village-demo-1')); } catch { /* storage may be blocked */ }
    // Previews saved before the dog arrived still get to meet her.
    if (saved && !saved.members.some((m) => m.size === 'dog') && !saved.metDog) saved.members.push(sample(today).members.find((m) => m.size === 'dog'));
    accept({ ...(saved || sample(today)), metDog: true });
    return;
  }
  const live = new EventSource('api/live');
  live.onmessage = (e) => accept(JSON.parse(e.data));
  live.onerror = () => { store.online = false; tell(); };
  // Tablets drop the connection in their sleep; catch up on waking.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fetch('api/state').then((r) => (r.ok ? r.json() : Promise.reject())).then(accept).catch(() => { store.online = false; tell(); });
  });
}

export async function send(change) {
  if (DEMO) {
    accept(applyChange(store.state, change));
    try { localStorage.setItem('village-demo-1', JSON.stringify(store.state)); } catch { /* fine, just not kept */ }
    return;
  }
  let res;
  try {
    res = await fetch('api/change', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(change) });
  } catch { throw new Error("Can't reach the village server, so that wasn't saved"); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'That was not saved');
  accept(body);
}

/** An invented family, for the preview. */
export function sample(today) {
  const mon = addDays(weekStart(today), -7), on = (n) => addDays(mon, n);
  const who = (id, name, o) => ({ id, name, size: 'grownup', hair: 'short', extra: 'none', skin: '#f2c29b', hairColor: '#7a4526', shirt: '#3f7fd6', trousers: '#4a4a6a', ...o });
  let n = 0;
  const ev = (title, kind, members, date, o = {}) => ({ id: 's' + n++, title, kind, members, date, endDate: null, start: null, end: null, repeat: 'none', until: null, skip: [], notes: '', ...o });
  return {
    members: [
      who('rowan', 'Rowan', { extra: 'beard' }),
      who('hazel', 'Hazel', { hair: 'long', hairColor: '#c0502a', shirt: '#2f9c8c', extra: 'glasses' }),
      who('juni', 'Juni', { size: 'kid', hair: 'ponytail', hairColor: '#e0a040', shirt: '#d95fae' }),
      who('ash', 'Ash', { size: 'kid', hair: 'spiky', hairColor: '#4a2f28', shirt: '#e5484d' }),
      who('bella', 'Bella', DOG),
    ],
    events: [
      ev('School', 'school', ['juni', 'ash'], mon, { start: '08:45', end: '15:15', repeat: 'weekdays' }),
      ev('Office', 'work', ['rowan'], on(1), { start: '09:00', end: '17:00', repeat: 'weekly' }),
      ev('Office', 'work', ['rowan'], on(3), { start: '09:00', end: '17:00', repeat: 'weekly' }),
      ev('Work', 'work', ['hazel'], mon, { start: '08:30', end: '13:00', repeat: 'weekdays' }),
      ev('Swimming', 'swim', ['juni'], on(1), { start: '16:00', end: '16:45', repeat: 'weekly', notes: 'Goggles are in the blue bag' }),
      ev('Football', 'sport', ['ash'], on(2), { start: '16:30', end: '17:30', repeat: 'weekly', notes: 'Shin pads!' }),
      ev('Football match', 'sport', ['ash', 'rowan'], on(5), { start: '09:30', end: '11:00', repeat: 'weekly' }),
      ev('Choir', 'club', ['hazel'], on(3), { start: '19:30', end: '21:00', repeat: 'weekly' }),
      ev('Recorder', 'club', ['juni'], on(4), { start: '15:45', end: '16:15', repeat: 'weekly' }),
      ev('Pizza night', 'food', ['rowan', 'hazel', 'juni', 'ash'], on(4), { start: '18:00', end: '19:30', repeat: 'weekly' }),
      ev('Roast at home', 'food', ['rowan', 'hazel', 'juni', 'ash'], on(6), { start: '13:00', end: '15:00', repeat: 'weekly' }),
      ev('Bins out', 'home', ['rowan'], on(0), { start: '19:00', end: '19:15', repeat: 'fortnightly' }),
      ev('Walkies', 'walk', ['bella', 'rowan'], mon, { start: '07:15', end: '08:00', repeat: 'daily' }),
      ev('Walkies', 'walk', ['bella', 'hazel'], mon, { start: '17:30', end: '18:00', repeat: 'daily' }),
      ev('Bella groomer', 'health', ['bella'], addDays(today, 5), { start: '10:00', end: '11:30' }),
      ev('Dentist', 'health', ['juni', 'hazel'], addDays(today, 3), { start: '15:40', end: '16:10' }),
      ev("Juni's birthday", 'birthday', ['juni'], addDays(today, 12), { repeat: 'yearly' }),
      ev('Seaside', 'trip', ['rowan', 'hazel', 'juni', 'ash'], addDays(today, 26), { endDate: addDays(today, 29) }),
    ],
  };
}
