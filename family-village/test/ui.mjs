// Drives the real app in a browser: moves a family in, adds events, and checks
// a second screen follows along. Usage: node test/ui.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createVillage } from '../server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const file = join(await mkdtemp(join(tmpdir(), 'village-')), 'v.json');
let v = await createVillage({ port: 0, file });
const port = v.port, url = `http://localhost:${port}/?at=2026-06-10T16:35`;
const browser = await chromium.launch();
const errors = [];
const open = async (viewport) => {
  const p = await browser.newPage({ viewport });
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url);
  return p;
};
try {
  const tablet = await open({ width: 1280, height: 800 }), phone = await open({ width: 390, height: 844 });

  await tablet.click('#first-person');
  await tablet.click('#form .end .go');
  await tablet.getByText('Give them a name').waitFor(); // refused, form still open
  await tablet.fill('#who-name', '<b>Fern</b>');
  await tablet.click('#form .end .go');
  await phone.click('#dock .new');
  await phone.fill('#who-name', 'Moss');
  await phone.getByRole('button', { name: 'Kid', exact: true }).click();
  await phone.click('#form .end .go');
  await tablet.locator('#dock strong', { hasText: 'Moss' }).waitFor();
  assert.equal(await tablet.locator('#dock strong').first().textContent(), '<b>Fern</b>');

  // Happening now: the villager should set off for the pitch.
  await phone.click('#add-event');
  await phone.fill('#ev-title', 'Football');
  assert.equal(await phone.getByRole('button', { name: 'Sport' }).getAttribute('aria-pressed'), 'true');
  await phone.click('#form .pick button:has-text("Moss")');
  await phone.fill('#ev-start', '16:30');
  await phone.locator('#ev-start').dispatchEvent('change');
  assert.equal(await phone.inputValue('#ev-end'), '17:30');
  await phone.selectOption('#ev-repeat', 'weekly');
  await phone.click('#form .end .go');
  await tablet.locator('#dock small', { hasText: 'Now: Football' }).waitFor();
  await tablet.waitForFunction(() => { const p = window.__village.world.people[1]; return p.spot === 'sport' && p.arrived && !p.path.length; }, null, { timeout: 25000 });

  // Tap the villager in the world itself.
  await tablet.locator('.tag', { hasText: 'Moss' }).click({ force: true });
  await tablet.locator('#panel-title', { hasText: 'Moss' }).waitFor();
  assert.equal(await tablet.locator('.week .ev').count(), 1);
  await tablet.click('[aria-label="Next week"]');
  await tablet.click('.week .ev');
  await tablet.click('text=Skip this one');
  await tablet.click('text=Skip 17 June?');
  await tablet.waitForFunction(() => !document.querySelector('.week .ev'));
  await tablet.click('[aria-label="Next week"]');
  assert.equal(await tablet.locator('.week .ev').count(), 1);
  await tablet.click('#panel .seg >> text=Month');
  assert.equal(await tablet.locator('.month .dots canvas').count(), 3);

  // Server goes away: say so, keep the calendar, then recover.
  await v.close();
  await tablet.locator('#offline').waitFor({ state: 'attached' });
  await tablet.waitForFunction(() => !document.querySelector('#offline').hidden);
  assert.equal(await phone.locator('#dock strong').count(), 2);
  await phone.click('#add-event');
  await phone.fill('#ev-title', 'Lost?');
  await phone.click('#form .pick button:has-text("Moss")');
  await phone.click('#form .end .go');
  await phone.getByText("Can't reach the village server, so").waitFor();
  v = await createVillage({ port, file });
  await tablet.waitForFunction(() => document.querySelector('#offline').hidden, null, { timeout: 15000 });
  await phone.click('#form .end .go');
  await tablet.waitForFunction(() => window.__village.store.state.events.length === 2);

  // Nothing should spill sideways on any screen.
  for (const p of [tablet, phone]) assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log('PASS');
} finally {
  await browser.close();
  await v.close();
}
