// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// Lightweight GitHub Releases update checker (pure JS, QuickJS-lite safe).
import {Http} from '@ps5-react/core';
import {APP_VERSION, GITHUB_REPO} from './constants.js';
import {detectFormat} from './storage.js';

export function parseSemver(raw) {
  const clean = String(raw || '').trim().replace(/^v/i, '');
  const parts = clean.split('.').map(p => parseInt(p, 10));
  return [
    Number.isFinite(parts[0]) ? parts[0] : 0,
    Number.isFinite(parts[1]) ? parts[1] : 0,
    Number.isFinite(parts[2]) ? parts[2] : 0,
  ];
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

export async function checkForUpdates({repo = GITHUB_REPO, currentVersion = APP_VERSION, timeoutMs = 12000} = {}) {
  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`;
  const res = await Http.request(apiUrl, {
    headers: {Accept: 'application/vnd.github+json'},
    timeoutMs,
  });
  if (!res.ok) {
    throw new Error(`Update check returned HTTP ${res.status}`);
  }
  const rel = await res.json();
  const latestTag = String(rel?.tag_name || rel?.name || '').trim();
  const assets = Array.isArray(rel?.assets) ? rel.assets : [];
  const preferred = assets.find(a => /\.exfat$/i.test(a?.name || ''))
    || assets.find(a => /\.ffpfsc$/i.test(a?.name || ''))
    || assets.find(a => /\.ffpkg$/i.test(a?.name || ''))
    || assets.find(a => /\.zip$/i.test(a?.name || ''))
    || null;
  const hasUpdate = latestTag ? compareSemver(latestTag, currentVersion) > 0 : false;
  return {
    repo,
    currentVersion,
    latestVersion: latestTag.replace(/^v/i, '') || currentVersion,
    tag: latestTag || `v${currentVersion}`,
    hasUpdate,
    releaseUrl: rel?.html_url || `https://github.com/${repo}/releases`,
    notes: String(rel?.body || '').slice(0, 400),
    asset: preferred
      ? {
          name: preferred.name,
          url: preferred.browser_download_url,
          sizeBytes: Number(preferred.size) || 0,
          format: detectFormat(preferred.name),
        }
      : null,
  };
}
