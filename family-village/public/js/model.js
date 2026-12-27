// The shape of saved data, and the checks both the browser and server apply.
import { isDate, isTime, REPEATS } from './dates.js';

export const KINDS = {
  school: 'School', work: 'Work', sport: 'Sport', swim: 'Swimming', club: 'Club or music',
  food: 'Meal', party: 'Party', birthday: 'Birthday', health: 'Doctor or dentist',
  trip: 'Trip', home: 'Home job', other: 'Something else',
};
export const HAIR = ['short', 'long', 'bun', 'ponytail', 'curly', 'spiky', 'none'];
export const EXTRAS = ['none', 'glasses', 'beard', 'cap', 'bow'];
export const SIZES = ['grownup', 'kid'];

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

/** Apply one change to { members, events }, returning the new state. */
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
  if (type === 'deleteEvent') return { ...state, events: state.events.filter((e) => e.id !== change.id) };
  if (type === 'deleteMember') {
    return {
      members: state.members.filter((m) => m.id !== change.id),
      // Shared events stay for everyone else; theirs alone go with them.
      events: state.events
        .map((e) => ({ ...e, members: e.members.filter((m) => m !== change.id) }))
        .filter((e) => e.members.length),
    };
  }
  throw new Error('Unknown change');
}
