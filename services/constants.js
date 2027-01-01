// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later

export const APP_ID = 'PPSA99602';
export const APP_NAME = 'Goth Store';
export const APP_VERSION = '2.0.0';
export const USER_AGENT = 'GothStore/2.0.0 (PS5-React; Homebrew)';
export const GITHUB_REPO = 'abdoune1165/goth-store';

export const STARTER_CATALOG_PATH = '/app0/data/starter-catalog.json';

export const IMAGE_EXTENSIONS = ['exfat', 'ffpfsc', 'ffpkg', 'ffpfs'];
export const ARCHIVE_EXTENSIONS = ['zip', 'rar', '7z', 'tar', 'tar.gz', 'tgz', 'tar.bz2', 'tar.xz', 'tar.zst'];
export const PACKAGE_EXTENSIONS = ['pkg', 'fpkg'];
export const ELF_EXTENSIONS = ['elf', 'bin'];

export const ALL_DOWNLOAD_EXTENSIONS = [
  ...IMAGE_EXTENSIONS,
  ...PACKAGE_EXTENSIONS,
  ...ARCHIVE_EXTENSIONS,
  ...ELF_EXTENSIONS,
];

export const DEFAULT_SCAN_ROOTS = [
  '/data',
  '/mnt/usb0',
  '/mnt/usb1',
  '/mnt/usb2',
  '/mnt/usb3',
  '/mnt/usb4',
  '/mnt/usb5',
  '/mnt/usb6',
  '/mnt/usb7',
  '/mnt/ext0',
  '/mnt/ext1',
];

export const ACCENT_PRESETS = [
  {id: 'orchid', name: 'Amethyst', hex: '#c084fc', dim: '#6b21a8', led: '#a855f7'},
  {id: 'crimson', name: 'Crimson', hex: '#f43f5e', dim: '#9f1239', led: '#e11d48'},
  {id: 'butterfly', name: 'Moonlight Cyan', hex: '#38bdf8', dim: '#0369a1', led: '#0ea5e9'},
  {id: 'moonlight', name: 'Silver', hex: '#e2e8f0', dim: '#475569', led: '#cbd5e1'},
  {id: 'teal', name: 'Obsidian Teal', hex: '#2dd4bf', dim: '#0f766e', led: '#14b8a6'},
  {id: 'amber', name: 'Gilded', hex: '#fbbf24', dim: '#b45309', led: '#f59e0b'},
];

export const DEFAULT_BOOKMARKS = [
  {
    id: 'gh-goth-store',
    title: 'Goth Store Releases',
    url: 'https://github.com/abdoune1165/goth-store/releases',
    note: 'Official Goth Store updates and releases',
  },
  {
    id: 'gh-ps5-hb',
    title: 'GitHub: ps5-homebrew',
    url: 'https://github.com/topics/ps5-homebrew',
    note: 'Open-source PS5 homebrew repositories',
  },
  {
    id: 'gh-hb-catalog',
    title: 'Open PS5 Homebrew Catalog',
    url: 'https://github.com/darkxex/ps5-homebrew-catalog',
    note: '350+ verified open-source PS5 homebrew records',
  },
  {
    id: 'gh-retroarch',
    title: 'PS5 RetroArch Releases',
    url: 'https://github.com/mihawk-99/PS5_RetroArch/releases',
    note: 'Multi-core retro emulator homebrew',
  },
  {
    id: 'gh-shadowmount',
    title: 'ShadowMountPlus Releases',
    url: 'https://github.com/drakmor/ShadowMountPlus/releases',
    note: 'Automated PS5 image & folder mounter',
  },
  {
    id: 'gh-recompstore',
    title: 'RecompStore Releases',
    url: 'https://github.com/elripalda/RecompStore/releases',
    note: 'Open-source native ports & emulators',
  },
  {
    id: 'pkg-zone',
    title: 'PKG-Zone Homebrew',
    url: 'https://pkg-zone.com/',
    note: 'Community homebrew apps and emulators',
  },
];

export const DEFAULT_SETTINGS = Object.freeze({
  singleStorageMode: true,
  autoDeleteArchiveAfterExtract: true,
  autoDeletePkgAfterInstall: true,
  pauseDownloadsDuringExtract: true,
  windowBlockerEnabled: true,
  preferredRoot: '',
  maxConnections: 16,
  adaptiveConnections: true,
  maxRetries: 4,
  speedLimitMbps: 0,
  soundsEnabled: true,
  soundtrackEnabled: true,
  soundtrackVolume: 0.42,
  narratorMode: 'full',
  narratorChime: true,
  storeSort: 'featured',
  ledEnabled: true,
  accentId: 'orchid',
  companionEnabled: false,
  companionPin: '',
  companionPort: 34277,
});

export const LIMITS = Object.freeze({
  maxFeeds: 8,
  maxFeedMirrors: 4,
  maxFeedBytes: 2 * 1024 * 1024,
  maxSourceMirrors: 4,
  maxHistory: 32,
  maxBookmarks: 24,
  maxLogLines: 200,
  minFreeHeadroomBytes: 256 * 1024 * 1024,
  defaultArchiveExpandRatio: 1.15,
  archiveHeaderMaxBytes: 64 * 1024 * 1024,
});

export const LED_COLORS = Object.freeze({
  idle: '#9333ea',
  downloading: '#e11d48',
  extracting: '#a855f7',
  installing: '#38bdf8',
  paused: '#f59e0b',
  error: '#ef4444',
});

export const CATEGORIES = [
  {id: 'all', label: 'All'},
  {id: 'favorites', label: '★ Favs'},
  {id: 'games', label: 'Games'},
  {id: 'emulators', label: 'Emulators'},
  {id: 'media', label: 'Media'},
  {id: 'streaming', label: 'Streaming'},
  {id: 'apps', label: 'Apps'},
  {id: 'tools', label: 'Tools'},
  {id: 'system', label: 'System'},
  {id: 'feeds', label: 'Custom'},
];
