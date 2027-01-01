// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// Mock @ps5-react/core module for Node unit tests.

export const mockState = {
  files: new Map(),
  dirs: new Set(['/download0', '/data', '/data/homebrew', '/mnt/usb0', '/mnt/usb0/homebrew']),
  disk: new Map([
    ['/download0', {total: 10 * 1024 ** 3, free: 4 * 1024 ** 3}],
    ['/data', {total: 500 * 1024 ** 3, free: 200 * 1024 ** 3}],
    ['/mnt/usb0', {total: 128 * 1024 ** 3, free: 80 * 1024 ** 3}],
  ]),
  httpHandler: async url => ({status: 200, ok: true, url, headers: {}, text: async () => '', json: async () => ({})}),
  downloadHandler: () => makeImmediateTask({state: 'completed'}),
  extractHandler: () => makeImmediateTask({state: 'completed'}),
  inspectHandler: () => ({kind: 'zip', refusal: ''}),
  pkgHandler: () => makeImmediateTask({state: 'completed', status: 'playable'}),
  serverState: {state: 'stopped', error: '', port: 0, address: '', streams: 0},
  serverResponses: [],
  serverRequests: [],
  rateLimit: 0,
  ledColor: '',
  keepAwake: false,
  removedAsync: [],
  renamed: [],
  notifications: [],
  reset() {
    this.files.clear();
    this.dirs = new Set(['/download0', '/data', '/data/homebrew', '/mnt/usb0', '/mnt/usb0/homebrew']);
    this.removedAsync = [];
    this.renamed = [];
    this.notifications = [];
    this.serverResponses = [];
    this.serverRequests = [];
    this.rateLimit = 0;
    this.ledColor = '';
    this.keepAwake = false;
    this.serverState = {state: 'stopped', error: '', port: 0, address: '', streams: 0};
    this.downloadHandler = () => makeImmediateTask({state: 'completed'});
    this.extractHandler = () => makeImmediateTask({state: 'completed'});
    this.inspectHandler = () => ({kind: 'zip', refusal: ''});
    this.pkgHandler = () => makeImmediateTask({state: 'completed', status: 'playable'});
    this.httpHandler = async url => ({status: 200, ok: true, url, headers: {}, text: async () => '', json: async () => ({})});
  },
};

export function makeImmediateTask(result = {state: 'completed'}, {rejectWith = null, progress = []} = {}) {
  const listeners = new Set();
  let cancelled = false;
  const done = new Promise((resolve, reject) => {
    setTimeout(() => {
      if (cancelled) {
        const err = new Error('cancelled');
        err.name = 'AbortError';
        reject(err);
        return;
      }
      for (const snap of progress) {
        for (const fn of listeners) fn(snap);
      }
      if (rejectWith) reject(rejectWith);
      else resolve(result);
    }, 5);
  });
  done.catch(() => {});
  return {
    id: Math.floor(Math.random() * 1e6),
    done,
    snapshot: result,
    cancel() { cancelled = true; },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const FileSystem = {
  appDir: '/app0',
  dataDir: '/download0',
  tempDir: '/temp0',
  exists: p => mockState.files.has(p) || mockState.dirs.has(p),
  stat: p => {
    if (mockState.dirs.has(p)) return {name: p.split('/').pop(), isDirectory: true, isFile: false, size: 0, modified: 1};
    if (mockState.files.has(p)) return {name: p.split('/').pop(), isDirectory: false, isFile: true, size: mockState.files.get(p).length, modified: 2};
    return null;
  },
  readFile: p => {
    if (!mockState.files.has(p)) throw new Error(`ENOENT: ${p}`);
    return mockState.files.get(p);
  },
  writeFile: (p, text) => { mockState.files.set(p, String(text)); },
  appendFile: (p, text) => { mockState.files.set(p, (mockState.files.get(p) || '') + String(text)); },
  mkdir: p => { mockState.dirs.add(p); },
  rename: (from, to) => {
    mockState.renamed.push([from, to]);
    if (mockState.files.has(from)) {
      mockState.files.set(to, mockState.files.get(from));
      mockState.files.delete(from);
    } else if (mockState.dirs.has(from)) {
      mockState.dirs.add(to);
      mockState.dirs.delete(from);
    }
  },
  remove: p => { mockState.files.delete(p); mockState.dirs.delete(p); },
  removeAsync: async (p, opts) => {
    mockState.removedAsync.push({path: p, opts});
    mockState.files.delete(p);
    mockState.dirs.delete(p);
  },
  readDir: dir => {
    const prefix = dir.replace(/\/+$/, '') + '/';
    const seen = new Map();
    for (const d of mockState.dirs) {
      if (!d.startsWith(prefix) || d === dir) continue;
      const rest = d.slice(prefix.length).split('/')[0];
      if (rest) seen.set(rest, {name: rest, isDirectory: true, isFile: false, size: 0, modified: 10});
    }
    for (const [f, content] of mockState.files.entries()) {
      if (!f.startsWith(prefix)) continue;
      const rest = f.slice(prefix.length);
      if (rest.includes('/')) continue;
      seen.set(rest, {name: rest, isDirectory: false, isFile: true, size: content.length, modified: 20});
    }
    return [...seen.values()];
  },
  mounts: () => [
    {device: 'internal', path: '/data', type: 'ufs'},
    {device: 'usb', path: '/mnt/usb0', type: 'exfat'},
  ],
  mountsAsync: async () => FileSystem.mounts(),
  diskUsage: p => mockState.disk.get(p) || {total: 10 * 1024 ** 3, free: 4 * 1024 ** 3},
  diskUsageAsync: async p => FileSystem.diskUsage(p),
};

export const Http = {
  request: (url, opts) => mockState.httpHandler(url, opts),
};

export const Downloads = {
  enqueue: opts => mockState.downloadHandler(opts),
  setRateLimit: bps => { mockState.rateLimit = bps; },
  transportVersion: 24,
};

export const Archives = {
  inspect: sources => mockState.inspectHandler(sources),
  extract: opts => mockState.extractHandler(opts),
  streams: true,
};

export const Packages = {
  install: opts => mockState.pkgHandler(opts),
};

export const Controller = {
  setLightBar: c => { mockState.ledColor = c; },
  resetLightBar: () => { mockState.ledColor = ''; },
};

export const Power = {
  keepAwake: on => { mockState.keepAwake = Boolean(on); },
};

export const Notifications = {
  show: (title, msg) => { mockState.notifications.push({title, msg}); return true; },
};

export const LocalServer = {
  start: ({ports, pin, page}) => {
    mockState.serverState = {state: 'listening', error: '', port: ports[0], address: '192.168.1.50', streams: 0, pin, page};
  },
  stop: () => { mockState.serverState = {state: 'stopped', error: '', port: 0, address: '', streams: 0}; },
  status: () => ({...mockState.serverState}),
  poll: () => mockState.serverRequests.splice(0),
  respond: (id, status, type, body) => { mockState.serverResponses.push({id, status, type, body}); return true; },
  push: () => 0,
};
