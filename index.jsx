// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {Component, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {AppRegistry, FileSystem, FocusScope, Image, Notifications, Packages, Payloads, Text, View} from '@ps5-react/core';
import gothBg from './assets/goth-bg.png';
import {DEFAULT_BOOKMARKS, DEFAULT_SETTINGS, LIMITS} from './services/constants.js';
import {createLogger} from './services/log.js';
import {createStore} from './services/persistence.js';
import {discoverDrivesAsync, pickBestDrive, sanitizeFilename, scanInstalledItems, scanOrphans} from './services/storage.js';
import {applySpeedLimit, parseUrl} from './services/connectivity.js';
import {browseUrl, filenameFromUrl} from './services/browser.js';
import {fetchFeedWithMirrors, loadStarterCatalog, mergeCatalogItems} from './services/feeds.js';
import {checkForUpdates} from './services/updater.js';
import {createPipeline} from './services/installer.js';
import {createCompanionController, validatePin} from './services/companion.js';
import {narrateBrowserPage, narrateItem, narrateTab} from './services/narrator.js';
import {NavIsland} from './ui/NavIsland.jsx';
import {NarratorBar} from './ui/NarratorBar.jsx';
import {DetailModal} from './ui/DetailModal.jsx';
import {StoreScreen} from './ui/screens/StoreScreen.jsx';
import {BrowserScreen} from './ui/screens/BrowserScreen.jsx';
import {QueueScreen} from './ui/screens/QueueScreen.jsx';
import {LibraryScreen} from './ui/screens/LibraryScreen.jsx';
import {FileManagerScreen} from './ui/screens/FileManagerScreen.jsx';
import {SourcesScreen} from './ui/screens/SourcesScreen.jsx';
import {SettingsScreen} from './ui/screens/SettingsScreen.jsx';
import {getAccent} from './ui/theme.js';
import {
  playConfirm,
  playError,
  playNarratorCue,
  playNotify,
  useGothicSoundtrack,
  useInterfaceSounds,
} from './sounds.js';

const TAB_ORDER = ['store', 'library', 'downloads', 'browser', 'files', 'sources', 'settings'];
const SORT_ORDER = ['featured', 'name', 'size', 'category'];

function makeInitialDrive() {
  return [{path: FileSystem.dataDir, label: 'App Data', total: 0, free: 0, used: 0}];
}

