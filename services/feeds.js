// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {FileSystem, Http} from '@ps5-react/core';
import {LIMITS, STARTER_CATALOG_PATH} from './constants.js';
import {parseUrl} from './connectivity.js';
import {detectFormat} from './storage.js';

function cleanStr(value, maxLen = 240) {
  return String(value ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, maxLen);
}

function safeHttpUrl(raw) {
  const parsed = parseUrl(raw);
  return parsed ? parsed.href : '';
}

function normalizeRelease(raw, itemId) {
  if (!raw || typeof raw !== 'object') return null;
  const url = safeHttpUrl(raw.url);
  if (!url) return null;
  const mirrors = Array.isArray(raw.mirrors)
    ? [...new Set(raw.mirrors.map(safeHttpUrl).filter(m => m && m !== url))].slice(0, LIMITS.maxSourceMirrors)
    : [];
  const rawName = raw.filename || parseUrl(url)?.pathname.split('/').pop() || `${itemId || 'item'}.bin`;
  const filename = cleanStr(rawName, 180) || 'artifact.bin';
  const format = detectFormat(filename, raw.format);
  const sizeBytes = Number.isSafeInteger(Number(raw.sizeBytes)) && Number(raw.sizeBytes) > 0 ? Number(raw.sizeBytes) : 0;
  const sha256 = typeof raw.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(raw.sha256.trim())
    ? raw.sha256.trim().toLowerCase()
    : '';
  return {
    url,
    mirrors,
    filename,
    format,
    sizeBytes,
    sha256,
    version: cleanStr(raw.version, 40) || 'latest',
    publishedAt: cleanStr(raw.publishedAt, 32),
    provider: cleanStr(raw.provider, 64) || (parseUrl(url)?.hostname || 'direct'),
    label: cleanStr(raw.label, 80) || format.toUpperCase(),
    archivePassword: typeof raw.archivePassword === 'string' ? raw.archivePassword.slice(0, 256) : '',
  };
}

/**
 * Validates either DirectBrew's `items` format or the open FEEDS.md `games` schema.
 */
export function validateFeedDocument(doc, sourceUrl = '') {
  if (!doc || typeof doc !== 'object') {
    throw new Error('Feed is not a JSON object.');
  }
  const version = Number(doc.version);
  if (version !== 1) {
    throw new Error(`Unsupported feed version: ${String(doc.version)}`);
  }
  const list = Array.isArray(doc.items) ? doc.items : Array.isArray(doc.games) ? doc.games : null;
  if (!list) {
    throw new Error('Feed missing items/games array.');
  }
  const items = [];
  const seenIds = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const id = cleanStr(raw.id, 80);
    const title = cleanStr(raw.title, 200);
    if (!id || !title || seenIds.has(id)) continue;
    const rawReleases = Array.isArray(raw.releases) ? raw.releases : [];
    const releases = [];
    for (const rel of rawReleases.slice(0, 64)) {
      const normalized = normalizeRelease(rel, id);
      if (normalized) releases.push(normalized);
    }
    if (releases.length === 0) continue;
    seenIds.add(id);
    items.push({
      id,
      titleId: cleanStr(raw.titleId || '', 24),
      title,
      category: cleanStr(raw.category, 32).toLowerCase() || (Array.isArray(doc.games) ? 'feeds' : 'utilities'),
      developer: cleanStr(raw.developer, 80) || 'Community',
      license: cleanStr(raw.license, 40),
      summary: cleanStr(raw.summary, 420),
      repoUrl: safeHttpUrl(raw.repoUrl || ''),
      iconKey: cleanStr(raw.iconKey || '', 64).toLowerCase(),
      iconUrl: safeHttpUrl(raw.iconUrl || ''),
      tint: /^#[0-9a-f]{6}$/i.test(String(raw.tint || raw.art?.tint || ''))
        ? String(raw.tint || raw.art.tint)
        : '#a855f7',
      cover: safeHttpUrl(raw.cover || raw.art?.cover || ''),
      featured: Boolean(raw.featured),
      feedSource: sourceUrl || 'starter',
      releases,
    });
  }
  if (items.length === 0) {
    throw new Error('No usable entries found in feed.');
  }
  const mirrors = Array.isArray(doc.mirrors)
    ? [...new Set(doc.mirrors.map(safeHttpUrl).filter(m => m && m !== sourceUrl))].slice(0, LIMITS.maxFeedMirrors)
    : [];
  return {
    version: 1,
    name: cleanStr(doc.name, 80) || (parseUrl(sourceUrl)?.hostname || 'Custom Feed'),
    description: cleanStr(doc.description, 260),
    mirrors,
    items,
  };
}

export function loadStarterCatalog() {
  try {
    const raw = FileSystem.readFile(STARTER_CATALOG_PATH);
    return validateFeedDocument(JSON.parse(raw), 'starter');
  } catch {
    return {version: 1, name: 'Starter Catalog', description: '', mirrors: [], items: []};
  }
}

/**
 * Fetches a feed trying the last working URL first, then primary, then mirrors.
 */
export async function fetchFeedWithMirrors(feedEntry, {timeoutMs = 15000, logger} = {}) {
  const candidates = [];
  const pushUnique = u => {
    const safe = safeHttpUrl(u);
    if (safe && !candidates.includes(safe)) candidates.push(safe);
  };
  if (feedEntry.lastWorkingUrl) pushUnique(feedEntry.lastWorkingUrl);
  pushUnique(feedEntry.url);
  for (const m of feedEntry.mirrors || []) pushUnique(m);
  for (const m of feedEntry.discoveredMirrors || []) pushUnique(m);

  if (candidates.length === 0) {
    throw new Error('Feed has no valid http(s) address.');
  }

  let lastError = 'All feed endpoints failed.';
  for (const candidate of candidates) {
    try {
      const response = await Http.request(candidate, {timeoutMs});
      if (!response.ok) {
        lastError = `HTTP ${response.status} from ${parseUrl(candidate)?.hostname || candidate}`;
        continue;
      }
      const text = await response.text();
      if (text.length > LIMITS.maxFeedBytes) {
        lastError = `Feed exceeds 2 MiB limit (${candidate})`;
        continue;
      }
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        lastError = `Not JSON at ${parseUrl(candidate)?.hostname || candidate}`;
        continue;
      }
      const validated = validateFeedDocument(json, feedEntry.url);
      logger?.info('feeds', `Refreshed "${validated.name}" (${validated.items.length} items) via ${parseUrl(candidate)?.hostname}`);
      return {
        ok: true,
        feed: validated,
        usedUrl: candidate,
        fetchedAt: Date.now(),
      };
    } catch (err) {
      lastError = err?.message || String(err);
      logger?.warn('feeds', `Mirror failed (${candidate}): ${lastError}`);
    }
  }
  return {
    ok: false,
    error: lastError,
  };
}

export function mergeCatalogItems(starterItems, feedSnapshots) {
  const map = new Map();
  for (const item of starterItems || []) {
    map.set(item.id, {...item, releases: [...(item.releases || [])]});
  }
  for (const snapshot of feedSnapshots || []) {
    if (!snapshot?.items) continue;
    for (const item of snapshot.items) {
      const existing = map.get(item.id);
      if (existing) {
        const urls = new Set(existing.releases.map(r => r.url));
        for (const rel of item.releases) {
          if (!urls.has(rel.url)) {
            existing.releases.push(rel);
            urls.add(rel.url);
          }
        }
      } else {
        map.set(item.id, {...item, releases: [...item.releases]});
      }
    }
  }
  return [...map.values()];
}
