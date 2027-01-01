// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {Http} from '@ps5-react/core';
import {ALL_DOWNLOAD_EXTENSIONS} from './constants.js';
import {parseUrl} from './connectivity.js';
import {detectFormat} from './storage.js';

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  middot: '·',
  copy: '©',
  raquo: '»',
  laquo: '«',
};

export function decodeHtmlEntities(input) {
  return String(input ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    const lower = code.toLowerCase();
    if (lower in NAMED_ENTITIES) return NAMED_ENTITIES[lower];
    if (lower.startsWith('#x')) {
      const num = parseInt(lower.slice(2), 16);
      return Number.isFinite(num) && num > 0 && num < 0x110000 ? String.fromCodePoint(num) : match;
    }
    if (lower.startsWith('#')) {
      const num = parseInt(lower.slice(1), 10);
      return Number.isFinite(num) && num > 0 && num < 0x110000 ? String.fromCodePoint(num) : match;
    }
    return match;
  });
}

export function normalizeUrlInput(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|file|vbscript|about|chrome):/i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return parseUrl(candidate)?.href || null;
}

export function resolveRelativeUrl(href, baseUrl) {
  const clean = decodeHtmlEntities(String(href ?? '').trim());
  if (!clean || clean.startsWith('#')) return null;
  if (/^(javascript|mailto|tel|data|file|vbscript):/i.test(clean)) return null;
  if (/^https?:\/\//i.test(clean)) return parseUrl(clean)?.href || null;

  const base = parseUrl(baseUrl);
  if (!base) return null;

  if (clean.startsWith('//')) {
    return parseUrl(`${base.protocol}${clean}`)?.href || null;
  }
  if (clean.startsWith('/')) {
    return parseUrl(`${base.origin}${clean}`)?.href || null;
  }
  if (clean.startsWith('?')) {
    return parseUrl(`${base.origin}${base.pathname}${clean}`)?.href || null;
  }

  // Relative path normalization with dot-segment collapse.
  const baseDir = base.pathname.slice(0, base.pathname.lastIndexOf('/') + 1) || '/';
  const rawJoined = `${baseDir}${clean}`;
  const hashSplit = rawJoined.split('#')[0];
  const qIndex = hashSplit.indexOf('?');
  const pathPart = qIndex === -1 ? hashSplit : hashSplit.slice(0, qIndex);
  const queryPart = qIndex === -1 ? '' : hashSplit.slice(qIndex);
  const segments = [];
  for (const seg of pathPart.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') segments.pop();
    else segments.push(seg);
  }
  return parseUrl(`${base.origin}/${segments.join('/')}${queryPart}`)?.href || null;
}

export function filenameFromUrl(url) {
  const parsed = parseUrl(url);
  if (!parsed) return '';
  const seg = parsed.pathname.split('/').filter(Boolean).pop() || '';
  if (!seg) return '';
  try { return decodeURIComponent(seg); } catch { return seg; }
}

export function isDownloadableUrl(url) {
  const parsed = parseUrl(url);
  if (!parsed) return false;
  const lower = parsed.pathname.toLowerCase();
  return ALL_DOWNLOAD_EXTENSIONS.some(ext => lower.endsWith(`.${ext}`))
    || /\/releases\/download\/[^/]+\/[^/]+$/i.test(parsed.pathname);
}

function stripTags(html) {
  return decodeHtmlEntities(
    String(html ?? '')
      .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

const BLOCKED_AD_DOMAINS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
  'popads.net', 'popcash.net', 'propellerads.com', 'adsterra.com',
  'exoclick.com', 'clickadu.com', 'hilltopads.net', 'admaven.com',
  'taboola.com', 'outbrain.com', 'mgid.com', 'revcontent.com',
  'adnxs.com', 'adroll.com', 'onclkds.com', 'clkmon.com',
  'popunder.net', 'realsrv.com', 'juicyads.com', 'trafficjunky.com',
  'trackad.net', 'linkvertise.com', 'adf.ly', 'ouo.io',
];

export function isBlockedAdHost(host) {
  const h = String(host || '').toLowerCase().replace(/^www\./, '');
  if (!h) return false;
  return BLOCKED_AD_DOMAINS.some(d => h === d || h.endsWith(`.${d}`));
}

export function scanBlockedWindows(html, pageUrl) {
  const source = String(html ?? '');
  const baseHost = parseUrl(pageUrl)?.hostname || '';
  const items = [];
  const push = (kind, host, reason) => {
    if (items.length < 200) items.push({kind, host: host || baseHost || 'page', reason});
  };

  // Detect popup scripts (window.open / showModalDialog)
  const popupRe = /\bwindow\.(?:open|showModalDialog)\s*\(/gi;
  while (popupRe.exec(source) !== null) {
    push('popup-script', baseHost, 'Blocked window.open popup call');
  }

  // Detect meta-refresh forced redirects
  const metaRe = /<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi;
  while (metaRe.exec(source) !== null) {
    push('meta-redirect', baseHost, 'Blocked automatic meta-refresh redirect');
  }

  // Detect script location hijack redirects
  const redirRe = /\b(?:top|parent|window)\.location(?:\.href)?\s*=|\blocation\.(?:replace|assign)\s*\(/gi;
  while (redirRe.exec(source) !== null) {
    push('redirect-script', baseHost, 'Blocked scripted location redirect');
  }

  // Detect cross-origin or ad iframes
  const iframeRe = /<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
  let im;
  while ((im = iframeRe.exec(source)) !== null) {
    const src = resolveRelativeUrl(im[1] || im[2] || im[3] || '', pageUrl);
    const host = src ? (parseUrl(src)?.hostname || '') : '';
    if (!host) continue;
    if (isBlockedAdHost(host) || (baseHost && host !== baseHost)) {
      push('iframe-window', host, isBlockedAdHost(host) ? 'Blocked ad network iframe' : 'Blocked cross-origin iframe');
    }
  }

  return items;
}

/**
 * Parses an HTML document into title, readable excerpt, navigation links, detected downloads,
 * and blocked popup/redirect/ad-window telemetry.
 */
export function parseHtmlPage(html, pageUrl, {maxLinks = 120, windowBlockerEnabled = true} = {}) {
  const source = String(html ?? '');
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(source);
  const metaDescMatch = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(source)
    || /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i.exec(source);

  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 120) : (parseUrl(pageUrl)?.hostname || pageUrl);
  const description = metaDescMatch ? decodeHtmlEntities(metaDescMatch[1]).trim().slice(0, 260) : '';

  const blocked = windowBlockerEnabled ? scanBlockedWindows(source, pageUrl) : [];

  // Remove script/style/iframe blocks before link and text scanning.
  const cleaned = source.replace(/<(script|style|noscript|iframe)[\s\S]*?<\/\1>/gi, ' ');
  const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(cleaned);
  const bodyHtml = bodyMatch ? bodyMatch[1] : cleaned;
  const excerpt = description || stripTags(bodyHtml).slice(0, 320);

  const links = [];
  const downloads = [];
  const seen = new Set();

  const anchorRe = /<a\b([^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*)>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorRe.exec(bodyHtml)) !== null && (links.length + downloads.length) < maxLinks * 2) {
    const attrs = match[1] || '';
    const rawHref = match[2] || match[3] || match[4] || '';
    const resolved = resolveRelativeUrl(rawHref, pageUrl);
    if (!resolved || seen.has(resolved)) continue;
    const host = parseUrl(resolved)?.hostname || '';

    if (windowBlockerEnabled) {
      const adHost = isBlockedAdHost(host);
      const hasPopupAttr = /\bonclick\s*=\s*["'][^"']*window\.open/i.test(attrs);
      if (adHost || hasPopupAttr) {
        if (blocked.length < 200) {
          blocked.push({
            kind: adHost ? 'ad-window' : 'popup-link',
            host: host || 'link',
            reason: adHost ? `Blocked ad/shortener link (${host})` : 'Blocked onclick popup link',
          });
        }
        continue;
      }
    }

    seen.add(resolved);

    const text = stripTags(match[5]).slice(0, 96);
    const filename = filenameFromUrl(resolved);
    const download = isDownloadableUrl(resolved);
    const format = download ? detectFormat(filename) : '';
    const entry = {
      url: resolved,
      label: text || filename || parseUrl(resolved)?.pathname || resolved,
      filename,
      isDownload: download,
      format,
      host,
      sizeBytes: 0,
    };
    if (download) downloads.push(entry);
    else if (links.length < maxLinks) links.push(entry);
  }

  return {
    url: pageUrl,
    kind: 'html',
    title,
    description: excerpt,
    downloads: downloads.slice(0, maxLinks),
    links: links.slice(0, maxLinks),
    blockedWindows: blocked,
    blockedCount: blocked.length,
  };
}

/**
 * Maps GitHub repository/release web URLs to clean REST API endpoints for structured asset browsing.
 */
export function parseGitHubRoute(url) {
  const parsed = parseUrl(url);
  if (!parsed || parsed.hostname !== 'github.com') return null;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const [owner, repo, section, sub, tag] = parts;
  if (['topics', 'explore', 'search', 'features', 'settings', 'orgs', 'sponsors'].includes(owner.toLowerCase())) {
    return null;
  }
  const cleanRepo = repo.replace(/\.git$/i, '');
  if (!section) {
    return {type: 'releases', owner, repo: cleanRepo, apiUrl: `https://api.github.com/repos/${owner}/${cleanRepo}/releases?per_page=10`};
  }
  if (section === 'releases' && !sub) {
    return {type: 'releases', owner, repo: cleanRepo, apiUrl: `https://api.github.com/repos/${owner}/${cleanRepo}/releases?per_page=10`};
  }
  if (section === 'releases' && sub === 'latest') {
    return {type: 'release', owner, repo: cleanRepo, apiUrl: `https://api.github.com/repos/${owner}/${cleanRepo}/releases/latest`};
  }
  if (section === 'releases' && sub === 'tag' && tag) {
    return {type: 'release', owner, repo: cleanRepo, apiUrl: `https://api.github.com/repos/${owner}/${cleanRepo}/releases/tags/${encodeURIComponent(tag)}`};
  }
  return null;
}

export function parseGitHubReleasesJson(data, pageUrl, route) {
  const releases = Array.isArray(data) ? data : (data && typeof data === 'object' ? [data] : []);
  const downloads = [];
  const links = [];
  for (const rel of releases) {
    if (!rel || typeof rel !== 'object') continue;
    const tag = rel.tag_name || rel.name || 'release';
    if (rel.html_url) {
      links.push({
        url: rel.html_url,
        label: `Release ${tag}${rel.prerelease ? ' (pre-release)' : ''}`,
        filename: '',
        isDownload: false,
        format: '',
        host: 'github.com',
        sizeBytes: 0,
      });
    }
    if (Array.isArray(rel.assets)) {
      for (const asset of rel.assets) {
        if (!asset?.browser_download_url || !asset?.name) continue;
        downloads.push({
          url: asset.browser_download_url,
          label: `${asset.name} (${tag})`,
          filename: asset.name,
          isDownload: true,
          format: detectFormat(asset.name),
          host: parseUrl(asset.browser_download_url)?.hostname || 'github.com',
          sizeBytes: Number(asset.size) || 0,
        });
      }
    }
  }
  return {
    url: pageUrl,
    kind: 'github-releases',
    title: `${route.owner}/${route.repo} Releases`,
    description: `${downloads.length} downloadable asset${downloads.length === 1 ? '' : 's'} across ${releases.length} release${releases.length === 1 ? '' : 's'}.`,
    downloads,
    links,
  };
}

export async function browseUrl(rawUrl, {timeoutMs = 15000, windowBlockerEnabled = true} = {}) {
  const normalized = normalizeUrlInput(rawUrl);
  if (!normalized) {
    throw new Error('Enter a valid http:// or https:// address.');
  }

  // Direct file URL: present it directly as a downloadable artifact card.
  if (isDownloadableUrl(normalized)) {
    const fn = filenameFromUrl(normalized) || 'download.bin';
    return {
      url: normalized,
      kind: 'direct-file',
      title: fn,
      description: 'Direct downloadable link detected. Press Queue Download to probe size and verify storage before transferring.',
      downloads: [{
        url: normalized,
        label: fn,
        filename: fn,
        isDownload: true,
        format: detectFormat(fn),
        host: parseUrl(normalized)?.hostname || '',
        sizeBytes: 0,
      }],
      links: [],
    };
  }

  // Use GitHub REST API for GitHub repo/release pages to show exact asset sizes & clean lists.
  const ghRoute = parseGitHubRoute(normalized);
  if (ghRoute) {
    try {
      const apiRes = await Http.request(ghRoute.apiUrl, {
        headers: {Accept: 'application/vnd.github+json'},
        timeoutMs,
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        return parseGitHubReleasesJson(json, normalized, ghRoute);
      }
    } catch {
      // Fall through cleanly to normal HTML fetch.
    }
  }

  const response = await Http.request(normalized, {timeoutMs});
  const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
  const finalUrl = response.url || normalized;

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} loading ${parseUrl(finalUrl)?.hostname || finalUrl}`);
  }

  if (contentType && !contentType.includes('text/') && !contentType.includes('json') && !contentType.includes('xml')) {
    const fn = filenameFromUrl(finalUrl) || 'download.bin';
    return {
      url: finalUrl,
      kind: 'direct-file',
      title: fn,
      description: `Binary content detected (${contentType}). Ready to probe and queue.`,
      downloads: [{
        url: finalUrl,
        label: fn,
        filename: fn,
        isDownload: true,
        format: detectFormat(fn),
        host: parseUrl(finalUrl)?.hostname || '',
        sizeBytes: Number(response.headers?.['content-length'] || 0),
      }],
      links: [],
    };
  }

  const body = await response.text();
  if (contentType.includes('json')) {
    return {
      url: finalUrl,
      kind: 'json',
      title: `JSON Document (${parseUrl(finalUrl)?.hostname || 'feed'})`,
      description: `JSON payload (${body.length} bytes). You can also add this URL as a catalog feed in Settings.`,
      downloads: [],
      links: [],
      rawSnippet: body.slice(0, 600),
    };
  }
  return parseHtmlPage(body, finalUrl, {windowBlockerEnabled});
}
