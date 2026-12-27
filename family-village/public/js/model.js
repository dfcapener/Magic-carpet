// The shape of saved data, and the checks both the browser and server apply.
import { addDays, isDate, isTime, localISO, localTime, REPEATS } from './dates.js';

export const KINDS = {
  school: 'School', work: 'Work', sport: 'Sport', swim: 'Swimming', club: 'Club or music',
  food: 'Meal', party: 'Party', birthday: 'Birthday', health: 'Doctor or dentist',
  trip: 'Trip', walk: 'Dog walk', home: 'Home job', other: 'Something else',
};
export const HAIR = ['short', 'long', 'bun', 'ponytail', 'curly', 'spiky', 'none'];
export const EXTRAS = ['none', 'glasses', 'beard', 'cap', 'bow'];
export const SIZES = ['grownup', 'kid', 'dog'];

const id = (s) => typeof s === 'string' && /^[\w-]{1,64}$/.test(s);
const hex = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
const text = (s, max) => (typeof s === 'string' ? s.trim().slice(0, max) : '');
const need = (ok, msg) => { if (!ok) throw new Error(msg); };

export function cleanMember(m) {
  need(m && id(m.id), 'Bad character id');
  const name = text(m.name, 16);
  need(name, 'Give them a name');
  for (const k of ['skin', 'hairColor', 'shirt', 'trousers']) need(hex(m[k]), `Bad colour: ${k}`);
  need(HAIR.includes(m.hair), 'Pick a hairstyle');
  need(EXTRAS.includes(m.extra), 'Pick an extra');
  need(SIZES.includes(m.size), 'Pick a size');
  return {
    id: m.id, name, size: m.size, hair: m.hair, extra: m.extra,
    skin: m.skin, hairColor: m.hairColor, shirt: m.shirt, trousers: m.trousers,
  };
}

export function cleanEvent(e, memberIds) {
  need(e && id(e.id), 'Bad event id');
  const title = text(e.title, 80);
  need(title, 'Give it a name');
  need(Object.hasOwn(KINDS, e.kind), 'Pick an icon');
  need(isDate(e.date), 'Pick a date');
  need(Object.hasOwn(REPEATS, e.repeat), 'Pick how often it repeats');
  const members = [...new Set(Array.isArray(e.members) ? e.members : [])].filter((m) => memberIds.includes(m));
  need(members.length, 'Pick who it is for');
  const start = e.start || null, end = (start && e.end) || null;
  need(!start || isTime(start), 'Check the start time');
  need(!end || isTime(end), 'Check the end time');
  const endDate = e.endDate && e.endDate !== e.date ? e.endDate : null;
  if (endDate) {
    need(isDate(endDate) && endDate > e.date, 'The last day must be after the first');
    need((Date.parse(endDate) - Date.parse(e.date)) / 86400000 <= 366, 'That is longer than a year');
  }
  need(!start || !end || endDate || end > start, 'It ends before it starts');
  const until = (e.repeat !== 'none' && e.until) || null;
  need(!until || (isDate(until) && until >= e.date), 'The repeat stops before it starts');
  const skip = e.repeat === 'none' || !Array.isArray(e.skip) ? [] : [...new Set(e.skip.filter(isDate))].slice(0, 2000);
  return { id: e.id, title, kind: e.kind, members, date: e.date, endDate, start, end, repeat: e.repeat, until, skip, notes: text(e.notes, 500) };
}

// Guess the icon from the name, until someone picks one themselves.
const GUESS = [
  ['walk', /\bwalk(s|ies)?\b/i],
  ['birthday', /birthday|bday/i], ['swim', /swim|pool/i], ['club', /music|piano|guitar|violin|recorder|choir|band|drum|dance|ballet|scout|cub|brownie|rainbow|beaver|club|drama|lego/i],
  ['sport', /football|soccer|rugby|cricket|tennis|gym|run|sport|match|netball|hockey|judo|karate|yoga|golf|cycl|training/i],
  ['health', /doctor|dentist|gp\b|hospital|optician|vaccin|jab|check.?up|vet\b|haircut|groom/i], ['party', /party|wedding|playdate|play ?date|disco|sleepover/i],
  ['trip', /holiday|trip|flight|train|airport|camping|beach|seaside|away|visit/i], ['food', /dinner|lunch|tea\b|breakfast|roast|pizza|bbq|meal|restaurant|cook/i],
  ['home', /bins?\b|clean|boiler|plumber|delivery|garden|laundry|hoover|shopping|chore/i], ['school', /school|nursery|homework|inset|parents.? evening|assembly|class|exam|pe kit/i], ['work', /work|office|meeting|shift|call\b/i],
];
export const guessKind = (title) => GUESS.find(([, re]) => re.test(title))?.[0] || 'other';

