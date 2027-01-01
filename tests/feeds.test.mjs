import test from 'node:test';
import assert from 'node:assert/strict';
import {mockState} from './mock-core.mjs';
import {fetchFeedWithMirrors, mergeCatalogItems, validateFeedDocument} from '../services/feeds.js';

test('validateFeedDocument supports items and FEEDS.md games schemas and rejects bad input', () => {
  const valid = validateFeedDocument({
    version: 1,
    name: 'Open Brew',
    mirrors: ['https://mirror1.example/feed.json', 'javascript:bad()'],
    games: [
      {
        id: 'tool-1',
        title: 'Homebrew Tool',
        releases: [{url: 'https://example.org/tool.exfat', sizeBytes: 4096}],
      },
      {
        id: 'missing-url',
        title: 'Skip Me',
        releases: [{url: 'ftp://invalid'}],
      },
    ],
  }, 'https://primary.example/feed.json');
  assert.equal(valid.items.length, 1);
  assert.equal(valid.mirrors.length, 1);
  assert.equal(valid.items[0].releases[0].format, 'exfat');

  assert.throws(() => validateFeedDocument({version: 2, items: []}));
  assert.throws(() => validateFeedDocument({version: 1, items: []}));
});

test('fetchFeedWithMirrors fails over to mirror when primary errors', async () => {
  mockState.reset();
  mockState.httpHandler = async url => {
    if (url.includes('down.example')) {
      return {status: 503, ok: false, url, headers: {}, text: async () => ''};
    }
    return {
      status: 200,
      ok: true,
      url,
      headers: {'content-type': 'application/json'},
      text: async () => JSON.stringify({
        version: 1,
        name: 'Mirror Feed',
        items: [{id: 'demo', title: 'Demo Brew', releases: [{url: 'https://cdn.example/demo.elf'}]}],
      }),
    };
  };
  const result = await fetchFeedWithMirrors({
    url: 'https://down.example/feed.json',
    mirrors: ['https://up.example/feed.json'],
  });
  assert.equal(result.ok, true);
  assert.equal(result.usedUrl, 'https://up.example/feed.json');
  assert.equal(result.feed.items[0].title, 'Demo Brew');
});

test('mergeCatalogItems appends new release URLs without duplicating entries', () => {
  const starter = [{id: 'app1', title: 'App 1', releases: [{url: 'https://a.example/1.elf'}]}];
  const feeds = [{items: [
    {id: 'app1', title: 'App 1', releases: [{url: 'https://a.example/1.elf'}, {url: 'https://b.example/1.zip'}]},
    {id: 'app2', title: 'App 2', releases: [{url: 'https://b.example/2.exfat'}]},
  ]}];
  const merged = mergeCatalogItems(starter, feeds);
  assert.equal(merged.length, 2);
  assert.equal(merged.find(i => i.id === 'app1').releases.length, 2);
});
