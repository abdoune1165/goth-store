// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {useMemo, useState} from 'react';
import {FocusScope, ScrollView, Text, View, useIsFocused} from '@ps5-react/core';
import {CATEGORIES} from '../../services/constants.js';
import {classifyInstallMode, formatBytes} from '../../services/storage.js';
import {Badge, EmptyState, FocusButton, KpiCard} from '../components.jsx';
import {modeColors} from '../theme.js';

function CatalogCard({item, accent, onSelect, autoFocus = false}) {
  const primary = item.releases?.[0];
  const info = classifyInstallMode(primary?.format || 'binary');
  const colors = modeColors(info.mode);
  return (
    <View
      focusable
      autoFocus={autoFocus}
      onPress={() => onSelect(item)}
      className="w-[376px] rounded-2xl border-[2px] bg-card p-5 gap-3"
      style={({focused}) => ({
        borderColor: focused ? accent : '#2f2144',
        backgroundColor: focused ? '#28193d' : '#181124',
      })}>
      <View className="flex-row items-center justify-between gap-2">
        <Badge label={info.badge} bg={colors.bg} border={colors.border} textColor={colors.text} />
        <Text className="font-inter text-micro text-muted">
          {primary?.version || 'latest'} • {formatBytes(primary?.sizeBytes || 0)}
        </Text>
      </View>
      <View className="gap-1">
        <Text className="font-inter text-heading text-ink">{item.title}</Text>
        <Text className="font-inter text-micro text-subtle">
          {item.developer} • {(item.category || 'utility').toUpperCase()}{item.license ? ` • ${item.license}` : ''}
        </Text>
      </View>
      <Text className="font-inter text-small text-muted">
        {(item.summary || '').slice(0, 118)}{(item.summary || '').length > 118 ? '…' : ''}
      </Text>
      <View className="flex-row items-center justify-between pt-2 border-t-[1px] border-edge">
        <Text className="font-inter text-micro" style={{color: accent}}>
          {item.releases?.length || 1} asset{(item.releases?.length || 1) === 1 ? '' : 's'}
        </Text>
        <CardActionHint />
      </View>
    </View>
  );
}

function CardActionHint() {
  const focused = useIsFocused();
  return (
    <Text className="font-inter text-micro" style={{color: focused ? '#faf5ff' : '#7d6e96'}}>
      Inspect & Queue ›
    </Text>
  );
}

export function DiscoverScreen({
  items,
  drives,
  activeQueueCount,
  healthyHostsCount,
  singleStorage,
  accent,
  onSelectItem,
  onOpenBrowser,
  onOpenQueue,
  onRefreshFeeds,
}) {
  const [category, setCategory] = useState('all');

  const filtered = useMemo(() => {
    if (category === 'all') return items;
    if (category === 'feeds') return items.filter(i => i.feedSource && i.feedSource !== 'starter');
    return items.filter(i => (i.category || '').toLowerCase() === category);
  }, [items, category]);

  const bestDrive = drives[0];
  const spotlight = items.find(i => i.featured) || items[0];

  return (
    <ScrollView className="flex-1 px-8 py-5">
      <View className="gap-5 pb-10">
        {/* Hero spotlight */}
        <View
          className="rounded-3xl border-[1px] border-edge-strong p-6 flex-row items-center justify-between gap-6"
          style={{backgroundColor: '#110c19d8'}}>
          <View className="flex-1 gap-2">
            <View className="flex-row items-center gap-2">
              <Badge label="★ GOTH STORE • NOCTURNE" bg="#3b0a1f" border={accent} textColor="#fecdd3" />
              <Badge
                label={singleStorage ? '1× DIRECT PIPELINE ACTIVE' : 'STANDARD MODE'}
                bg={singleStorage ? '#092e2b' : '#1f1530'}
                border={singleStorage ? '#2dd4bf' : '#543570'}
                textColor={singleStorage ? '#99f6e4' : '#e9d5ff'} />
            </View>
            <Text className="font-inter text-hero text-ink">
              Dark aesthetic. Zero double storage.
            </Text>
            <Text className="font-inter text-small text-muted">
              Resilient parallel transfers, retry/mirror failover, and SHA-256 checks paired with direct-to-homebrew routing and a controller-first link browser. Built for PS5 firmware up to 14.42.
            </Text>
            <View className="flex-row gap-3 mt-2">
              <FocusButton
                label="Open Link Browser"
                primary
                accent={accent}
                onPress={onOpenBrowser} />
              {spotlight ? (
                <FocusButton
                  label={`Inspect ${spotlight.title}`}
                  accent={accent}
                  onPress={() => onSelectItem(spotlight)} />
              ) : null}
              <FocusButton
                label="Refresh Feeds"
                accent={accent}
                onPress={onRefreshFeeds} />
            </View>
          </View>
        </View>

        {/* Live KPI Strip */}
        <View className="flex-row gap-3">
          <KpiCard
            label="Primary Free Space"
            value={bestDrive ? formatBytes(bestDrive.free) : '—'}
            sub={bestDrive?.label || 'No mounts detected'}
            color="#10b981" />
          <KpiCard
            label="Active Queue"
            value={String(activeQueueCount)}
            sub={activeQueueCount ? 'Heap-safe serialized pipeline' : 'Idle — ready'}
            color={accent} />
          <KpiCard
            label="Catalog Items"
            value={String(items.length)}
            sub="Starter + custom JSON feeds"
            color="#a78bfa" />
          <KpiCard
            label="Tracked Hosts"
            value={String(healthyHostsCount)}
            sub="Circuit-breaker monitored"
            color="#fbbf24" />
        </View>

        {/* Category filter bar */}
        <FocusScope row>
          <View className="flex-row flex-wrap gap-2">
            {CATEGORIES.map(cat => (
              <FocusButton
                key={cat.id}
                label={cat.label}
                primary={cat.id === category}
                accent={accent}
                onPress={() => setCategory(cat.id)} />
            ))}
          </View>
        </FocusScope>

        {/* Catalog grid */}
        {filtered.length === 0 ? (
          <EmptyState
            title="No entries in this category"
            body="Add an open-source JSON catalog feed in Settings, or use the built-in Browser to open GitHub Releases or direct HTTP links."
            actionLabel="Open Browser"
            onAction={onOpenBrowser}
            accent={accent} />
        ) : (
          <View className="flex-row flex-wrap gap-4">
            {filtered.map((item, idx) => (
              <CatalogCard
                key={item.id}
                item={item}
                accent={accent}
                autoFocus={idx === 0 && activeQueueCount === 0}
                onSelect={onSelectItem} />
            ))}
          </View>
        )}

        <View className="rounded-2xl border-[1px] border-edge bg-surface p-4 flex-row items-center justify-between">
          <Text className="font-inter text-micro text-subtle">
            Only download homebrew, freeware, or backups you legally own or have permission to access.
          </Text>
          <FocusButton label="View Queue" onPress={onOpenQueue} accent={accent} />
        </View>
      </View>
    </ScrollView>
  );
}
