import test from 'node:test';
import assert from 'node:assert/strict';
import {makeImmediateTask, mockState} from './mock-core.mjs';
import {createPipeline} from '../services/installer.js';

function makeSettings(overrides = {}) {
  return {
    singleStorageMode: true,
    autoDeleteArchiveAfterExtract: true,
    autoDeletePkgAfterInstall: true,
    pauseDownloadsDuringExtract: true,
    maxConnections: 8,
    adaptiveConnections: true,
    maxRetries: 2,
    speedLimitMbps: 0,
    ledEnabled: true,
    ...overrides,
  };
}

async function waitFor(predicate, timeoutMs = 1500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await new Promise(r => setTimeout(r, 15));
  }
  throw new Error('Timed out waiting for pipeline state.');
}

test('pipeline installs .exfat directly to homebrew/ without extra copy or cleanup', async () => {
  mockState.reset();
  let dlOpts = null;
  mockState.downloadHandler = opts => {
    dlOpts = opts;
    return makeImmediateTask({state: 'completed'});
  };
  const pipeline = createPipeline({store: null, logger: null, getSettings: () => makeSettings()});
  const job = pipeline.enqueue({
    title: 'DirectImage',
    url: 'https://example.org/DirectImage.exfat',
    filename: 'DirectImage.exfat',
    format: 'exfat',
    sizeBytes: 1024 * 1024,
    storageRoot: '/data',
  });
  await waitFor(() => pipeline.getJobs().find(j => j.id === job.id)?.state === 'completed');
  assert.equal(dlOpts.destination, '/data/homebrew/DirectImage.exfat');
  assert.equal(dlOpts.rejectHtml, true);
  assert.equal(dlOpts.recoverCompleted, true);
  assert.equal(mockState.removedAsync.length, 0);
  pipeline.dispose();
});

test('pipeline extracts archives into hidden .installing folder, promotes atomically, and deletes source', async () => {
  mockState.reset();
  mockState.downloadHandler = opts => {
    mockState.files.set(opts.destination, 'zipbytes');
    return makeImmediateTask({state: 'completed'});
  };
  mockState.extractHandler = opts => {
    mockState.dirs.add(opts.destination);
    return makeImmediateTask({state: 'completed'});
  };
  const pipeline = createPipeline({store: null, logger: null, getSettings: () => makeSettings()});
  const job = pipeline.enqueue({
    title: 'ArchiveApp',
    url: 'https://example.org/ArchiveApp.zip',
    filename: 'ArchiveApp.zip',
    format: 'zip',
    sizeBytes: 1024 * 1024,
    storageRoot: '/data',
  });
  await waitFor(() => pipeline.getJobs().find(j => j.id === job.id)?.state === 'completed');
  assert.ok(mockState.renamed.some(([from, to]) => from === '/data/homebrew/.ArchiveApp.installing' && to === '/data/homebrew/ArchiveApp'));
  assert.ok(mockState.removedAsync.some(r => r.path === '/data/downloads/archives/ArchiveApp.zip' && r.opts?.background === true));
  pipeline.dispose();
});

test('pipeline installs PKG and auto-deletes installer file when single-storage mode is on', async () => {
  mockState.reset();
  let pkgPath = '';
  mockState.downloadHandler = opts => {
    mockState.files.set(opts.destination, 'pkgbytes');
    return makeImmediateTask({state: 'completed'});
  };
  mockState.pkgHandler = opts => {
    pkgPath = opts.path;
    return makeImmediateTask({state: 'completed', status: 'playable'});
  };
  const pipeline = createPipeline({store: null, logger: null, getSettings: () => makeSettings()});
  const job = pipeline.enqueue({
    title: 'PkgApp',
    url: 'https://example.org/PkgApp.pkg',
    filename: 'PkgApp.pkg',
    format: 'pkg',
    sizeBytes: 1024 * 1024,
    storageRoot: '/data',
  });
  await waitFor(() => pipeline.getJobs().find(j => j.id === job.id)?.state === 'completed');
  assert.equal(pkgPath, '/data/downloads/packages/PkgApp.pkg');
  assert.ok(mockState.removedAsync.some(r => r.path === '/data/downloads/packages/PkgApp.pkg'));
  pipeline.dispose();
});

