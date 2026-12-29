// Check the entire Pages artifact, including dotfiles, before serving any of it.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { preview } from 'vite';

const html = await readFile('dist/index.html', 'utf8');
const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i);
assert(policy && policy.index < html.indexOf('<script'), 'Missing policy before the application script');
const directives = policy[1].replaceAll('&#39;', "'").split(';').map(rule => rule.trim());
assert.deepEqual(directives.sort(), [
  "default-src 'none'", "script-src 'self'", "style-src 'self'",
  "style-src-attr 'unsafe-hashes' 'sha256-3oFxofzq3N//6J8H86e9ul4WT2OkJrtonB66gn/TLJw='",
  "img-src 'self' data:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'",
].sort(), 'Unexpected production policy');
assert.match(html, /<meta name="referrer" content="no-referrer">/);
assert.match(html, /<meta name="robots" content="noindex">/);
const bundles = [...html.matchAll(/(?:src|href)="\.\/(assets\/index-[\w-]+\.(?:js|css))"/g)].map(m => m[1]);
assert.equal(bundles.filter(file => file.endsWith('.js')).length, 1);
assert.equal(bundles.filter(file => file.endsWith('.css')).length, 1);
const manifest = JSON.parse(await readFile('public/data/manifest.json', 'utf8'));
const data = ['data/starter.json', 'data/manifest.json', 'exhibits/four-muon.json',
  ...manifest.chunks.map(({ file }) => `data/${file}`)];
const files = ['index.html', 'THIRD_PARTY_NOTICES.md', ...data, ...bundles].sort();
const entries = await readdir('dist', { recursive: true, withFileTypes: true });
assert(entries.every(entry => entry.isFile() || entry.isDirectory()), 'Unexpected non-regular artifact');
const actual = entries.filter(entry => entry.isFile())
  .map(entry => relative('dist', join(entry.parentPath, entry.name)).split(sep).join('/')).sort();
assert.deepEqual(actual, files, 'Unexpected or missing site files');

for (const base of ['/particle-replay/', '/']) {
  const server = await preview({ base, preview: { host: '127.0.0.1', port: 0, open: false } });
  try {
    const { address, port } = server.httpServer.address();
    assert.equal(address, '127.0.0.1');
    for (const file of files) {
      const url = new URL(file === 'index.html' ? '' : file, `http://${address}:${port}${base}`);
      const response = await fetch(url, { redirect: 'error' });
      assert.equal(response.status, 200, file);
      const source = data.includes(file) ? `public/${file}` : file === 'THIRD_PARTY_NOTICES.md' ? file : `dist/${file}`;
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(source), file);
    }
    console.log(`CSP and referrer policy verified; ${files.length}/${files.length} reviewed files served byte-identically at ${base}`);
  } finally {
    await server.close();
  }
}
