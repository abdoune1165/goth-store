// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {useMemo, useState} from 'react';
import {FocusScope, Image, Text, View, useIsFocused} from '@ps5-react/core';
import {CATEGORIES} from '../../services/constants.js';
import {formatBytes} from '../../services/storage.js';
import {resolveTitleIcon} from '../icons.js';
import {promptText} from '../KeyboardPrompt.jsx';
import {FocusButton} from '../components.jsx';

const COLS = 7;
const ROWS = 3;
const PAGE_SIZE = COLS * ROWS;
const SORTS = [
  {id: 'featured', label: 'Featured'},
  {id: 'name', label: 'A–Z'},
  {id: 'size', label: 'Size'},
  {id: 'category', label: 'Category'},
];

function catBadge(item) {
  const c = String(item.category || '').toLowerCase();
  const rel = item.releases && item.releases[0];
  if (rel && (rel.format === 'binary' || /\.elf$/i.test(rel.filename || ''))) {
    return {label: '1× PAYLOAD', bg: '#4c1d45e6', text: '#fecdd3'};
  }
  if (c === 'games') return {label: 'GAME', bg: '#4a126ee6', text: '#f5d0fe'};
  if (c === 'emulators') return {label: 'EMU', bg: '#1e1b4be6', text: '#c7d2fe'};
  if (c === 'media') return {label: 'MEDIA', bg: '#5b1442e6', text: '#fbcfe8'};
  if (c === 'streaming') return {label: 'STREAM', bg: '#0c3556e6', text: '#bae6fd'};
  if (c === 'apps') return {label: 'APP', bg: '#2e1065e6', text: '#ddd6fe'};
  if (c === 'tools') return {label: 'TOOL', bg: '#422006e6', text: '#fde68a'};
  if (c === 'system') return {label: 'SYS', bg: '#083344e6', text: '#99f6e4'};
  return {label: 'FEED', bg: '#1f1530e6', text: '#e9d5ff'};
}

