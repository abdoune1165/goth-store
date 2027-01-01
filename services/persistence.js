// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {FileSystem} from '@ps5-react/core';

export function stateDir() {
  return `${FileSystem.dataDir}/gothstore`;
}

export function ensureDir(path) {
  try {
    if (!FileSystem.exists(path)) FileSystem.mkdir(path, {recursive: true});
    return true;
  } catch {
    return false;
  }
}

export function readJsonSafe(path, fallback) {
  try {
    if (!FileSystem.exists(path)) return fallback;
    const raw = FileSystem.readFile(path);
    if (!raw || !raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(path, data) {
  try {
    const slash = path.lastIndexOf('/');
    if (slash > 0) ensureDir(path.slice(0, slash));
    const tmp = `${path}.tmp`;
    const text = JSON.stringify(data, null, 2) + '\n';
    FileSystem.writeFile(tmp, text, {sync: true});
    FileSystem.rename(tmp, path);
    return true;
  } catch {
    return false;
  }
}

export function createStore(baseDir = stateDir()) {
  const writable = ensureDir(baseDir);
  const memory = new Map();
  return {
    baseDir,
    writable,
    path: name => `${baseDir}/${name}`,
    load: (name, fallback) => {
      const diskVal = readJsonSafe(`${baseDir}/${name}`, undefined);
      if (diskVal !== undefined) return diskVal;
      return memory.has(name) ? memory.get(name) : fallback;
    },
    save: (name, data) => {
      memory.set(name, data);
      return writeJsonAtomic(`${baseDir}/${name}`, data);
    },
  };
}
