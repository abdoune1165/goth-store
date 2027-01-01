# Goth Store (PPSA99602) — Nocturne Final v2.0.0

Open-source PS5 homebrew store, package/image manager, and link browser built on [ps5-react](https://github.com/JVK3R/ps5-react) (GPL-3.0-or-later), targeting homebrew-enabled PS5 consoles up to firmware **14.42**.

## Highlights (v2.0.0)
- **206 Verified Open-Source PS5 Titles** — Homebrew games, emulators, media & music players, streaming clients, open stores, tools, and system utilities sourced from open GitHub Releases (`GPL`, `LGPL`, `AGPL`, `MIT`, `BSD`, `Apache`, `ISC`, `MPL`).
  - **42 offline-bundled icons** ready on frame 0 + **184 remote cached icons** loaded lazily off-thread.
  - **Favorites (`★ Favs`)**, instant search (`△`), `L2`/`R2` category filters, sorting (`Featured`, `A–Z`, `Size`, `Category`), and pagination (`1 / 206`).
- **Downloads Telemetry Dashboard** — Overdrive-inspired two-column queue featuring:
  - Quick-add cards (`Direct Link / FPKG`, `Built-in Browser`, `Phone Companion`).
  - Live **Download** & **Write** sparkline graphs on active transfer cards.
  - **Activity sidebar** (`Peak`, `Low`, `Average`, `ETA`, `Connections`, `Speed limit`) + **Storage** usage bars.
  - `1× DIRECT` single-storage routing for `.exfat`/`.ffpkg`/`.ffpfsc`, streaming archive extraction (`.zip`/`.rar`/`.7z`/`.tar`), `.pkg`/`.fpkg` console install routing (port `9021`), SHA-256 verification, retries, mirror failover, and `Pause All` / `Resume All`.
- **Built-in Browser + Window Blocker (`Windows blocked: N`)** — Parses HTML pages & GitHub Releases API while blocking and counting `window.open` popups, `<meta http-equiv="refresh">` hijacks, script location redirects, cross-origin/ad iframes, and ad/shortener links.
- **File Manager** — Browse `/data`, `/data/homebrew`, `/download0`, and USB mounts; install local `.pkg`/`.fpkg` files directly; launch `.elf`/`.bin` payloads on port `9021`; remove files & orphans.
- **Original Gothic Soundtrack & Vespera Guide** — 55.2-second procedural D harmonic minor Nocturne soundtrack (`bgm_1`–`bgm_6.wav`, toggleable with **`□` Square** or the top crest), custom gothic UI SFX, and **Vespera** (in-character gothic guide bar explaining each title and tab).
- **Sources & Self-Update Checker** — Custom `FEEDS.md` JSON feeds with mirror failover, PIN-protected LAN Phone Companion, host circuit-breakers, and GitHub Releases update checker.

## Notes on Scope & Compatibility
- Contains **zero** proprietary/unlicensed store binaries, **zero** commercial/pirated game catalogs, and **zero** copyrighted ripped audio.
- Tested on Linux with `npm test` (`33/33`), strict `extra_intrinsics = 0` QuickJS-lite harness, `verify.py PPSA99602`, `ps5-dump-forge-cli --full-verify`, and `fsck.exfat -v -n`. Earlier versions (`1.0.4`) launched cleanly on real PS5 FW `14.42` hardware.

## Install
Copy `GothStore_2.0.0_PPSA99602_FW1442.exfat` (or `.ffpkg` / `.ffpfsc`) into your loader's `homebrew/` folder, refresh your loader (e.g. ShadowMountPlus), and launch **Goth Store**.

## License
GPL-3.0-or-later. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
