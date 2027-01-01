// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// Vespera: Goth Store's in-character nocturnal narrator guide (pure JS, QuickJS-lite safe).

const TAB_LINES = {
  store: 'Welcome to the Nocturne Vault. Every tile holds an open-source PS5 game, emulator, media player, or system tool—hover any icon and I will whisper what it does.',
  library: 'Your summoned artifacts rest here across internal and USB drives. Rescan anytime, send payloads over port 9021, or sweep away orphaned remnants.',
  downloads: 'My courier keeps every transfer alive with parallel ranges, retries, and mirror failover—routing images straight to homebrew/ with zero double storage.',
  browser: 'Step beyond the catalog into the built-in link browser. Open any GitHub Releases page or direct file URL and capture packages directly into your queue.',
  files: 'Walk the raw corridors of /data, /mnt/usb0, and /download0. Inspect sizes, launch local ELF payloads, or banish files you no longer need.',
  sources: 'Bind custom open JSON feeds with automatic mirror failover, monitor host circuit-breakers, or summon the PIN-locked LAN phone companion.',
  settings: 'Tune my presence, adjust the cathedral soundtrack volume, switch your gothic accent glow, or govern single-storage extraction rules.',
};

const ITEM_LINES = {
  shadowmountplus: 'ShadowMountPlus binds folder dumps, exFAT, UFS2, and compressed FFPFSC images straight onto your PS5 automatically. A foundational 1× payload.',
  driftcheck5: 'DriftCheck listens closely to your DualSense sticks and buttons—revealing subtle analog drift before it steals a victory.',
  ppsa98766: 'DriftCheck listens closely to your DualSense sticks and buttons—revealing subtle analog drift before it steals a victory.',
  librepadps5: 'LibrePadPS5 welcomes third-party USB and Bluetooth gamepads onto the console with custom remapping and a tidy LAN dashboard.',
  'omnipad-ps5': 'OmniPad PS5 opens the gates to universal controllers through a nimble local web console. Best checked against your firmware build.',
  'ps5-hwinfo': 'ps5-hwinfo peers inside your console’s pulse—benchmarking storage throughput, memory, and compute from lightweight ELF utilities.',
  'ps5-devtools': 'PS5 DevTools tracks memory graphs and catches crash backtraces, lighting the dark for homebrew builders.',
  ppsa58001: 'Lantern Miner sends you underground with flickering light and stone to carve. An atmospheric open-source PS5 homebrew game.',
  ppsa58401: 'Suds & Sorcery blends cozy alchemy with playful arcade charm—brew concoctions right on your TV with native DualSense control.',
  ppsa77305: 'PSteroid5 throws you adrift among crumbling rocks in a crisp arcade shooter tribute. Fast to fetch, zero clutter.',
  ppsa99009: 'ProsperoLichess sets a timeless chessboard beneath your screen—face puzzles or rivals through an open-source Lichess client.',
  ppsa99006: 'ProsperoPuzzles gathers calm, sharp mind-breakers crafted natively for the controller. Ideal between heavier quests.',
  ppsa99361: 'GoldenNote invites you to chase melody and timing on the DualSense—a gleaming open-source rhythm showcase.',
  ppsa99707: 'Homebrew Mania celebrates rapid arcade energy with bite-sized mini-games and bold visuals.',
  ppsa99982: 'Hand in Hand tells a quiet indie-styled tale built natively as open-source PS5 homebrew.',
  ppsa99983: 'Not Even a Mouse hides clever stealthy whimsy inside a compact native PS5 homebrew release.',
  ppsa99985: 'Perihelion drifts close to starlight—an open-source space game forged for big-screen play.',
  ppsa99993: 'Pulse beats with crisp timing and neon minimalism, ready to install directly from GitHub Releases.',
  ppsa50001: 'SudokuZen turns midnight calm into pure numeric logic across clean, distraction-free boards.',
  ppsa28319: 'Middle Ages Ping Pong reimagines court rallies in medieval attire—quick MIT-licensed multiplayer fun.',
  ppsa99169: 'RetroArch unites dozens of classic console cores beneath one roof. Supply your own legally dumped ROMs and BIOS files.',
  ppsa98510: 'SwanStationPS5 revives your legally owned PS1 disc backups with sharp upscaling and smooth DualSense play.',
  ppsa06464: 'PS64 awakens nostalgic 64-bit adventures on your living-room display. Bring your own cartridge backups.',
  ppsa97510: 'PSXS5 offers another swift native PlayStation classic emulator, crafted for controller comfort.',
  ppsa51855: 'fceuxs5 preserves beloved 8-bit classics with tight frame pacing inside a tiny homebrew bundle.',
  ppsa98567: 'YmirPS5 opens a window into Saturn-era gems—experimental, ambitious, and GPL-3.0 open source.',
  ppsa68091: 'Ruffle Flash breathes new life into archived web animations and classic Flash games without plugins.',
  ppsa85300: 'VLC plays virtually any local video or stream you feed it—codecs ready for late-night marathons.',
  ppsa99420: 'PS5MC brings the full Kodi media center theater onto your console with skins, libraries, and network shares.',
  ppsa99505: 'Jelly5 links cleanly to your self-hosted Jellyfin server for cinema nights straight from home storage.',
  ppsa66120: 'Mediathek drapes your films and series in a sleek dark showcase built natively for PS5.',
  ppsa01153: 'OliSe Player spins your local music library with crisp audio fidelity and a calm living-room interface.',
  ppsa17641: 'SymphonyStation5 transforms the TV into a nocturnal concert hall for your own tracks and playlists.',
  ppsa47770: 'Afterglow pairs soft visual ambience with your music collection—fitting company for a gothic night.',
  ppsa47989: 'ProsperoSunshine streams your own PC desktop and games straight to the PS5 at low latency.',
  ppsa99350: 'Steam Remote Play links your sofa to your Steam PC library over your home network.',
  ppsa99000: 'ProsperoStore is a fellow open-source storefront tapping the community GitHub homebrew catalog.',
  ppsa92000: 'RecompStore tracks community native recompiled ports and emulators straight from their developers’ releases.',
  ppsa99050: 'Homebrew UI Lab showcases slick controller-first widgets and animations crafted in the open.',
  ppsa69420: 'ScreenTester5 sweeps your display with solid colors and patterns to catch dead pixels or banding.',
  ppsa99510: 'GyroAim turns the DualSense gyroscope into crisp motion aiming for supported homebrew play.',
  lapy69432: 'EliVier Explorer offers a visual dual-pane style file sanctuary for organizing homebrew folders.',
  ppsa99005: 'PS5 OpenGL Showcase proves what clean homebrew shaders can paint across a 4K living-room screen.',
};

export function narrateTab(tabId) {
  return TAB_LINES[tabId] || TAB_LINES.store;
}

export function narrateItem(item) {
  if (!item) return TAB_LINES.store;
  const key = String(item.id || item.titleId || '').toLowerCase();
  if (ITEM_LINES[key]) return ITEM_LINES[key];
  const cat = String(item.category || 'homebrew');
  const license = item.license ? `${item.license}` : 'open-source';
  const rel = item.releases && item.releases[0];
  const fmt = rel && rel.format ? rel.format.toUpperCase() : 'PACKAGE';
  const summary = item.summary ? ` ${String(item.summary).slice(0, 120)}` : '';
  return `${item.title} — ${cat} release (${license}, ${fmt}).${summary}`;
}

export function narrateBrowserPage(page) {
  if (!page) return 'Enter a GitHub Releases link or direct file URL—I will inspect it and highlight safe downloadable packages.';
  const count = (page.links || []).length;
  return `Scanning ${page.title || page.url} — found ${count} link${count === 1 ? '' : 's'} ready for inspection or direct queue capture.`;
}
