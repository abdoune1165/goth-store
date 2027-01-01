// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useState} from 'react';
import {FileSystem, ScrollView, Text, View} from '@ps5-react/core';
import {formatBytes} from '../../services/storage.js';
import {Badge, EmptyState, FocusButton} from '../components.jsx';

function parentDir(path) {
  const clean = String(path || '/data').replace(/\/+$/, '');
  if (!clean || clean === '/') return '/';
  const idx = clean.lastIndexOf('/');
  return idx <= 0 ? '/' : clean.slice(0, idx);
}

function entryName(item) {
  if (!item) return '';
  return item.name || String(item.path || '').split('/').pop() || '';
}

function safeReadDir(dir) {
  try {
    const raw = FileSystem.readDir(dir) || [];
    return raw
      .map(entry => {
        const name = entryName(entry);
        const isDir = Boolean(entry.isDirectory || entry.type === 'dir' || entry.dir);
        const path = entry.path || `${dir.replace(/\/+$/, '')}/${name}`;
        let size = Number(entry.size || 0);
        if (!isDir && !size) {
          try { size = Number(FileSystem.stat(path)?.size || 0); } catch {}
        }
        return {name, path, isDir, size};
      })
      .sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        const ax = a.name.toLowerCase();
        const bx = b.name.toLowerCase();
        return ax < bx ? -1 : ax > bx ? 1 : 0;
      })
      .slice(0, 120);
  } catch (err) {
    return {error: err?.message || String(err)};
  }
}

export function FileManagerScreen({drives, accent, onRunPayload, onInstallPkg, onNotify, onFocusInfo}) {
  const quickRoots = drives.length > 0
    ? drives.map(d => d.path)
    : ['/data', '/download0', '/mnt/usb0'];
  const [cwd, setCwd] = useState(quickRoots[0] || '/data');
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState('');

  function refreshDir(target = cwd) {
    const res = safeReadDir(target);
    if (res && !Array.isArray(res) && res.error) {
      setEntries([]);
      setError(res.error);
    } else {
      setEntries(Array.isArray(res) ? res : []);
      setError('');
    }
    setCwd(target);
  }

  useEffect(() => {
    refreshDir(cwd);
  }, []);

  function removePath(entry) {
    FileSystem.removeAsync(entry.path, {background: false})
      .then(() => {
        onNotify?.(`Removed ${entry.name}`);
        refreshDir(cwd);
      })
      .catch(err => onNotify?.(`Delete failed: ${err?.message || err}`));
  }

  return (
    <ScrollView className="flex-1 px-8 py-4">
      <View className="gap-4 pb-8">
        <View
          className="rounded-2xl border-[1px] p-4 flex-row items-center justify-between gap-4"
          style={{backgroundColor: '#10091ed8', borderColor: '#543570'}}>
          <View className="flex-1 gap-0.5">
            <Text className="font-inter text-title text-ink">File Manager</Text>
            <Text className="font-inter text-small" style={{color: accent}}>{cwd}</Text>
          </View>
          <View className="flex-row gap-2">
            <FocusButton label="▲ Up" accent={accent} onPress={() => refreshDir(parentDir(cwd))} />
            <FocusButton label="Refresh" primary accent={accent} onPress={() => refreshDir(cwd)} />
          </View>
        </View>

        <View className="flex-row flex-wrap gap-2">
          {quickRoots.map(r => (
            <FocusButton
              key={r}
              label={r}
              primary={cwd === r}
              accent={accent}
              onPress={() => refreshDir(r)}
              style={{paddingVertical: 6, paddingHorizontal: 14}} />
          ))}
          <FocusButton
            label="/data/homebrew"
            primary={cwd === '/data/homebrew'}
            accent={accent}
            onPress={() => refreshDir('/data/homebrew')}
            style={{paddingVertical: 6, paddingHorizontal: 14}} />
        </View>

        {error ? (
          <View
            className="rounded-xl border-[1px] p-4"
            style={{backgroundColor: '#3b0a1fe0', borderColor: '#fb7185'}}>
            <Text className="font-inter text-small" style={{color: '#fecdd3'}}>
              Could not list {cwd}: {error}
            </Text>
          </View>
        ) : null}

        {entries.length === 0 && !error ? (
          <EmptyState
            title="Folder is empty"
            body="Select another mounted root above or return up one directory."
            actionLabel="Go Up"
            onAction={() => refreshDir(parentDir(cwd))}
            accent={accent} />
        ) : (
          <View className="gap-2">
            {entries.map(entry => {
              const isElf = !entry.isDir && /\.(elf|bin)$/i.test(entry.name);
              const isPkg = !entry.isDir && /\.(pkg|fpkg)$/i.test(entry.name);
              return (
                <View
                  key={entry.path}
                  className="rounded-xl border-[1px] px-4 py-2.5 flex-row items-center justify-between gap-3"
                  style={{backgroundColor: '#130b22d4', borderColor: '#3c2758'}}>
                  <View className="flex-1 flex-row items-center gap-3">
                    <Badge
                      label={entry.isDir ? 'DIR' : isPkg ? 'PKG' : isElf ? 'ELF' : 'FILE'}
                      bg={entry.isDir ? '#2e1065' : isPkg ? '#0c3556' : isElf ? '#4c1d45' : '#181124'}
                      border={entry.isDir ? '#c084fc' : isPkg ? '#38bdf8' : isElf ? '#f43f5e' : '#543570'}
                      textColor="#faf5ff" />
                    <View className="flex-1">
                      <Text className="font-inter text-small text-ink" numberOfLines={1}>{entry.name}</Text>
                      <Text className="font-inter text-micro text-subtle">
                        {entry.isDir ? 'Directory' : formatBytes(entry.size)}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row gap-2">
                    {entry.isDir ? (
                      <FocusButton
                        label="Open"
                        primary
                        accent={accent}
                        onPress={() => {
                          onFocusInfo?.(`Opening folder ${entry.name}`);
                          refreshDir(entry.path);
                        }}
                        style={{paddingVertical: 5, paddingHorizontal: 14}} />
                    ) : null}
                    {isPkg ? (
                      <FocusButton
                        label="Install PKG"
                        primary
                        accent="#38bdf8"
                        onPress={() => onInstallPkg?.({name: entry.name, path: entry.path})}
                        style={{paddingVertical: 5, paddingHorizontal: 12}} />
                    ) : null}
                    {isElf ? (
                      <FocusButton
                        label="Run (9021)"
                        primary
                        accent={accent}
                        onPress={() => onRunPayload?.({name: entry.name, path: entry.path})}
                        style={{paddingVertical: 5, paddingHorizontal: 12}} />
                    ) : null}
                    {!entry.isDir ? (
                      <FocusButton
                        label="Delete"
                        danger
                        accent={accent}
                        onPress={() => removePath(entry)}
                        style={{paddingVertical: 5, paddingHorizontal: 12}} />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
