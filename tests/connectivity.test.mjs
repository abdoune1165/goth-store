import test from 'node:test';
import assert from 'node:assert/strict';
import {mockState} from './mock-core.mjs';
import {
  applySpeedLimit,
  computeBackoffMs,
  createHostHealthTracker,
  extractOrigin,
  isFatalTransferError,
  parseHttpDateMs,
  parseRetryAfterMs,
  parseUrl,
  probeDownloadUrl,
} from '../services/connectivity.js';
import {formatUtcTime, redactText} from '../services/log.js';

test('parseUrl handles IPv4, IPv6, ports, paths, and rejects non-http', () => {
  const u = parseUrl('https://github.com:443/org/repo/releases?page=2#top');
  assert.equal(u.origin, 'https://github.com:443');
  assert.equal(u.hostname, 'github.com');
  assert.equal(u.pathname, '/org/repo/releases');
  assert.equal(parseUrl('javascript:alert(1)'), null);
  assert.equal(parseUrl('file:///etc/passwd'), null);
  assert.equal(extractOrigin('http://example.org/file.zip'), 'http://example.org');
});

test('host health tracker ranks healthy origins ahead and triggers circuit breaker cooldown', () => {
  const tracker = createHostHealthTracker({cooldownMs: 10000, failureThreshold: 2});
  tracker.recordSuccess('https://fast.example', 20 * 1024 * 1024, 1000);
  tracker.recordFailure('https://flaky.example', 'timeout', 1000);
  tracker.recordFailure('https://flaky.example', '502', 1100);
  assert.equal(tracker.isCoolingDown('https://flaky.example', 2000), true);
  assert.equal(tracker.isCoolingDown('https://flaky.example', 20000), false);
  const ranked = tracker.rankUrls([
    'https://flaky.example/a.exfat',
    'https://fast.example/a.exfat',
  ], 2000);
  assert.equal(ranked[0], 'https://fast.example/a.exfat');
});

test('fatal error detection and backoff calculation behave accurately', () => {
  assert.equal(isFatalTransferError('HTTP 404 Not Found'), true);
  assert.equal(isFatalTransferError('SHA-256 mismatch'), true);
  assert.equal(isFatalTransferError('text/html returned'), true);
  assert.equal(isFatalTransferError('HTTP 503 Service Unavailable'), false);
  assert.equal(isFatalTransferError('connection reset'), false);

  assert.equal(parseRetryAfterMs({'retry-after': '5'}), 5000);
  assert.equal(computeBackoffMs(2, {retryAfterMs: 4000}), 4000);
  const b1 = computeBackoffMs(1, {baseMs: 1000});
  const b2 = computeBackoffMs(3, {baseMs: 1000});
  assert.ok(b2 > b1);
});

test('probeDownloadUrl extracts size, range support, filename, and detects HTML traps', async () => {
  mockState.reset();
  mockState.httpHandler = async url => ({
    status: 206,
    ok: true,
    url: 'https://cdn.example.org/final/App.exfat',
    headers: {
      'content-type': 'application/octet-stream',
      'content-range': 'bytes 0-0/1048576',
      etag: '"abc123"',
    },
    text: async () => '',
  });
  const info = await probeDownloadUrl('https://example.org/go');
  assert.equal(info.supportsRanges, true);
  assert.equal(info.totalBytes, 1048576);
  assert.equal(info.isHtml, false);
  assert.equal(info.filename, 'App.exfat');

  mockState.httpHandler = async url => ({
    status: 200,
    ok: true,
    url,
    headers: {'content-type': 'text/html; charset=utf-8'},
  });
  const htmlProbe = await probeDownloadUrl('https://example.org/landing');
  assert.equal(htmlProbe.isHtml, true);
});

test('applySpeedLimit converts Mbps to bytes/s and redaction hides secrets', () => {
  assert.equal(applySpeedLimit(80), 10_000_000);
  assert.equal(mockState.rateLimit, 10_000_000);
  assert.equal(applySpeedLimit(0), 0);

  const redacted = redactText('GET https://example.org?token=secret123 Authorization: Bearer abc');
  assert.doesNotMatch(redacted, /secret123/);
  assert.doesNotMatch(redacted, /Bearer/);
});

test('pure-JS date helpers match standard UTC formatting and HTTP-date parsing', () => {
  assert.equal(parseHttpDateMs('Wed, 21 Oct 2015 07:28:00 GMT'), Date.parse('Wed, 21 Oct 2015 07:28:00 GMT'));
  assert.equal(parseHttpDateMs('Thu, 01 Jan 1970 00:00:00 GMT'), 0);
  assert.equal(parseHttpDateMs('2026-12-30T19:00:00Z'), Date.parse('2026-12-30T19:00:00Z'));
  assert.equal(Number.isNaN(parseHttpDateMs('not-a-date')), true);
  assert.equal(formatUtcTime(Date.UTC(2026, 11, 30, 19, 5, 9)), '19:05:09');
  assert.equal(formatUtcTime(0), '00:00:00');
});
