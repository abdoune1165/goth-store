// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {Downloads, Http} from '@ps5-react/core';

/**
 * Pure-JS URL parser (safe for QuickJS where WHATWG URL may not exist).
 */
export function parseUrl(raw) {
  const value = String(raw ?? '').trim();
  const match = /^(https?):\/\/([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(value);
  if (!match) return null;
  const protocol = match[1].toLowerCase() + ':';
  const authority = match[2];
  if (!authority || /[\s\\<>]/.test(authority)) return null;
  const hostPort = authority.includes('@') ? authority.split('@').pop() : authority;
  let hostname = hostPort;
  let port = '';
  if (hostPort.startsWith('[')) {
    const end = hostPort.indexOf(']');
    if (end === -1) return null;
    hostname = hostPort.slice(0, end + 1);
    if (hostPort[end + 1] === ':') port = hostPort.slice(end + 2);
  } else {
    const colon = hostPort.lastIndexOf(':');
    if (colon !== -1) {
      hostname = hostPort.slice(0, colon);
      port = hostPort.slice(colon + 1);
    }
  }
  hostname = hostname.toLowerCase();
  if (!hostname) return null;
  return {
    href: value,
    protocol,
    origin: `${protocol}//${hostPort.toLowerCase()}`,
    hostname,
    port,
    pathname: match[3] || '/',
    search: match[4] || '',
    hash: match[5] || '',
  };
}

export function extractOrigin(url) {
  return parseUrl(url)?.origin || 'unknown';
}

const HTTP_MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function utcMsFromParts(year, monthIdx, day, hour, minute, second) {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return NaN;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 60) return NaN;
  const m = monthIdx + 1;
  const a = Math.floor((14 - m) / 12);
  const y = year + 4800 - a;
  const mn = m + 12 * a - 3;
  const jdn = day + Math.floor((153 * mn + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  return (((jdn - 2440588) * 86400) + hour * 3600 + minute * 60 + second) * 1000;
}

export function parseHttpDateMs(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return NaN;
  const imf = /^(?:[A-Za-z]{3},\s*)?(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{2}):(\d{2}):(\d{2})\s+(?:GMT|UTC)$/i.exec(s);
  if (imf) {
    const month = HTTP_MONTHS[imf[2].toLowerCase()];
    if (month === undefined) return NaN;
    return utcMsFromParts(Number(imf[3]), month, Number(imf[1]), Number(imf[4]), Number(imf[5]), Number(imf[6]));
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/i.exec(s);
  if (iso) {
    return utcMsFromParts(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), Number(iso[4]), Number(iso[5]), Number(iso[6]));
  }
  return NaN;
}

export function parseRetryAfterMs(headers = {}) {
  const raw = headers['retry-after'] ?? headers['Retry-After'];
  if (!raw) return 0;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 60000);
  const ts = parseHttpDateMs(raw);
  if (Number.isFinite(ts)) return Math.max(0, Math.min(ts - Date.now(), 60000));
  return 0;
}

export function isFatalTransferError(message) {
  const text = String(message ?? '').toLowerCase();
  return /\b(400|401|403|404|405|410|451)\b/.test(text)
    || /sha-?256|checksum|digest|mismatch/.test(text)
    || /html|content-type.*text\/html/.test(text)
    || /no space|enospc|disk full|quota/.test(text)
    || /server changed|invalid url|permission denied|eperm/.test(text);
}

export function computeBackoffMs(attempt, {baseMs = 1500, maxMs = 30000, retryAfterMs = 0, jitterSeed = 0} = {}) {
  if (retryAfterMs > 0) return Math.min(maxMs, retryAfterMs);
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt - 1)));
  // Deterministic mild jitter (0.85..1.15) to avoid thundering herds.
  const frac = ((Math.sin(attempt * 12.9898 + jitterSeed * 78.233) * 43758.5453) % 1 + 1) % 1;
  return Math.round(exp * (0.85 + frac * 0.3));
}

export function createHostHealthTracker({cooldownMs = 45000, failureThreshold = 3} = {}) {
  const stats = new Map();

  function getOrCreate(origin) {
    let entry = stats.get(origin);
    if (!entry) {
      entry = {
        origin,
        successes: 0,
        failures: 0,
        consecutiveFailures: 0,
        avgSpeedBps: 0,
        lastError: '',
        lastSeenAt: 0,
        cooldownUntil: 0,
      };
      stats.set(origin, entry);
    }
    return entry;
  }

  return {
    recordSuccess(origin, speedBps = 0, now = Date.now()) {
      const entry = getOrCreate(origin);
      entry.successes += 1;
      entry.consecutiveFailures = 0;
      entry.cooldownUntil = 0;
      entry.lastError = '';
      entry.lastSeenAt = now;
      if (Number.isFinite(speedBps) && speedBps > 0) {
        entry.avgSpeedBps = entry.avgSpeedBps ? Math.round(entry.avgSpeedBps * 0.6 + speedBps * 0.4) : Math.round(speedBps);
      }
      return {...entry};
    },
    recordFailure(origin, errorMessage = '', now = Date.now()) {
      const entry = getOrCreate(origin);
      entry.failures += 1;
      entry.consecutiveFailures += 1;
      entry.lastError = String(errorMessage).slice(0, 140);
      entry.lastSeenAt = now;
      if (entry.consecutiveFailures >= failureThreshold) {
        entry.cooldownUntil = now + cooldownMs * Math.min(4, entry.consecutiveFailures - failureThreshold + 1);
      }
      return {...entry};
    },
    isCoolingDown(origin, now = Date.now()) {
      const entry = stats.get(origin);
      return Boolean(entry && entry.cooldownUntil > now);
    },
    score(origin, now = Date.now()) {
      const entry = stats.get(origin);
      if (!entry) return 50;
      if (entry.cooldownUntil > now) return -100;
      const total = entry.successes + entry.failures;
      const rate = total > 0 ? (entry.successes / total) * 100 : 50;
      const speedBonus = Math.min(20, entry.avgSpeedBps / (2 * 1024 * 1024));
      return Math.round(rate + speedBonus - entry.consecutiveFailures * 12);
    },
    rankUrls(urls, now = Date.now()) {
      return urls
        .filter(u => typeof u === 'string' && parseUrl(u))
        .map((url, idx) => ({url, idx, score: this.score(extractOrigin(url), now)}))
        .sort((a, b) => (b.score - a.score) || (a.idx - b.idx))
        .map(item => item.url);
    },
    snapshot() {
      return [...stats.values()].map(entry => ({...entry}));
    },
    loadSnapshot(list) {
      if (!Array.isArray(list)) return;
      for (const item of list) {
        if (!item?.origin) continue;
        stats.set(item.origin, {
          origin: String(item.origin),
          successes: Number(item.successes) || 0,
          failures: Number(item.failures) || 0,
          consecutiveFailures: Number(item.consecutiveFailures) || 0,
          avgSpeedBps: Number(item.avgSpeedBps) || 0,
          lastError: String(item.lastError || ''),
          lastSeenAt: Number(item.lastSeenAt) || 0,
          cooldownUntil: 0,
        });
      }
    },
  };
}

