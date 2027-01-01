import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {FileSystem, mockState} from './mock-core.mjs';
import {createStore, readJsonSafe, writeJsonAtomic} from '../services/persistence.js';
import {validateFeedDocument} from '../services/feeds.js';

test('atomic store saves, loads, and recovers from corrupted JSON', () => {
  mockState.reset();
  const store = createStore('/download0/dbtest');
  store.save('settings.json', {singleStorageMode: true, maxConnections: 16});
  assert.deepEqual(store.load('settings.json', {}), {singleStorageMode: true, maxConnections: 16});
  assert.ok(mockState.renamed.some(([from, to]) => from.endsWith('.tmp') && to.endsWith('settings.json')));

  mockState.files.set('/download0/dbtest/broken.json', '{not valid json');
  assert.deepEqual(readJsonSafe('/download0/dbtest/broken.json', {ok: true}), {ok: true});

  writeJsonAtomic('/download0/dbtest/nested/item.json', {a: 1});
  assert.deepEqual(readJsonSafe('/download0/dbtest/nested/item.json', null), {a: 1});

  // Simulate EPERM/read-only /download0 at startup: store must still work in memory.
  const origMkdir = FileSystem.mkdir;
  const origWrite = FileSystem.writeFile;
  FileSystem.mkdir = () => { throw new Error('EPERM'); };
  FileSystem.writeFile = () => { throw new Error('EPERM'); };
  try {
    const roStore = createStore('/download0/readonly');
    assert.equal(roStore.writable, false);
    assert.equal(roStore.save('settings.json', {accentId: 'rose'}), false);
    assert.deepEqual(roStore.load('settings.json', {}), {accentId: 'rose'});
  } finally {
    FileSystem.mkdir = origMkdir;
    FileSystem.writeFile = origWrite;
  }
});

test('starter-catalog.json is valid and contains only safe open-source entries', () => {
  const raw = fs.readFileSync(new URL('../data/starter-catalog.json', import.meta.url), 'utf8');
  const doc = JSON.parse(raw);
  const validated = validateFeedDocument(doc, 'starter');
  assert.ok(validated.items.length >= 200, `expected >= 200 items, got ${validated.items.length}`);
  const allowedLicense = /^(GPL-2\.0|GPL-3\.0|AGPL|LGPL|MIT|BSD|Apache|ISC|MPL)/i;
  for (const item of validated.items) {
    assert.match(item.license, allowedLicense, `${item.title} unexpected license: ${item.license}`);
    assert.ok(item.repoUrl.startsWith('https://github.com/'), `${item.title} repoUrl`);
    for (const rel of item.releases) {
      assert.ok(rel.url.startsWith('https://github.com/'), `${item.title} release url`);
      assert.doesNotMatch(rel.url, /pspkg/i);
    }
  }
});

test('services, index, and UI avoid QuickJS-unsupported globals and disabled intrinsics', () => {
  const files = ['../index.jsx'];
  for (const relDir of ['../services', '../ui', '../ui/screens']) {
    const dirUrl = new URL(relDir, import.meta.url);
    for (const name of fs.readdirSync(dirUrl)) {
      if (!name.endsWith('.js') && !name.endsWith('.jsx')) continue;
      if (name === 'companion.js') continue; // Contains browser HTML template.
      files.push(`${relDir}/${name}`);
    }
  }
  for (const relPath of files) {
    const src = fs.readFileSync(new URL(relPath, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\bnew URL\(/, `${relPath} should use pure-JS parseUrl`);
    assert.doesNotMatch(src, /\bnew Date\b/, `${relPath} must not construct Date (ER_JS_INTRINSIC_DATE disabled)`);
    assert.doesNotMatch(src, /\bDate\.(?!now\b)/, `${relPath} must only use Date.now() on PS5`);
    assert.doesNotMatch(src, /\b(Proxy|WeakRef|FinalizationRegistry|BigInt|TextEncoder|TextDecoder|ArrayBuffer|SharedArrayBuffer|DataView|Uint8Array|Int32Array|Intl|structuredClone)\b/, `${relPath} uses disabled QuickJS intrinsic/global`);
    assert.doesNotMatch(src, /\bpspkg\b/i, `${relPath} must not reference pspkg`);
  }
});
