// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {ScrollView, Text, View} from '@ps5-react/core';
import {formatBytes} from '../../services/storage.js';
import {Badge, EmptyState, FocusButton, StorageBar} from '../components.jsx';

export function LibraryScreen({
  drives,
  installedItems,
  orphans,
  accent,
  onRescan,
  onRemoveItem,
  onRunPayload,
  onCleanOrphans,
}) {
  const orphanTotal = orphans.reduce((sum, o) => sum + (o.size || 0), 0);

  return (
    <ScrollView className="flex-1 px-8 py-5">
      <View className="gap-5 pb-10">
        {/* Header */}
        <View className="rounded-2xl border-[1px] border-edge bg-surface p-5 flex-row items-center justify-between gap-4">
          <View className="gap-1">
            <Text className="font-inter text-title text-ink">Library & Make Room</Text>
            <Text className="font-inter text-small text-muted">
              Scans homebrew/, GothStore/payloads/, and downloads/packages/ across mounted storage.
            </Text>
          </View>
          <View className="flex-row gap-2">
            <FocusButton label="Rescan Drives" primary accent={accent} onPress={onRescan} />
            {orphans.length > 0 ? (
              <FocusButton
                label={`Clean ${orphans.length} Orphan${orphans.length === 1 ? '' : 's'} (${formatBytes(orphanTotal)})`}
                danger
                onPress={onCleanOrphans}
                accent={accent} />
            ) : null}
          </View>
        </View>

        {/* Drives */}
        <View className="rounded-2xl border-[1px] border-edge bg-card p-5 gap-3">
          <Text className="font-inter text-heading text-ink">Mounted Storage</Text>
          {drives.map(d => (
            <View key={d.path} className="gap-1">
              <StorageBar label={d.label} free={d.free} total={d.total} accent={accent} />
              <Text className="font-inter text-micro text-subtle">
                {d.path} • {formatBytes(d.free)} free of {formatBytes(d.total)}
              </Text>
            </View>
          ))}
        </View>

        {/* Orphaned temp cleanup */}
        {orphans.length > 0 ? (
          <View className="rounded-2xl border-[1px] border-stream bg-surface p-5 gap-2.5">
            <View className="flex-row items-center justify-between">
              <Text className="font-inter text-heading text-stream">Reclaimable Temp Files</Text>
              <Badge label={formatBytes(orphanTotal)} bg="#451a03" border="#f59e0b" textColor="#fde68a" />
            </View>
            {orphans.map(o => (
              <View key={o.id} className="flex-row items-center justify-between py-1 border-t-[1px] border-edge">
                <View className="flex-1">
                  <Text className="font-inter text-small text-ink">{o.name}</Text>
                  <Text className="font-inter text-micro text-subtle">{o.reason} • {o.path}</Text>
                </View>
                <Text className="font-inter text-micro text-muted">{formatBytes(o.size)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Installed items */}
        <View className="gap-3">
          <Text className="font-inter text-heading text-ink">
            Installed Artifacts ({installedItems.length})
          </Text>
          {installedItems.length === 0 ? (
            <EmptyState
              title="No local artifacts found yet"
              body="Downloaded images in homebrew/, ELF payloads in GothStore/payloads/, and retained PKGs will appear here."
              actionLabel="Rescan Now"
              onAction={onRescan}
              accent={accent} />
          ) : (
            installedItems.map(item => (
              <View
                key={item.id}
                className="rounded-2xl border-[1px] border-edge bg-card p-4 flex-row items-center justify-between gap-4">
                <View className="flex-1 gap-1">
                  <View className="flex-row items-center gap-2">
                    <Badge
                      label={item.kind.toUpperCase()}
                      bg={item.kind === 'homebrew' ? '#064e3b' : item.kind === 'payload' ? '#2e1065' : '#0c4a6e'}
                      border={item.kind === 'homebrew' ? '#10b981' : item.kind === 'payload' ? '#a78bfa' : '#38bdf8'}
                      textColor="#f8fafc" />
                    <Badge label={item.format.toUpperCase()} />
                    <Text className="font-inter text-micro text-muted">{formatBytes(item.size)}</Text>
                  </View>
                  <Text className="font-inter text-body text-ink">{item.name}</Text>
                  <Text className="font-inter text-micro text-subtle">{item.path}</Text>
                </View>
                <View className="flex-row gap-2">
                  {item.kind === 'payload' ? (
                    <FocusButton
                      label="Run (9021)"
                      primary
                      accent={accent}
                      onPress={() => onRunPayload(item)} />
                  ) : null}
                  <FocusButton
                    label="Remove"
                    danger
                    accent={accent}
                    onPress={() => onRemoveItem(item)} />
                </View>
              </View>
            ))
          )}
        </View>
      </View>
    </ScrollView>
  );
}