function TileCaption({title, sub}) {
  const focused = useIsFocused();
  return (
    <View
      className="px-2 py-1.5"
      style={{backgroundColor: focused ? '#1a0c2ee8' : '#090512d8'}}>
      <Text
        className="font-inter text-small"
        numberOfLines={1}
        style={{color: focused ? '#ffffff' : '#f3e8ff'}}>
        {title}
      </Text>
      {sub ? (
        <Text
          className="font-inter text-micro"
          numberOfLines={1}
          style={{color: focused ? '#e9d5ff' : '#9c8bb8'}}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

function PosterTile({item, accent, isFav, onPress, onFocusItem, index}) {
  const icon = resolveTitleIcon(item);
  const badge = catBadge(item);
  const rel = item.releases && item.releases[0];
  const extraCount = item.releases && item.releases.length > 1 ? `+${item.releases.length - 1}` : '';
  const sizeLabel = rel && rel.sizeBytes > 0 ? formatBytes(rel.sizeBytes) : item.titleId || '';

  return (
    <View
      focusable
      autoFocus={index === 0}
      focusKey={`tile-${item.id}`}
      onFocus={() => onFocusItem?.(item, index)}
      onPress={() => onPress(item)}
      className="rounded-2xl overflow-hidden border-[2px] relative"
      style={({focused, pressed}) => ({
        width: 248,
        height: 230,
        backgroundColor: '#120a20e8',
        borderColor: focused ? '#f5d0fe' : isFav ? '#fbbf24aa' : `${accent}40`,
        opacity: pressed ? 0.88 : 1,
      })}>
      <Image
        source={icon}
        resizeMode="cover"
        style={{position: 'absolute', left: 0, top: 0, width: 244, height: 180}} />

      <View
        className="absolute left-2 top-2 px-2 py-0.5 rounded-md border-[1px]"
        style={{backgroundColor: badge.bg, borderColor: `${badge.text}55`}}>
        <Text className="font-inter text-micro" style={{color: badge.text}}>{badge.label}</Text>
      </View>

      {isFav || extraCount || item.titleId ? (
        <View
          className="absolute right-2 top-2 px-1.5 py-0.5 rounded-md"
          style={{backgroundColor: isFav ? '#451a03e6' : '#090512d6'}}>
          <Text className="font-inter text-micro" style={{color: isFav ? '#fde68a' : '#e9d5ff'}}>
            {isFav ? '★ ' : ''}{extraCount || item.titleId}
          </Text>
        </View>
      ) : null}

      <View className="absolute left-0 bottom-0 w-full">
        <TileCaption title={item.title} sub={`${item.developer || 'Open Source'}${sizeLabel ? ` • ${sizeLabel}` : ''}`} />
      </View>
    </View>
  );
}

export function StoreScreen({
  items,
  favorites = [],
  activeCategory,
  onSelectCategory,
  searchQuery,
  onChangeSearch,
  sortMode = 'featured',
  onCycleSort,
  accent,
  onSelectItem,
  onFocusItem,
  onOpenBrowser,
  onUpdateCounter,
  onNotify,
}) {
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = String(searchQuery || '').trim().toLowerCase();
    const favSet = new Set(favorites);
    let list = items.filter(item => {
      if (activeCategory === 'favorites' && !favSet.has(item.id)) return false;
      if (activeCategory !== 'all' && activeCategory !== 'favorites' && item.category !== activeCategory) return false;
      if (!q) return true;
      return (
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.titleId || '').toLowerCase().includes(q) ||
        String(item.developer || '').toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q) ||
        String(item.summary || '').toLowerCase().includes(q)
      );
    });
    list = list.slice();
    if (sortMode === 'name') {
      list.sort((a, b) => {
        const ax = String(a.title || '').toLowerCase();
        const bx = String(b.title || '').toLowerCase();
        return ax < bx ? -1 : ax > bx ? 1 : 0;
      });
    } else if (sortMode === 'size') {
      list.sort((a, b) => {
        const sa = (a.releases && a.releases[0] && a.releases[0].sizeBytes) || 0;
        const sb = (b.releases && b.releases[0] && b.releases[0].sizeBytes) || 0;
        return sb - sa;
      });
    } else if (sortMode === 'category') {
      list.sort((a, b) => {
        const ac = String(a.category || '').toLowerCase();
        const bc = String(b.category || '').toLowerCase();
        if (ac !== bc) return ac < bc ? -1 : 1;
        const ax = String(a.title || '').toLowerCase();
        const bx = String(b.title || '').toLowerCase();
        return ax < bx ? -1 : ax > bx ? 1 : 0;
      });
    }
    return list;
  }, [items, favorites, activeCategory, searchQuery, sortMode]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  // Split into rows of 7 so FocusScope row layout matches Pegasus grid visually & navigationally
  const rows = [];
  for (let r = 0; r < pageItems.length; r += COLS) {
    rows.push(pageItems.slice(r, r + COLS));
  }

  async function handleSearchPrompt() {
    const raw = await promptText({
      title: 'Search Title, ID, or Developer',
      initial: searchQuery || '',
      placeholder: 'e.g. RetroArch, Doom, PPSA99...',
      maxLength: 64,
      enter: 'search',
    });
    if (raw !== null) {
      onChangeSearch(raw.trim());
      setPage(0);
    } else {
      onNotify?.('System keyboard unavailable here — use Browser or Phone Companion.');
    }
  }

  function handleAction(action) {
    if (action === 'triangle') {
      handleSearchPrompt();
      return true;
    }
    if (action === 'l2' || action === 'r2') {
      const idx = CATEGORIES.findIndex(c => c.id === activeCategory);
      const next = action === 'r2'
        ? (idx + 1) % CATEGORIES.length
        : (idx - 1 + CATEGORIES.length) % CATEGORIES.length;
      onSelectCategory(CATEGORIES[next].id);
      setPage(0);
      return true;
    }
    return false;
  }

  const sortObj = SORTS.find(s => s.id === sortMode) || SORTS[0];

  return (
    <FocusScope onAction={handleAction}>
      <View className="flex-1 px-8 py-3 gap-3">
        {/* Pegasus-style Search + L2/R2 Filter Pills + Options bar */}
        <View className="flex-row items-center justify-between gap-3">
          <View
            focusable
            focusKey="store-search"
            onPress={handleSearchPrompt}
            className="flex-row items-center justify-between gap-3 px-4 py-2 rounded-xl border-[2px]"
            style={({focused}) => ({
              width: 318,
              backgroundColor: focused ? '#2a1a44e8' : '#120a20cc',
              borderColor: focused ? '#f5d0fe' : `${accent}66`,
            })}>
            <Text className="font-inter text-small" numberOfLines={1} style={{color: searchQuery ? '#faf5ff' : '#a997c4'}}>
              {searchQuery ? `Search: ${searchQuery}` : 'Search title or ID'}
            </Text>
            <Text className="font-inter text-small" style={{color: accent}}>△</Text>
          </View>

          <View className="flex-row items-center gap-1.5 flex-1 justify-center">
            <View className="px-2 py-1 rounded-md border-[1px]" style={{backgroundColor: '#191028cc', borderColor: '#543570'}}>
              <Text className="font-inter text-micro" style={{color: '#d8b4fe'}}>L2</Text>
            </View>
            <View className="flex-row items-center gap-1 rounded-xl border-[1px] px-1.5 py-1" style={{backgroundColor: '#0e071acc', borderColor: '#4c326e'}}>
              {CATEGORIES.map(cat => {
                const active = cat.id === activeCategory;
                return (
                  <View
                    key={cat.id}
                    focusable
                    focusKey={`cat-${cat.id}`}
                    onPress={() => {
                      onSelectCategory(cat.id);
                      setPage(0);
                    }}
                    className="px-2.5 py-1 rounded-lg border-[1px]"
                    style={({focused}) => ({
                      backgroundColor: active ? accent : focused ? '#2d1c47' : 'transparent',
                      borderColor: focused ? '#ffffff' : 'transparent',
                    })}>
                    <Text
                      className="font-inter text-micro"
                      style={{color: active ? '#09050f' : '#e9d5ff'}}>
                      {cat.label}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View className="px-2 py-1 rounded-md border-[1px]" style={{backgroundColor: '#191028cc', borderColor: '#543570'}}>
              <Text className="font-inter text-micro" style={{color: '#d8b4fe'}}>R2</Text>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            {searchQuery ? (
              <FocusButton
                label="Clear"
                onPress={() => { onChangeSearch(''); setPage(0); }}
                accent={accent}
                style={{paddingVertical: 6, paddingHorizontal: 12}} />
            ) : null}
            <FocusButton
              label={`Sort: ${sortObj.label} ▼`}
              onPress={() => { onCycleSort?.(); setPage(0); }}
              accent={accent}
              style={{paddingVertical: 6, paddingHorizontal: 12}} />
          </View>
        </View>

        {/* 7x3 Poster Grid */}
        {pageItems.length === 0 ? (
          <View
            className="flex-1 rounded-3xl border-[1px] items-center justify-center gap-3"
            style={{backgroundColor: '#0e071ac8', borderColor: '#543570'}}>
            <Text className="font-inter text-title text-ink">No matching titles found</Text>
            <Text className="font-inter text-small text-muted">
              Try another category, clear search, or add a custom JSON catalog feed in Sources.
            </Text>
            <View className="flex-row gap-3 mt-1">
              {searchQuery ? (
                <FocusButton label="Clear Search" primary accent={accent} onPress={() => onChangeSearch('')} />
              ) : null}
              <FocusButton label="Open Browser" accent={accent} onPress={onOpenBrowser} />
            </View>
          </View>
        ) : (
          <View className="flex-1 flex-col justify-between gap-2">
            <View className="flex-col gap-3">
              {rows.map((row, rIdx) => (
                <View key={`row-${safePage}-${rIdx}`} className="flex-row gap-3.5">
                  {row.map((item, cIdx) => {
                    const globalIdx = start + rIdx * COLS + cIdx;
                    return (
                      <PosterTile
                        key={item.id}
                        item={item}
                        isFav={favorites.includes(item.id)}
                        index={rIdx * COLS + cIdx}
                        accent={accent}
                        onPress={onSelectItem}
                        onFocusItem={it => {
                          onFocusItem?.(it);
                          onUpdateCounter?.(`${globalIdx + 1} / ${filtered.length}`);
                        }} />
                    );
                  })}
                </View>
              ))}
            </View>

            {totalPages > 1 ? (
              <View className="flex-row items-center justify-between pt-1">
                <FocusButton
                  label="◀ Prev Page"
                  onPress={() => setPage(p => (p - 1 + totalPages) % totalPages)}
                  accent={accent}
                  style={{paddingVertical: 5, paddingHorizontal: 14}} />
                <Text className="font-inter text-micro" style={{color: '#d8b4fe'}}>
                  Page {safePage + 1} of {totalPages}  •  Showing {start + 1}–{start + pageItems.length} of {filtered.length} open-source titles
                </Text>
                <FocusButton
                  label="Next Page ▶"
                  onPress={() => setPage(p => (p + 1) % totalPages)}
                  accent={accent}
                  style={{paddingVertical: 5, paddingHorizontal: 14}} />
              </View>
            ) : null}
          </View>
        )}
      </View>
    </FocusScope>
  );
}
