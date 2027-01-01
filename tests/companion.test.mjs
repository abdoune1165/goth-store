import test from 'node:test';
import assert from 'node:assert/strict';
import {mockState} from './mock-core.mjs';
import {buildCompanionHtml, createCompanionController, validatePin} from '../services/companion.js';

test('validatePin enforces 6 digits and rejects trivial patterns', () => {
  assert.equal(validatePin('12345').ok, false);
  assert.equal(validatePin('111111').ok, false);
  assert.equal(validatePin('123456').ok, false);
  assert.equal(validatePin('654321').ok, false);
  assert.equal(validatePin('482915').ok, true);
});

test('companion HTML uses XSS escaping and delegated data-op buttons (no inline onclick)', () => {
  const html = buildCompanionHtml();
  assert.match(html, /X-JBH/);
  assert.match(html, /data-op=/);
  assert.doesNotMatch(html, /onclick="act/);
});

test('companion controller handles state, queue, and rejects non-http URLs', async () => {
  mockState.reset();
  const queued = [];
  const controller = createCompanionController({
    getState: () => ({jobs: queued, drives: []}),
    onQueueUrl: spec => {
      const job = {id: 'job_1', title: spec.url, ...spec};
      queued.push(job);
      return job;
    },
    onJobAction: () => {},
    onAddFeed: () => true,
    onCleanup: () => ({removed: 2}),
  });
  const started = controller.start({pin: '482915', port: 34277});
  assert.equal(started.ok, true);

  mockState.serverRequests.push({id: 1, method: 'POST', path: '/api/queue', body: JSON.stringify({url: 'javascript:alert(1)'})});
  mockState.serverRequests.push({id: 2, method: 'POST', path: '/api/queue', body: JSON.stringify({url: 'https://example.org/app.exfat'})});
  mockState.serverRequests.push({id: 3, method: 'POST', path: '/api/cleanup', body: '{}'});
  await new Promise(r => setTimeout(r, 250));
  controller.stop();

  const bad = mockState.serverResponses.find(r => r.id === 1);
  const ok = mockState.serverResponses.find(r => r.id === 2);
  const clean = mockState.serverResponses.find(r => r.id === 3);
  assert.equal(bad.status, 400);
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(clean.body).removed, 2);
});
