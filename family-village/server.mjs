// Family Village home server: `node server.mjs`.
// Serves the page, keeps the calendar in data/village.json, and tells every
// open screen the moment something changes.
//
// There is no login. Run it on your home network and don't expose it to the
// internet.
import http from 'node:http';
import { readFile, writeFile, rename, mkdir, copyFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyChange } from './public/js/model.js';
import { download, readCalendar } from './feeds.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(here, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

export async function createVillage({ port = 8090, file = join(here, 'data', 'village.json'), getFeed = download, feedMinutes = 10, now = Date.now } = {}) {
  await mkdir(dirname(file), { recursive: true });
  let state = { members: [], events: [] };
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    // A missing file is a new village. A damaged one must never be overwritten.
    if (err.code !== 'ENOENT') throw new Error(`Could not read ${file}: ${err.message}. The last good copy is ${file}.bak`);
  }

  state.feeds ||= [];

  // Connected calendars: the last good copy of each, kept across restarts.
  const cacheFile = file.replace(/(\.json)?$/, '.feeds.json');
  let cache = {};
  try { cache = JSON.parse(await readFile(cacheFile, 'utf8')); } catch { /* it will be fetched again */ }

  // What screens are told. Calendar links are secrets, so they stay here.
  const shared = () => ({
    members: state.members,
    events: state.events,
    feeds: state.feeds.map(({ url, ...f }) => ({ ...f, error: cache[f.id]?.error || null, checked: cache[f.id]?.checked || null })),
    imported: state.feeds.flatMap((f) => (cache[f.id]?.items || []).map((i) => ({ ...i, feed: f.id }))),
  });
  const broadcast = () => { const msg = `data: ${JSON.stringify(shared())}\n\n`; for (const s of screens) s.write(msg); };

  const refreshFeeds = async () => {
    const before = JSON.stringify(cache);
    await Promise.all(state.feeds.map(async (f) => {
      let next;
      try { next = { items: readCalendar(await getFeed(f.url), now()), error: null, checked: Date.now() }; } catch (err) {
        console.error(`Could not update ${f.name}: ${err.message}`);
        next = { items: [], checked: null, ...cache[f.id], error: err.message };
      }
      // Skip the result if the link was changed or removed while we waited.
      if (state.feeds.some((x) => x.id === f.id && x.url === f.url)) cache[f.id] = next;
    }));
    for (const id of Object.keys(cache)) if (!state.feeds.some((f) => f.id === id)) delete cache[id];
    if (JSON.stringify(cache) === before) return;
    broadcast();
    await saveCache();
  };
  const saveCache = () => writeFile(cacheFile, JSON.stringify(cache)).catch((e) => console.error('Could not keep a copy of the calendars:', e.message));

  let queue = Promise.resolve();
  const screens = new Set();

  // One change at a time; written to disk before anyone is told it is saved.
  const change = (c) => {
    const run = queue.then(async () => {
      const next = applyChange(state, c);
      // Try a new link before saving it, so a bad one is reported straight away.
      let fetched = null;
      if (c.type === 'saveFeed') {
        const feed = next.feeds.find((f) => f.id === c.item.id);
        if (feed.url !== state.feeds.find((f) => f.id === feed.id)?.url) fetched = [feed.id, { items: readCalendar(await getFeed(feed.url), now()), error: null, checked: Date.now() }];
      }
      const tmp = file + '.tmp';
      await writeFile(tmp, JSON.stringify(next, null, 1));
      await copyFile(file, file + '.bak').catch((e) => { if (e.code !== 'ENOENT') throw e; });
      await rename(tmp, file);
      state = next;
      if (fetched) cache[fetched[0]] = fetched[1];
      if (c.type === 'deleteFeed') delete cache[c.id];
      if (fetched || c.type === 'deleteFeed') await saveCache();
      broadcast();
      return shared();
    });
    queue = run.catch(() => {});
    return run;
  };

  const json = (res, code, body) => {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return json(res, 400, { error: 'Bad address' }); }

    if (path === '/api/state' && req.method === 'GET') return json(res, 200, shared());

    if (path === '/api/live' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(`retry: 3000\ndata: ${JSON.stringify(shared())}\n\n`);
      screens.add(res);
      req.on('close', () => screens.delete(res));
      return;
    }

    if (path === '/api/change' && req.method === 'POST') {
      // Requiring JSON makes browsers block other websites from posting here.
      if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'Send JSON' });
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        if ((size += chunk.length) > 200000) { json(res, 413, { error: 'Too big' }); return req.destroy(); }
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return json(res, 400, { error: 'Bad JSON' }); }
      try { return json(res, 200, await change(body)); } catch (err) {
        if (err.code) console.error('Could not save:', err);
        return json(res, err.code ? 500 : 400, { error: err.code ? 'The server could not save that' : err.message });
      }
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Not allowed' });
    const target = normalize(join(PUBLIC, path.endsWith('/') ? path + 'index.html' : path));
    if (!target.startsWith(PUBLIC + sep)) return json(res, 403, { error: 'No' });
    try {
      const body = await readFile(target);
      res.writeHead(200, { 'content-type': TYPES[extname(target)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(body);
    } catch { json(res, 404, { error: 'Not found' }); }
  });

  // Keeps idle connections open and clears out screens that have gone away.
  const beat = setInterval(() => { for (const s of screens) s.write(': hi\n\n'); }, 25000);
  const poll = setInterval(refreshFeeds, feedMinutes * 60000);
  beat.unref(); poll.unref();
  server.on('close', () => { clearInterval(beat); clearInterval(poll); });

  await new Promise((ok, bad) => { server.once('error', bad); server.listen(port, ok); });
  refreshFeeds();
  return { server, refreshFeeds, port: server.address().port, close: () => { server.closeAllConnections(); return new Promise((r) => server.close(r)); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await createVillage({ port: Number(process.env.PORT) || 8090, file: process.env.VILLAGE_FILE });
  console.log(`\nThe village is open!\n  On this computer:  http://localhost:${port}`);
  for (const list of Object.values(networkInterfaces())) {
    for (const n of list) if (n.family === 'IPv4' && !n.internal) console.log(`  Tablet or phone:   http://${n.address}:${port}`);
  }
}