export async function probeDownloadUrl(url, {signal, timeoutMs = 12000} = {}) {
  const parsed = parseUrl(url);
  if (!parsed) throw new Error(`Invalid HTTP(S) URL: ${url}`);

  // Use a bounded 1-byte Range GET to probe redirect target, total size, range support, and HTML trap.
  const response = await Http.request(parsed.href, {
    method: 'GET',
    headers: {Range: 'bytes=0-0'},
    signal,
    timeoutMs,
  });

  const headers = response.headers || {};
  const contentType = String(headers['content-type'] || '').toLowerCase();
  const contentRange = String(headers['content-range'] || '');
  const contentLength = Number(headers['content-length'] || 0);
  const etag = String(headers.etag || '');
  const lastModified = String(headers['last-modified'] || '');
  const isHtml = contentType.includes('text/html') || contentType.includes('application/xhtml');

  let totalBytes = null;
  let supportsRanges = false;
  const rangeMatch = /bytes\s+\d+-\d+\/(\d+|\*)/i.exec(contentRange);
  if (response.status === 206 && rangeMatch) {
    supportsRanges = true;
    if (rangeMatch[1] !== '*') totalBytes = Number(rangeMatch[1]);
  } else if (response.status >= 200 && response.status < 300 && contentLength > 0 && !isHtml) {
    totalBytes = contentLength;
    supportsRanges = String(headers['accept-ranges'] || '').toLowerCase().includes('bytes');
  }

  let filename = '';
  const disp = String(headers['content-disposition'] || '');
  const fnStar = /filename\*\s*=\s*(?:UTF-8'')?([^;\r\n]+)/i.exec(disp);
  const fnPlain = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\r\n]+)/i.exec(disp);
  if (fnStar) {
    try { filename = decodeURIComponent(fnStar[1].trim().replace(/^"|"$/g, '')); } catch { filename = fnStar[1].trim(); }
  } else if (fnPlain) {
    filename = (fnPlain[1] || fnPlain[2] || '').trim();
  }
  if (!filename) {
    const finalParsed = parseUrl(response.url || parsed.href);
    const seg = finalParsed ? finalParsed.pathname.split('/').pop() : '';
    if (seg) {
      try { filename = decodeURIComponent(seg); } catch { filename = seg; }
    }
  }

  return {
    ok: response.ok || response.status === 206,
    status: response.status,
    finalUrl: response.url || parsed.href,
    contentType,
    isHtml,
    supportsRanges,
    totalBytes: Number.isSafeInteger(totalBytes) && totalBytes > 0 ? totalBytes : null,
    etag,
    lastModified,
    filename,
    retryAfterMs: parseRetryAfterMs(headers),
  };
}

export function applySpeedLimit(speedLimitMbps) {
  const mbps = Number(speedLimitMbps);
  if (!Number.isFinite(mbps) || mbps <= 0) {
    Downloads.setRateLimit(0);
    return 0;
  }
  // Convert megabits/s to bytes/s.
  const bps = Math.floor((mbps * 1000 * 1000) / 8);
  Downloads.setRateLimit(bps);
  return bps;
}

export function enqueueReliableDownload({url, mirrors = [], destination, storageRoot, expectedBytes, sha256, settings = {}}) {
  const connections = Math.max(1, Math.min(64, Math.floor(Number(settings.maxConnections) || 16)));
  const options = {
    url,
    destination,
    connections,
    adaptive: settings.adaptiveConnections !== false,
    resume: true,
    rejectHtml: true,
    recoverCompleted: true,
    storageRoot,
  };
  if (Array.isArray(mirrors) && mirrors.length > 0) {
    options.mirrors = mirrors.filter(m => m && m !== url && parseUrl(m)).slice(0, 4);
  }
  if (Number.isSafeInteger(expectedBytes) && expectedBytes > 0) {
    options.expectedBytes = expectedBytes;
  }
  if (typeof sha256 === 'string' && /^[0-9a-f]{64}$/i.test(sha256)) {
    options.sha256 = sha256.toLowerCase();
  }
  return Downloads.enqueue(options);
}