function makeMemoryStore() {
  const mem = new Map();
  return {
    baseDir: `${FileSystem.dataDir}/gothstore`,
    writable: false,
    path: name => `${FileSystem.dataDir}/gothstore/${name}`,
    load: (name, fallback) => (mem.has(name) ? mem.get(name) : fallback),
    save: (name, data) => {
      mem.set(name, data);
      return false;
    },
  };
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {error: null};
  }
  static getDerivedStateFromError(error) {
    return {error};
  }
  render() {
    if (this.state.error) {
      return (
        <View className="w-screen h-screen bg-canvas items-center justify-center p-12 gap-4">
          <Text className="font-inter text-title text-ink">Goth Store failed to render</Text>
          <Text className="font-inter text-small text-danger">
            {String(this.state.error?.message || this.state.error)}
          </Text>
          <Text className="font-inter text-micro text-muted">
            Press Options to close, or check /data/ps5-react/PPSA99602/logs/ for details.
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function App() {
  const storeRef = useRef(null);
  const loggerRef = useRef(null);
  const pipelineRef = useRef(null);
  const companionRef = useRef(null);
  const settingsRef = useRef(DEFAULT_SETTINGS);
  const toastTimerRef = useRef(null);

  if (!storeRef.current) {
    storeRef.current = makeMemoryStore();
    loggerRef.current = createLogger({filePath: ''});
  }

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  settingsRef.current = settings;

  const [activeTab, setActiveTab] = useState('store');
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [toast, setToast] = useState('');
  const [starterItems, setStarterItems] = useState([]);
  const [feeds, setFeeds] = useState([]);
  const [feedCache, setFeedCache] = useState({});
  const [bookmarks, setBookmarks] = useState(DEFAULT_BOOKMARKS);
  const [favorites, setFavorites] = useState([]);
  const [totalWindowsBlocked, setTotalWindowsBlocked] = useState(0);
  const [blockedLog, setBlockedLog] = useState([]);
  const [updateState, setUpdateState] = useState({checking: false, hasUpdate: false, message: ''});
  const [drives, setDrives] = useState(makeInitialDrive);
  const [installedItems, setInstalledItems] = useState([]);
  const [orphans, setOrphans] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [logEntries, setLogEntries] = useState([]);
  const [companionStatus, setCompanionStatus] = useState({state: 'stopped', error: '', port: 0, address: '', streams: 0});
  const [narratorText, setNarratorText] = useState(narrateTab('store'));
  const [counterText, setCounterText] = useState('1 / 206');

  const [browserHistory, setBrowserHistory] = useState([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [browserLoading, setBrowserLoading] = useState(false);
  const [browserError, setBrowserError] = useState('');
  const [browserPage, setBrowserPage] = useState(null);

  useInterfaceSounds(settings.soundsEnabled);
  useGothicSoundtrack(settings.soundtrackEnabled !== false, settings.soundtrackVolume ?? 0.42);

  const accentPreset = getAccent(settings.accentId);
  const accent = accentPreset.hex;

  function showToast(message) {
    setToast(String(message || ''));
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 4200);
  }

  function sayVespera(text, withCue = false) {
    setNarratorText(text);
    if (withCue && settingsRef.current.narratorChime !== false) {
      playNarratorCue(true);
    }
  }

  function switchTab(nextTab) {
    setActiveTab(nextTab);
    if (nextTab === 'library') rescanStorage();
    sayVespera(narrateTab(nextTab), true);
  }

  const catalogItems = useMemo(
    () => mergeCatalogItems(starterItems, Object.values(feedCache)),
    [starterItems, feedCache],
  );

  function rescanStorage() {
    discoverDrivesAsync({allowSyncFallback: false})
      .then(list => {
        setDrives(list);
        const roots = list.map(d => d.path);
        try { setInstalledItems(scanInstalledItems(roots)); } catch { setInstalledItems([]); }
        try { setOrphans(scanOrphans(roots)); } catch { setOrphans([]); }
      })
      .catch(() => {
        setDrives(makeInitialDrive());
      });
  }

  // Defer all disk I/O, mount discovery, pipeline setup, and logging until after frame 0 presents.
  useEffect(() => {
    let store;
    try {
      store = createStore();
    } catch {
      store = makeMemoryStore();
    }
    storeRef.current = store;

    const logger = createLogger({
      filePath: store.writable ? store.path('logs/gothstore.log') : '',
    });
    loggerRef.current = logger;
    const unsubLog = logger.subscribe(() => setLogEntries(logger.entries()));

    try {
      const savedSettings = store.load('settings.json', {}) || {};
      const nextSettings = {...DEFAULT_SETTINGS, ...savedSettings};
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
    } catch {}

    try {
      const loaded = loadStarterCatalog().items || [];
      setStarterItems(loaded);
      setCounterText(loaded.length > 0 ? `1 / ${loaded.length}` : '0 / 0');
      if (loaded[0]) sayVespera(narrateItem(loaded[0]), false);
    } catch {}
    try { setFeeds(store.load('feeds.json', []) || []); } catch {}
    try { setFeedCache(store.load('feed-cache.json', {}) || {}); } catch {}
    try {
      const savedBookmarks = store.load('bookmarks.json', null);
      if (Array.isArray(savedBookmarks) && savedBookmarks.length > 0) setBookmarks(savedBookmarks);
    } catch {}
    try {
      const savedFavs = store.load('favorites.json', []);
      if (Array.isArray(savedFavs)) setFavorites(savedFavs);
    } catch {}

    const pipeline = createPipeline({
      store,
      logger,
      getSettings: () => settingsRef.current,
      onChange: nextJobs => {
        setJobs(nextJobs);
        companionRef.current?.pushState({jobs: nextJobs, drives});
      },
    });
    pipelineRef.current = pipeline;
    setJobs(pipeline.getJobs());

    const companion = createCompanionController({
      logger,
      getState: () => ({jobs: pipeline.getJobs(), drives}),
      onQueueUrl: ({url, title, filename}) => {
        const cleanName = sanitizeFilename(filename || filenameFromUrl(url) || 'download.bin');
        const best = pickBestDrive(drives);
        const job = pipeline.enqueue({
          title: title || cleanName,
          url,
          filename: cleanName,
          storageRoot: settingsRef.current.preferredRoot || best?.path || FileSystem.dataDir,
        });
        showToast(`Queued from companion: ${job.title}`);
        return job;
      },
      onJobAction: (action, id) => {
        if (action === 'pause') pipeline.pause(id);
        else if (action === 'resume') pipeline.resume(id);
        else if (action === 'retry') pipeline.retry(id);
        else if (action === 'remove') pipeline.remove(id, {deletePartial: true});
      },
      onAddFeed: url => addFeedUrl(url),
      onCleanup: () => cleanOrphansNow(),
    });
    companionRef.current = companion;

    if (settingsRef.current.companionEnabled && settingsRef.current.companionPin) {
      companion.start({pin: settingsRef.current.companionPin, port: settingsRef.current.companionPort});
    }

    const statusTimer = setInterval(() => {
      setCompanionStatus(companion.status());
    }, 1000);

    logger.info('app', 'Goth Store initialized.');
    setLogEntries(logger.entries());
    if (!store.writable) {
      showToast('Read-only storage at launch — start ELF loader (port 9021) for downloads.');
    }
    const scanTimer = setTimeout(rescanStorage, 150);

    return () => {
      clearTimeout(scanTimer);
      clearInterval(statusTimer);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      unsubLog();
      companion.stop();
      pipeline.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    globalThis.__directBrewTestState = {
      tab: activeTab,
      catalogCount: catalogItems.length,
      queueCount: jobs.length,
      driveCount: drives.length,
      modalOpen: Number(Boolean(selectedItem)),
    };
  }, [activeTab, catalogItems.length, jobs.length, drives.length, selectedItem]);

  function updateSettings(patch) {
    setSettings(prev => {
      const next = {...prev, ...patch};
      settingsRef.current = next;
      storeRef.current.save('settings.json', next);
      if ('speedLimitMbps' in patch) applySpeedLimit(next.speedLimitMbps);
      return next;
    });
  }

  function handleToggleSoundtrack() {
    const nextOn = !(settingsRef.current.soundtrackEnabled !== false);
    updateSettings({soundtrackEnabled: nextOn});
    showToast(nextOn ? 'Nocturne Gothic Soundtrack: ON' : 'Nocturne Gothic Soundtrack: MUTED');
  }

  function handleCycleSort() {
    const cur = settingsRef.current.storeSort || 'featured';
    const next = SORT_ORDER[(SORT_ORDER.indexOf(cur) + 1) % SORT_ORDER.length];
    updateSettings({storeSort: next});
    showToast(`Sort order: ${next}`);
  }

  function handleQueue(spec) {
    const pipeline = pipelineRef.current;
    if (!pipeline) return;
    const job = pipeline.enqueue(spec);
    setSelectedItem(null);
    switchTab('downloads');
    playConfirm();
    showToast(`Queued ${job.title} [${job.badge}]`);
  }

  function handleQueueRawUrl(rawUrl) {
    const parsed = parseUrl(rawUrl);
    if (!parsed) {
      playError();
      showToast('Enter a valid http:// or https:// URL.');
      return;
    }
    const filename = sanitizeFilename(filenameFromUrl(parsed.href) || 'download.bin');
    const best = pickBestDrive(drives);
    handleQueue({
      title: filename,
      url: parsed.href,
      filename,
      storageRoot: settings.preferredRoot || best?.path || FileSystem.dataDir,
    });
  }

  async function navigateBrowser(rawUrl, {pushHistory = true} = {}) {
    setActiveTab('browser');
    setBrowserLoading(true);
    setBrowserError('');
    try {
      const page = await browseUrl(rawUrl, {
        windowBlockerEnabled: settingsRef.current.windowBlockerEnabled !== false,
      });
      setBrowserPage(page);
      if (page?.blockedCount > 0) {
        setTotalWindowsBlocked(prev => prev + page.blockedCount);
        setBlockedLog(prev => [...(page.blockedWindows || []), ...prev].slice(0, 60));
      }
      sayVespera(narrateBrowserPage(page), true);
      if (pushHistory) {
        setBrowserHistory(prev => {
          const next = prev.slice(0, historyIdx + 1);
          next.push(page.url);
          return next.slice(-LIMITS.maxHistory);
        });
        setHistoryIdx(prev => Math.min(LIMITS.maxHistory - 1, prev + 1));
      }
      playNotify();
    } catch (err) {
      setBrowserError(err?.message || String(err));
      loggerRef.current?.warn('browser', `Load failed (${rawUrl}): ${err?.message || err}`);
      playError();
    } finally {
      setBrowserLoading(false);
    }
  }

  function toggleFavorite(id) {
    if (!id) return;
    setFavorites(prev => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter(x => x !== id) : [id, ...prev];
      storeRef.current.save('favorites.json', next);
      showToast(exists ? 'Removed from Favorites.' : 'Added to Favorites ★');
      return next;
    });
  }

  function installLocalPkg(item) {
    try {
      const task = Packages.install({path: item.path, name: item.name});
      showToast(`Sending ${item.name} to console PKG installer…`);
      task.done
        .then(() => {
          showToast(`Installed ${item.name}.`);
          try { Notifications.show('Goth Store', `Installed ${item.name}`); } catch {}
        })
        .catch(err => {
          playError();
          showToast(`PKG install error: ${err?.message || err}`);
        });
    } catch (err) {
      playError();
      showToast(`PKG install error: ${err?.message || err}`);
    }
  }

  async function handleCheckUpdate() {
    setUpdateState({checking: true, hasUpdate: false, message: 'Checking GitHub Releases…'});
    try {
      const info = await checkForUpdates();
      if (info.hasUpdate && info.asset) {
        setUpdateState({checking: false, hasUpdate: true, message: `Update available: v${info.latestVersion} (${info.asset.name})`});
        const best = pickBestDrive(drives, info.asset.sizeBytes || 0);
        handleQueue({
          title: `Goth Store v${info.latestVersion}`,
          url: info.asset.url,
          filename: info.asset.name,
          format: info.asset.format,
          sizeBytes: info.asset.sizeBytes,
          storageRoot: settingsRef.current.preferredRoot || best?.path || FileSystem.dataDir,
        });
      } else if (info.hasUpdate) {
        setUpdateState({checking: false, hasUpdate: true, message: `Update v${info.latestVersion} available on GitHub.`});
      } else {
        setUpdateState({checking: false, hasUpdate: false, message: `You are on the latest version (v${info.currentVersion}).`});
      }
    } catch (err) {
      setUpdateState({checking: false, hasUpdate: false, message: `Update check failed: ${err?.message || err}`});
    }
  }

  function browserBack() {
    if (historyIdx <= 0) return;
    const targetIdx = historyIdx - 1;
    setHistoryIdx(targetIdx);
    navigateBrowser(browserHistory[targetIdx], {pushHistory: false});
  }

  function browserForward() {
    if (historyIdx >= browserHistory.length - 1) return;
    const targetIdx = historyIdx + 1;
    setHistoryIdx(targetIdx);
    navigateBrowser(browserHistory[targetIdx], {pushHistory: false});
  }

  function browserReload() {
    const current = browserHistory[historyIdx] || browserPage?.url;
    if (current) navigateBrowser(current, {pushHistory: false});
  }

  function toggleBookmark({url, title}) {
    setBookmarks(prev => {
      const exists = prev.some(b => b.url === url);
      const next = exists
        ? prev.filter(b => b.url !== url)
        : [{id: `bm_${Date.now().toString(36)}`, title: String(title || url).slice(0, 48), url}, ...prev].slice(0, LIMITS.maxBookmarks);
      storeRef.current.save('bookmarks.json', next);
      showToast(exists ? 'Removed bookmark.' : 'Saved bookmark.');
      return next;
    });
  }

  function addFeedUrl(rawUrl) {
    const parsed = parseUrl(rawUrl);
    if (!parsed) {
      showToast('Invalid feed URL (must be http:// or https://).');
      return false;
    }
    if (feeds.length >= LIMITS.maxFeeds) {
      showToast(`Maximum ${LIMITS.maxFeeds} feeds allowed.`);
      return false;
    }
    if (feeds.some(f => f.url === parsed.href)) {
      showToast('Feed already added.');
      return false;
    }
    const next = [...feeds, {url: parsed.href, name: parsed.hostname, mirrors: [], lastError: '', itemCount: 0}];
    setFeeds(next);
    storeRef.current.save('feeds.json', next);
    refreshAllFeeds(next);
    return true;
  }

  function removeFeedUrl(url) {
    const next = feeds.filter(f => f.url !== url);
    setFeeds(next);
    storeRef.current.save('feeds.json', next);
    setFeedCache(prev => {
      const copy = {...prev};
      delete copy[url];
      storeRef.current.save('feed-cache.json', copy);
      return copy;
    });
    showToast('Feed removed.');
  }

  async function refreshAllFeeds(list = feeds) {
    if (!list.length) {
      showToast('42 built-in open-source titles ready. Add custom JSON feeds in Sources.');
      return;
    }
    showToast(`Refreshing ${list.length} catalog feed(s)…`);
    const nextFeeds = [];
    const nextCache = {...feedCache};
    for (const entry of list) {
      const res = await fetchFeedWithMirrors(entry, {logger: loggerRef.current});
      if (res.ok) {
        nextCache[entry.url] = res.feed;
        nextFeeds.push({
          ...entry,
          name: res.feed.name,
          lastWorkingUrl: res.usedUrl,
          discoveredMirrors: res.feed.mirrors,
          itemCount: res.feed.items.length,
          lastError: '',
          updatedAt: res.fetchedAt,
        });
      } else {
        nextFeeds.push({...entry, lastError: res.error});
      }
    }
    setFeeds(nextFeeds);
    setFeedCache(nextCache);
    storeRef.current.save('feeds.json', nextFeeds);
    storeRef.current.save('feed-cache.json', nextCache);
    showToast('Feeds refresh complete.');
  }

  function removeInstalledItem(item) {
    FileSystem.removeAsync(item.path, {background: false})
      .then(() => {
        showToast(`Removed ${item.name}. If it had a home icon, delete the icon too.`);
        loggerRef.current?.info('storage', `Removed artifact: ${item.path}`);
        rescanStorage();
      })
      .catch(err => {
        playError();
        showToast(`Remove failed: ${err?.message || err}`);
      });
  }

  function runPayloadItem(item) {
    try {
      const result = Payloads.send(item.path, {port: 9021, answer: false});
      if (result.ok) {
        showToast(`Sent ${item.name} to ELF loader (port 9021).`);
        try { Notifications.show('Goth Store', `Launched ${item.name}`); } catch {}
      } else {
        playError();
        showToast(`Payload error: ${result.error}`);
      }
    } catch (err) {
      playError();
      showToast(`Payload error: ${err?.message || err}`);
    }
  }

  function cleanOrphansNow() {
    const roots = drives.map(d => d.path);
    const list = scanOrphans(roots);
    for (const o of list) {
      FileSystem.removeAsync(o.path, {background: true}).catch(() => {});
    }
    setTimeout(rescanStorage, 400);
    showToast(`Cleaning ${list.length} orphan temp file(s).`);
    return {removed: list.length};
  }

  function handleToggleCompanion() {
    const companion = companionRef.current;
    if (!companion) return;
    if (settings.companionEnabled) {
      companion.stop();
      updateSettings({companionEnabled: false});
      setCompanionStatus(companion.status());
      showToast('Phone companion disabled.');
      return;
    }
    if (!settings.companionPin) {
      showToast('Set a 6-digit PIN first before enabling the companion.');
      return;
    }
    const res = companion.start({pin: settings.companionPin, port: settings.companionPort});
    if (res.ok) {
      updateSettings({companionEnabled: true});
      setCompanionStatus(companion.status());
      showToast('Phone companion started.');
    } else {
      playError();
      showToast(res.error || 'Could not start companion.');
    }
  }

  function handleChangePin(rawPin) {
    const check = validatePin(rawPin);
    if (!check.ok) {
      playError();
      showToast(check.error);
      return;
    }
    updateSettings({companionPin: check.pin});
    if (settings.companionEnabled) {
      companionRef.current?.stop();
      companionRef.current?.start({pin: check.pin, port: settings.companionPort});
      setCompanionStatus(companionRef.current?.status());
    }
    showToast('Companion PIN updated.');
  }

  function handleAction(action) {
    if (selectedItem) return false;
    if (action === 'l1' || action === 'r1') {
      const idx = TAB_ORDER.indexOf(activeTab);
      const nextIdx = action === 'r1'
        ? (idx + 1) % TAB_ORDER.length
        : (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
      switchTab(TAB_ORDER[nextIdx]);
      return true;
    }
    if (action === 'square') {
      handleToggleSoundtrack();
      return true;
    }
    return false;
  }

  function handleRootBack() {
    if (selectedItem) {
      setSelectedItem(null);
      return true;
    }
    if (activeTab !== 'store') {
      switchTab('store');
      return true;
    }
    return false;
  }

  const activeQueueCount = jobs.filter(j => !['completed', 'failed', 'paused'].includes(j.state)).length;
  const hostStats = pipelineRef.current?.hostHealth.snapshot() || [];
  const currentBrowserUrl = browserHistory[historyIdx] || browserPage?.url || '';
  const soundtrackOn = settings.soundtrackEnabled !== false;

  return (
    <FocusScope autoFocus wrap onAction={handleAction} onBack={handleRootBack}>
      <View className="w-screen h-screen bg-canvas flex-col relative">
        <Image
          source={gothBg}
          resizeMode="cover"
          className="absolute left-0 top-0 w-screen h-screen" />
        {/* Soft dark obsidian tint keeps 4K goth wallpaper visible while boosting icon grid legibility */}
        <View
          className="absolute left-0 top-0 w-screen h-screen"
          style={{backgroundColor: '#0905109c'}} />

        <NavIsland
          activeTab={activeTab}
          onSelectTab={switchTab}
          activeCount={activeQueueCount}
          accent={accent}
          soundtrackOn={soundtrackOn}
          onToggleSoundtrack={handleToggleSoundtrack} />

        <View className="flex-1">
          {activeTab === 'store' ? (
            <StoreScreen
              items={catalogItems}
              favorites={favorites}
              activeCategory={activeCategory}
              onSelectCategory={cat => {
                setActiveCategory(cat);
                sayVespera(`Showing ${cat === 'all' ? `all ${catalogItems.length} open-source titles` : cat === 'favorites' ? 'your saved favorites' : `${cat} collection`}.`);
              }}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              sortMode={settings.storeSort || 'featured'}
              onCycleSort={handleCycleSort}
              accent={accent}
              onSelectItem={item => {
                setSelectedItem(item);
                sayVespera(narrateItem(item), true);
              }}
              onFocusItem={item => sayVespera(narrateItem(item), false)}
              onOpenBrowser={() => switchTab('browser')}
              onUpdateCounter={setCounterText}
              onNotify={showToast} />
          ) : null}

          {activeTab === 'library' ? (
            <LibraryScreen
              drives={drives}
              installedItems={installedItems}
              orphans={orphans}
              accent={accent}
              onRescan={rescanStorage}
              onRemoveItem={removeInstalledItem}
              onRunPayload={runPayloadItem}
              onCleanOrphans={cleanOrphansNow} />
          ) : null}

          {activeTab === 'downloads' ? (
            <QueueScreen
              jobs={jobs}
              drives={drives}
              settings={settings}
              accent={accent}
              onPause={id => pipelineRef.current?.pause(id)}
              onPauseAll={() => pipelineRef.current?.pauseAll()}
              onResume={id => pipelineRef.current?.resume(id)}
              onResumeAll={() => pipelineRef.current?.resumeAll()}
              onRetry={id => pipelineRef.current?.retry(id)}
              onRemove={(id, opts) => pipelineRef.current?.remove(id, opts)}
              onClearCompleted={() => pipelineRef.current?.clearCompleted()}
              onQueueRawUrl={handleQueueRawUrl}
              onOpenDiscover={() => switchTab('store')}
              onOpenBrowser={() => switchTab('browser')}
              onOpenSources={() => switchTab('sources')}
              onNotify={showToast} />
          ) : null}

          {activeTab === 'browser' ? (
            <BrowserScreen
              browserState={{
                url: currentBrowserUrl,
                loading: browserLoading,
                error: browserError,
                page: browserPage,
                canBack: historyIdx > 0,
                canForward: historyIdx < browserHistory.length - 1,
              }}
              bookmarks={bookmarks}
              windowBlockerEnabled={settings.windowBlockerEnabled !== false}
              totalWindowsBlocked={totalWindowsBlocked}
              blockedLog={blockedLog}
              accent={accent}
              onToggleWindowBlocker={() => updateSettings({windowBlockerEnabled: !(settings.windowBlockerEnabled !== false)})}
              onNavigate={u => navigateBrowser(u, {pushHistory: true})}
              onBack={browserBack}
              onForward={browserForward}
              onReload={browserReload}
              onToggleBookmark={toggleBookmark}
              onQueueLink={link => {
                const best = pickBestDrive(drives, link.sizeBytes || 0);
                handleQueue({
                  title: link.label || link.filename,
                  url: link.url,
                  filename: link.filename,
                  format: link.format,
                  sizeBytes: link.sizeBytes || 0,
                  storageRoot: settings.preferredRoot || best?.path || FileSystem.dataDir,
                });
              }}
              onNotify={showToast} />
          ) : null}

          {activeTab === 'files' ? (
            <FileManagerScreen
              drives={drives}
              accent={accent}
              onRunPayload={runPayloadItem}
              onInstallPkg={installLocalPkg}
              onNotify={showToast}
              onFocusInfo={msg => sayVespera(msg, false)} />
          ) : null}

          {activeTab === 'sources' ? (
            <SourcesScreen
              feeds={feeds}
              catalogCount={catalogItems.length}
              companionStatus={companionStatus}
              settings={settings}
              hostStats={hostStats}
              updateState={updateState}
              accent={accent}
              onAddFeed={addFeedUrl}
              onRemoveFeed={removeFeedUrl}
              onRefreshFeeds={() => refreshAllFeeds()}
              onCheckUpdate={handleCheckUpdate}
              onToggleCompanion={handleToggleCompanion}
              onChangePin={handleChangePin}
              onNotify={showToast} />
          ) : null}

          {activeTab === 'settings' ? (
            <SettingsScreen
              settings={settings}
              feeds={feeds}
              companionStatus={companionStatus}
              hostStats={hostStats}
              logEntries={logEntries}
              accent={accent}
              onUpdateSettings={updateSettings}
              onAddFeed={addFeedUrl}
              onRemoveFeed={removeFeedUrl}
              onRefreshFeeds={() => refreshAllFeeds()}
              onToggleCompanion={handleToggleCompanion}
              onChangePin={handleChangePin}
              onClearLogs={() => {
                loggerRef.current?.clear();
                setLogEntries([]);
                showToast('Logs cleared.');
              }}
              onNotify={showToast} />
          ) : null}
        </View>

        <NarratorBar
          mode={settings.narratorMode || 'full'}
          message={narratorText}
          accent={accent}
          soundtrackOn={soundtrackOn}
          counterText={activeTab === 'store' ? counterText : ''} />

        {toast ? (
          <View
            className="absolute bottom-24 left-8 right-8 rounded-xl border-[1px] px-5 py-3 flex-row items-center justify-between"
            style={{backgroundColor: '#1b0f2ef0', borderColor: accent}}>
            <Text className="font-inter text-small text-ink">{toast}</Text>
            <Text className="font-inter text-micro" style={{color: accent}}>Goth Store 2.0.0</Text>
          </View>
        ) : null}

        {selectedItem ? (
          <DetailModal
            item={selectedItem}
            drives={drives}
            settings={settings}
            accent={accent}
            isFavorite={favorites.includes(selectedItem.id)}
            onToggleFavorite={toggleFavorite}
            onClose={() => setSelectedItem(null)}
            onQueue={handleQueue}
            onOpenRepo={repoUrl => {
              setSelectedItem(null);
              navigateBrowser(repoUrl, {pushHistory: true});
            }} />
        ) : null}
      </View>
    </FocusScope>
  );
}

function Root() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

AppRegistry.registerComponent('gothstore', () => Root);