/** A calendar published elsewhere, such as an iCloud public link. */
export function cleanFeed(f, memberIds, old) {
  need(f && id(f.id), 'Bad calendar id');
  const name = text(f.name, 40);
  need(name, 'Give the calendar a name');
  // Screens never see saved links, so an edit may leave the link out.
  const url = text(f.url, 2000).replace(/^webcals?:/i, 'https:') || old?.url || '';
  let host = '';
  try { const u = new URL(url); if (u.protocol === 'https:' && !u.username) host = u.hostname; } catch { /* reported below */ }
  need(host, 'Paste the calendar link. It starts with webcal:// or https://');
  need(/\.[a-z][a-z0-9-]*$/i.test(host) && !/\.(local|localhost|internal|lan|home|arpa)$/i.test(host), 'That link needs to be on the internet');
  return { id: f.id, name, url, members: (Array.isArray(f.members) ? f.members : []).filter((x) => memberIds.includes(x)) };
}

/**
 * Turn one imported entry into an event. Timed entries arrive as exact moments
 * and become local time here, on the screen, whose clock is the family's.
 * It goes to whoever the title names, or else to the calendar's usual people.
 */
export function placeImported(raw, feed, members) {
  let { date, endDate, start, end } = raw;
  if (raw.from) {
    const a = new Date(raw.from), b = new Date(raw.to);
    date = localISO(a); start = localTime(a); endDate = localISO(b); end = localTime(b);
  }
  if (start && end === '00:00' && endDate > date) { endDate = addDays(endDate, -1); end = '23:59'; } // ends at midnight
  if (endDate === date) endDate = null;
  if (start === end && !endDate) end = null;
  const named = members.filter((m) => new RegExp(`(^|[^\\p{L}\\p{N}])${m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu').test(raw.title)).map((m) => m.id);
  const usual = feed.members.filter((x) => members.some((m) => m.id === x));
  return {
    id: raw.id, title: raw.title, notes: raw.notes, kind: guessKind(raw.title), from: feed.name,
    members: named.length ? named : usual.length ? usual : members.map((m) => m.id),
    date, endDate, start: start || null, end: end || null, repeat: 'none', until: null, skip: [],
  };
}

/** Apply one change to { members, events, feeds }, returning the new state. */
export function applyChange(state, change) {
  const { type } = change || {};
  if (type === 'saveMember' || type === 'saveEvent') {
    const key = type === 'saveMember' ? 'members' : 'events';
    const item = type === 'saveMember' ? cleanMember(change.item) : cleanEvent(change.item, state.members.map((m) => m.id));
    const list = state[key].slice();
    const at = list.findIndex((x) => x.id === item.id);
    if (at >= 0) list[at] = item; else list.push(item);
    need(state[key].length < (key === 'members' ? 12 : 5000) || at >= 0, key === 'members' ? 'The village is full (12)' : 'Too many events');
    return { ...state, [key]: list };
  }
  if (type === 'skipEvent') {
    need(isDate(change.date), 'Bad date');
    return { ...state, events: state.events.map((e) => (e.id === change.id ? { ...e, skip: [...new Set([...(e.skip || []), change.date])] } : e)) };
  }
  if (type === 'saveFeed') {
    const feeds = state.feeds || [], old = feeds.find((f) => f.id === change.item?.id);
    need(old || feeds.length < 8, 'That is plenty of calendars (8)');
    const feed = cleanFeed(change.item, state.members.map((x) => x.id), old);
    return { ...state, feeds: old ? feeds.map((f) => (f === old ? feed : f)) : [...feeds, feed] };
  }
  if (type === 'deleteFeed') return { ...state, feeds: (state.feeds || []).filter((f) => f.id !== change.id) };
  if (type === 'deleteEvent') return { ...state, events: state.events.filter((e) => e.id !== change.id) };
  if (type === 'deleteMember') {
    return {
      ...state,
      members: state.members.filter((m) => m.id !== change.id),
      feeds: (state.feeds || []).map((f) => ({ ...f, members: f.members.filter((m) => m !== change.id) })),
      // Shared events stay for everyone else; theirs alone go with them.
      events: state.events
        .map((e) => ({ ...e, members: e.members.filter((m) => m !== change.id) }))
        .filter((e) => e.members.length),
    };
  }
  throw new Error('Unknown change');
}
