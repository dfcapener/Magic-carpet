// Family Village home server. No dependencies: `node server.mjs`.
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

const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(here, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

export async function createVillage({ port = 8090, file = join(here, 'data', 'village.json') } = {}) {
  await mkdir(dirname(file), { recursive: true });
  let state = { members: [], events: [] };
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    // A missing file is a new village. A damaged one must never be overwritten.
    if (err.code !== 'ENOENT') throw new Error(`Could not read ${file}: ${err.message}. The last good copy is ${file}.bak`);
  }

  let queue = Promise.resolve();
  const screens = new Set();

  // One change at a time; written to disk before anyone is told it is saved.
  const change = (c) => {
    const run = queue.then(async () => {
      const next = applyChange(state, c);
      const tmp = file + '.tmp';
      await writeFile(tmp, JSON.stringify(next, null, 1));
      await copyFile(file, file + '.bak').catch((e) => { if (e.code !== 'ENOENT') throw e; });
      await rename(tmp, file);
      state = next;
      for (const s of screens) s.write(`data: ${JSON.stringify(state)}\n\n`);
      return state;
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

    if (path === '/api/state' && req.method === 'GET') return json(res, 200, state);

    if (path === '/api/live' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(`retry: 3000\ndata: ${JSON.stringify(state)}\n\n`);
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
  beat.unref();
  server.on('close', () => clearInterval(beat));

  await new Promise((ok, bad) => { server.once('error', bad); server.listen(port, ok); });
  return { server, port: server.address().port, close: () => { server.closeAllConnections(); return new Promise((r) => server.close(r)); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await createVillage({ port: Number(process.env.PORT) || 8090, file: process.env.VILLAGE_FILE });
  console.log(`\nThe village is open!\n  On this computer:  http://localhost:${port}`);
  for (const list of Object.values(networkInterfaces())) {
    for (const n of list) if (n.family === 'IPv4' && !n.internal) console.log(`  Tablet or phone:   http://${n.address}:${port}`);
  }
}