test('pipeline blocks download before transfer when probe detects HTML trap', async () => {
  mockState.reset();
  mockState.httpHandler = async url => ({
    status: 200,
    ok: true,
    url,
    headers: {'content-type': 'text/html'},
  });
  let downloadCalled = false;
  mockState.downloadHandler = () => {
    downloadCalled = true;
    return makeImmediateTask({state: 'completed'});
  };
  const pipeline = createPipeline({store: null, logger: null, getSettings: () => makeSettings({maxRetries: 0})});
  const job = pipeline.enqueue({
    title: 'HtmlTrap',
    url: 'https://example.org/fake.exfat',
    filename: 'fake.exfat',
    format: 'exfat',
    storageRoot: '/data',
  });
  await waitFor(() => pipeline.getJobs().find(j => j.id === job.id)?.state === 'failed');
  assert.equal(downloadCalled, false);
  pipeline.dispose();
});

test('pipeline retries transient failure and switches to mirror', async () => {
  mockState.reset();
  const triedUrls = [];
  mockState.downloadHandler = opts => {
    triedUrls.push(opts.url);
    if (triedUrls.length === 1) {
      return makeImmediateTask({}, {rejectWith: new Error('HTTP 503 Service Unavailable')});
    }
    return makeImmediateTask({state: 'completed'});
  };
  const pipeline = createPipeline({store: null, logger: null, getSettings: () => makeSettings({maxRetries: 2})});
  const job = pipeline.enqueue({
    title: 'MirrorFallback',
    url: 'https://primary.example/file.exfat',
    mirrors: ['https://backup.example/file.exfat'],
    filename: 'file.exfat',
    format: 'exfat',
    sizeBytes: 1024,
    storageRoot: '/data',
  });
  await waitFor(() => pipeline.getJobs().find(j => j.id === job.id)?.state === 'completed', 4000);
  assert.equal(triedUrls.length, 2);
  assert.notEqual(triedUrls[0], triedUrls[1]);
  pipeline.dispose();
});

test('pipeline serializes jobs so downloads never run concurrently with extraction', async () => {
  mockState.reset();
  let concurrent = 0;
  let maxConcurrent = 0;
  mockState.downloadHandler = opts => {
    concurrent += 1;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    mockState.files.set(opts.destination, 'zipdata');
    const task = makeImmediateTask({state: 'completed'});
    task.done.finally(() => { concurrent -= 1; });
    return task;
  };
  mockState.extractHandler = opts => {
    concurrent += 1;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    mockState.dirs.add(opts.destination);
    const task = makeImmediateTask({state: 'completed'});
    task.done.finally(() => { concurrent -= 1; });
    return task;
  };
  const pipeline = createPipeline({store: null, logger: null, getSettings: () => makeSettings()});
  const j1 = pipeline.enqueue({
    title: 'FirstZip',
    url: 'https://example.org/First.zip',
    filename: 'First.zip',
    format: 'zip',
    storageRoot: '/data',
  });
  const j2 = pipeline.enqueue({
    title: 'SecondImg',
    url: 'https://example.org/Second.exfat',
    filename: 'Second.exfat',
    format: 'exfat',
    storageRoot: '/data',
  });
  await waitFor(() => {
    const jobs = pipeline.getJobs();
    return jobs.find(j => j.id === j1.id)?.state === 'completed'
      && jobs.find(j => j.id === j2.id)?.state === 'completed';
  }, 3000);
  assert.equal(maxConcurrent, 1);
  pipeline.dispose();
});

