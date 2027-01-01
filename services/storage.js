// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {FileSystem} from '@ps5-react/core';
import {
  ARCHIVE_EXTENSIONS,
  DEFAULT_SCAN_ROOTS,
  ELF_EXTENSIONS,
  IMAGE_EXTENSIONS,
  LIMITS,
  PACKAGE_EXTENSIONS,
} from './constants.js';

export function formatBytes(bytes) {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return 'Unknown';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatSpeed(bytesPerSecond) {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '0 B/s';
  return `${formatBytes(bytesPerSecond)}/s`;
}

export function formatEta(remainingBytes, bytesPerSecond) {
  if (!Number.isFinite(remainingBytes) || remainingBytes <= 0) return '—';
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 1024) return 'calc…';
  const seconds = Math.ceil(remainingBytes / bytesPerSecond);
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

export function sanitizeFilename(name, fallback = 'artifact.bin') {
  const cleaned = String(name ?? '')
    .split('/').pop()
    .split('\\').pop()
    .replace(/[\x00-\x1f<>:"|?*]/g, '_')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned.length > 180 ? cleaned.slice(-180) : cleaned;
}

export function stemName(filename) {
  const clean = sanitizeFilename(filename, 'item');
  const lower = clean.toLowerCase();
  const multi = ['.tar.gz', '.tar.bz2', '.tar.xz', '.tar.zst'];
  for (const ext of multi) {
    if (lower.endsWith(ext)) return clean.slice(0, -ext.length) || clean;
  }
  const dot = clean.lastIndexOf('.');
  return dot > 0 ? clean.slice(0, dot) : clean;
}

export function detectFormat(filename = '', declared = '') {
  const cleanDeclared = String(declared ?? '').toLowerCase().trim().replace(/^\./, '');
  const lower = String(filename ?? '').toLowerCase().trim();
  const ordered = [
    'tar.gz', 'tar.bz2', 'tar.xz', 'tar.zst',
    'ffpfsc', 'ffpkg', 'ffpfs', 'exfat',
    'fpkg', 'pkg', 'tgz', 'zip', 'rar', '7z', 'tar', 'elf', 'bin',
  ];
  const fromName = ordered.find(ext => lower.endsWith(`.${ext}`)) || '';
  if (fromName) return fromName === 'tgz' ? 'tar.gz' : fromName;
  if (cleanDeclared) {
    if (cleanDeclared === 'tgz') return 'tar.gz';
    if (ordered.includes(cleanDeclared)) return cleanDeclared;
  }
  return 'binary';
}

export function classifyInstallMode(format) {
  const fmt = String(format ?? '').toLowerCase().replace(/^\./, '');
  if (IMAGE_EXTENSIONS.includes(fmt)) {
    return {
      mode: 'direct-mount',
      badge: '1× DIRECT',
      label: 'Direct Mount Image',
      description: 'Downloads straight into homebrew/ as .part and publishes atomically. No second copy.',
      copiesData: false,
      targetSubdir: 'homebrew',
    };
  }
  if (PACKAGE_EXTENSIONS.includes(fmt)) {
    return {
      mode: 'install-clean',
      badge: 'PKG-CLEAN',
      label: 'Package Install + Auto-Clean',
      description: 'Installs via the console service and removes the installer .pkg once playable. Note: the OS still stages temporarily during install.',
      copiesData: true,
      targetSubdir: 'downloads/packages',
    };
  }
  if (ARCHIVE_EXTENSIONS.includes(fmt)) {
    return {
      mode: 'stream-clean',
      badge: 'STREAM-CLEAN',
      label: 'Extract + Auto-Clean',
      description: 'Pauses active downloads during extraction, extracts to a hidden .installing folder, promotes atomically, then deletes the archive.',
      copiesData: true,
      targetSubdir: 'downloads/archives',
    };
  }
  if (ELF_EXTENSIONS.includes(fmt)) {
    return {
      mode: 'direct-payload',
      badge: '1× PAYLOAD',
      label: 'Direct Payload',
      description: 'Saves directly into GothStore/payloads/ with 1× footprint. Send to port 9021 from Library when needed.',
      copiesData: false,
      targetSubdir: 'GothStore/payloads',
    };
  }
  return {
    mode: 'direct-file',
    badge: '1× FILE',
    label: 'Direct File',
    description: 'Downloads directly into downloads/files/ with atomic rename.',
    copiesData: false,
    targetSubdir: 'downloads/files',
  };
}

/**
 * Computes storage plan and routes artifacts directly to their final folder
 * wherever possible to avoid double storage.
 */
export function planArtifactStorage({filename, format, sizeBytes = 0, storageRoot, settings = {}}) {
  const safeRoot = String(storageRoot || FileSystem.dataDir).replace(/\/+$/, '') || '/download0';
  const safeFile = sanitizeFilename(filename, 'download.bin');
  const resolvedFormat = detectFormat(safeFile, format);
  const info = classifyInstallMode(resolvedFormat);
  const singleMode = settings.singleStorageMode !== false;

  const destinationDir = `${safeRoot}/${info.targetSubdir}`;
  const destination = `${destinationDir}/${safeFile}`;

  let extractTargetDir = '';
  let stagingDir = '';
  if (info.mode === 'stream-clean') {
    const folder = stemName(safeFile);
    extractTargetDir = `${safeRoot}/homebrew/${folder}`;
    stagingDir = `${safeRoot}/homebrew/.${folder}.installing`;
  }

  const knownBytes = Number.isFinite(sizeBytes) && sizeBytes > 0 ? sizeBytes : 0;
  const autoCleanArchive = singleMode && settings.autoDeleteArchiveAfterExtract !== false;
  const autoCleanPkg = singleMode && settings.autoDeletePkgAfterInstall !== false;

  let peakBytes = knownBytes;
  let finalBytes = knownBytes;
  let warning = '';

  if (info.mode === 'direct-mount' || info.mode === 'direct-payload' || info.mode === 'direct-file') {
    peakBytes = knownBytes;
    finalBytes = knownBytes;
  } else if (info.mode === 'stream-clean') {
    const unpackedEstimate = Math.ceil(knownBytes * LIMITS.defaultArchiveExpandRatio);
    peakBytes = knownBytes + unpackedEstimate;
    finalBytes = autoCleanArchive ? unpackedEstimate : knownBytes + unpackedEstimate;
    if (!autoCleanArchive && knownBytes > 0) {
      warning = 'Auto-delete archive is off: both archive and extracted files stay on disk.';
    }
  } else if (info.mode === 'install-clean') {
    // Console installer copies PKG content before completing; clean source right after.
    peakBytes = knownBytes * 2;
    finalBytes = autoCleanPkg ? knownBytes : knownBytes * 2;
    warning = autoCleanPkg
      ? 'Console PKG installer temporarily requires ~2× space during install; source .pkg will be deleted right after completion.'
      : 'Auto-delete PKG is off: installer .pkg remains on disk after install.';
  }

  return {
    filename: safeFile,
    format: resolvedFormat,
    mode: info.mode,
    badge: info.badge,
    modeLabel: info.label,
    modeDescription: info.description,
    storageRoot: safeRoot,
    destinationDir,
    destination,
    extractTargetDir,
    stagingDir,
    downloadBytes: knownBytes,
    peakBytes,
    finalBytes,
    savedBytes: Math.max(0, peakBytes - finalBytes),
    autoClean: info.mode === 'stream-clean' ? autoCleanArchive : info.mode === 'install-clean' ? autoCleanPkg : false,
    warning,
  };
}

export function checkFreeSpace(plan, driveFreeBytes, headroomBytes = LIMITS.minFreeHeadroomBytes) {
  if (!Number.isFinite(driveFreeBytes) || driveFreeBytes < 0) {
    return {known: false, hasSpace: true, requiredBytes: 0, freeBytes: null, deficitBytes: 0, note: 'Free space unavailable on this root.'};
  }
  if (!plan.peakBytes) {
    return {
      known: true,
      hasSpace: driveFreeBytes > headroomBytes,
      requiredBytes: headroomBytes,
      freeBytes: driveFreeBytes,
      deficitBytes: Math.max(0, headroomBytes - driveFreeBytes),
      note: 'File size unknown until server probe completes.',
    };
  }
  const requiredBytes = plan.peakBytes + headroomBytes;
  const hasSpace = driveFreeBytes >= requiredBytes;
  return {
    known: true,
    hasSpace,
    requiredBytes,
    freeBytes: driveFreeBytes,
    deficitBytes: hasSpace ? 0 : requiredBytes - driveFreeBytes,
    note: hasSpace
      ? `Enough space (${formatBytes(driveFreeBytes - requiredBytes)} spare after headroom).`
      : `Short by ${formatBytes(requiredBytes - driveFreeBytes)} (needs ${formatBytes(requiredBytes)} peak incl. headroom).`,
  };
}

export function pickBestDrive(drives, requiredPeakBytes = 0) {
  if (!Array.isArray(drives) || drives.length === 0) return null;
  const viable = drives.filter(d => d && Number.isFinite(d.free));
  if (viable.length === 0) return drives[0];
  const fits = viable.filter(d => d.free >= requiredPeakBytes + LIMITS.minFreeHeadroomBytes);
  const pool = fits.length > 0 ? fits : viable;
  return [...pool].sort((a, b) => b.free - a.free)[0];
}

export function discoverDrivesSync() {
  const candidates = new Set([FileSystem.dataDir, ...DEFAULT_SCAN_ROOTS]);
  try {
    const mounts = FileSystem.mounts();
    for (const mount of mounts) {
      if (!mount?.path) continue;
      if (mount.path === '/data' || mount.path === FileSystem.dataDir || /^\/mnt\/(usb|ext)\d+$/.test(mount.path)) {
        candidates.add(mount.path);
      }
    }
  } catch {
    // Fallback to dataDir and known roots.
  }

  const found = [];
  const seen = new Set();
  for (const path of candidates) {
    if (seen.has(path)) continue;
    seen.add(path);
    try {
      const stat = FileSystem.stat(path);
      if (!stat || !stat.isDirectory) continue;
      const usage = FileSystem.diskUsage(path);
      if (!usage || !Number.isFinite(usage.total) || usage.total <= 0) continue;
      const label = path === FileSystem.dataDir
        ? 'App Data'
        : path === '/data'
          ? 'Internal (/data)'
          : path.startsWith('/mnt/usb')
            ? `USB ${path.slice('/mnt/usb'.length)} (${path})`
            : path.startsWith('/mnt/ext')
              ? `External ${path.slice('/mnt/ext'.length)} (${path})`
              : path;
      found.push({
        path,
        label,
        total: usage.total,
        free: usage.free,
        used: Math.max(0, usage.total - usage.free),
      });
    } catch {
      // Skip inaccessible roots cleanly.
    }
  }

  if (found.length === 0) {
    found.push({path: FileSystem.dataDir, label: 'App Data', total: 0, free: 0, used: 0});
  }
  return found.sort((a, b) => {
    if (a.path === '/data') return -1;
    if (b.path === '/data') return 1;
    return b.free - a.free;
  });
}

function within(promise, ms) {
  let timer;
  const late = new Promise(resolve => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

export async function discoverDrivesAsync({timeoutMs = 8000, allowSyncFallback = false} = {}) {
  const candidates = new Set([FileSystem.dataDir, ...DEFAULT_SCAN_ROOTS]);
  try {
    const mounts = await within(FileSystem.mountsAsync(), timeoutMs);
    if (Array.isArray(mounts)) {
      for (const mount of mounts) {
        if (!mount?.path) continue;
        if (mount.path === '/data' || mount.path === FileSystem.dataDir || /^\/mnt\/(usb|ext)\d+$/.test(mount.path)) {
          candidates.add(mount.path);
        }
      }
    }
  } catch {
    if (allowSyncFallback) return discoverDrivesSync();
  }

  const found = [];
  for (const path of candidates) {
    try {
      const stat = FileSystem.stat(path);
      if (!stat || !stat.isDirectory) continue;
      const usage = await within(FileSystem.diskUsageAsync(path), timeoutMs);
      if (!usage || !Number.isFinite(usage.total) || usage.total <= 0) continue;
      const label = path === FileSystem.dataDir
        ? 'App Data'
        : path === '/data'
          ? 'Internal (/data)'
          : path.startsWith('/mnt/usb')
            ? `USB ${path.slice('/mnt/usb'.length)}`
            : path.startsWith('/mnt/ext')
              ? `External ${path.slice('/mnt/ext'.length)}`
              : path;
      found.push({path, label, total: usage.total, free: usage.free, used: Math.max(0, usage.total - usage.free)});
    } catch {
      // Skip inaccessible or sleeping mount cleanly.
    }
  }
  if (found.length) {
    return found.sort((a, b) => (a.path === '/data' ? -1 : b.path === '/data' ? 1 : b.free - a.free));
  }
  if (allowSyncFallback) return discoverDrivesSync();
  return [{path: FileSystem.dataDir, label: 'App Data', total: 0, free: 0, used: 0}];
}

export function isOrphanName(name) {
  const lower = String(name ?? '').toLowerCase();
  return lower.endsWith('.part')
    || lower.endsWith('.resume')
    || lower.endsWith('.partial')
    || lower.endsWith('.installing')
    || lower.endsWith('.tmp');
}

export function scanInstalledItems(roots) {
  const items = [];
  for (const root of roots) {
    const base = root.replace(/\/+$/, '');
    const dirs = [
      {path: `${base}/homebrew`, kind: 'homebrew'},
      {path: `${base}/GothStore/payloads`, kind: 'payload'},
      {path: `${base}/downloads/packages`, kind: 'package'},
    ];
    for (const dir of dirs) {
      let entries;
      try {
        entries = FileSystem.readDir(dir.path);
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry?.name || entry.name === '.' || entry.name === '..' || isOrphanName(entry.name)) continue;
        if (entry.name === 'backports' && entry.isDirectory) continue;
        const fullPath = `${dir.path}/${entry.name}`;
        const format = entry.isDirectory ? 'folder' : detectFormat(entry.name);
        if (dir.kind === 'homebrew' && !entry.isDirectory && !IMAGE_EXTENSIONS.includes(format)) continue;
        if (dir.kind === 'payload' && !ELF_EXTENSIONS.includes(format)) continue;
        if (dir.kind === 'package' && !PACKAGE_EXTENSIONS.includes(format)) continue;
        items.push({
          id: fullPath,
          name: entry.name,
          path: fullPath,
          root: base,
          kind: dir.kind,
          format,
          size: entry.size || 0,
          isDirectory: Boolean(entry.isDirectory),
          modified: entry.modified || 0,
        });
      }
    }
  }
  return items.sort((a, b) => (b.modified || 0) - (a.modified || 0));
}

export function scanOrphans(roots) {
  const orphans = [];
  for (const root of roots) {
    const base = root.replace(/\/+$/, '');
    const dirs = [
      `${base}/homebrew`,
      `${base}/downloads/packages`,
      `${base}/downloads/archives`,
      `${base}/downloads/files`,
      `${base}/GothStore/payloads`,
    ];
    for (const dirPath of dirs) {
      let entries;
      try {
        entries = FileSystem.readDir(dirPath);
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry?.name || !isOrphanName(entry.name)) continue;
        orphans.push({
          id: `${dirPath}/${entry.name}`,
          name: entry.name,
          path: `${dirPath}/${entry.name}`,
          size: entry.size || 0,
          isDirectory: Boolean(entry.isDirectory),
          reason: entry.name.endsWith('.installing')
            ? 'Unfinished extraction'
            : entry.name.endsWith('.part') || entry.name.endsWith('.resume')
              ? 'Incomplete download'
              : 'Temporary staging file',
        });
      }
    }
  }
  return orphans;
}
