# Family Village

A family calendar for a wall tablet that looks like a cosy pixel-art game.
Everyone in the family is a character in a small village. Tap someone to see
their calendar.

The village follows the calendar. People set off 20 minutes early and go to the
right place: school, the football pitch, the pond, the picnic table, the bus
stop for work and trips. Birthdays bring a party hat. It gets dark when it does
outside, the seasons change, and everyone sleeps by the campfire at night.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer on a computer that stays on,
such as a Raspberry Pi, a NAS or an old laptop. There is nothing to install.

```sh
cd family-village
npm start
```

It prints two addresses. Open the "Tablet or phone" one on any device on the
same wifi. Every screen shares one calendar and updates straight away.

**Keep it on your home network.** There is no login, so anyone who can reach the
address can read and change the calendar. Don't forward a port to it.

### On the tablet

1. Open the address, then use the browser's "Add to Home Screen" so it runs
   full screen.
2. Turn off auto-lock. The page can only keep the screen awake by itself over
   https, which a home address normally isn't.
3. Optional: lock the tablet to the app (Guided Access on iPad, app pinning on
   Android).

An open calendar closes after two minutes untouched, back to the village.

## Good to know

- Everything is saved in `data/village.json`, with the previous save beside it as
  `village.json.bak`. Copy that folder to back it up. Git ignores it.
- Settings: `PORT=3000 npm start` changes the port, and `VILLAGE_FILE=/path/x.json`
  moves the data.
- Add `?at=2026-12-24T21:30` to the address to see the village at another moment.
- Daylight and seasons assume the UK.

## Test

```sh
npm test          # calendar maths and the server
npm run test:ui   # the whole app in a browser (needs Playwright)
```

## How it's put together

| File | Does |
|---|---|
| `server.mjs` | Serves the page, saves the calendar, tells every screen about changes |
| `public/js/dates.js` | Repeats, multi-day events, what's on now and next |
| `public/js/model.js` | What a valid person or event looks like |
| `public/js/store.js` | Talks to the server |
| `public/js/people.js` | Draws characters and icons |
| `public/js/scenery.js` | Draws the ground, buildings, trees and animals |
| `public/js/world.js` | Map layout, walking, day and night |
| `public/js/ui.js`, `main.js` | Calendars, forms, clock and bottom bar |

All art is drawn in code. The font is Jersey 15 (SIL Open Font License, in
`public/fonts`). The idea of a village that acts out the calendar owes a lot to
[ha-wall-panel](https://github.com/dervish666/ha-wall-panel); no code or art
from it is used here.
