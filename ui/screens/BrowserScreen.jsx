// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {useState} from 'react';
import {FocusScope, Linking, ScrollView, Text, View} from '@ps5-react/core';
import {classifyInstallMode, formatBytes} from '../../services/storage.js';
import {Badge, EmptyState, FocusButton} from '../components.jsx';
import {promptText} from '../KeyboardPrompt.jsx';
import {modeColors} from '../theme.js';

export function BrowserScreen({
  browserState,
  bookmarks,
  windowBlockerEnabled = true,
  totalWindowsBlocked = 0,
  blockedLog = [],
  accent,
  onToggleWindowBlocker,
  onNavigate,
  onBack,
  onForward,
  onReload,
  onToggleBookmark,
  onQueueLink,
  onNotify,
}) {
  const [downloadsOnly, setDownloadsOnly] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  const {url, loading, error, page, canBack, canForward} = browserState;

  const isBookmarked = Boolean(url && bookmarks.some(b => b.url === url));
  const pageBlocked = page?.blockedCount || 0;

  async function handleAddressPress() {
    const typed = await promptText({
      title: 'Open URL in Goth Store Browser',
      text: url || 'https://',
      placeholder: 'https://github.com/owner/repo/releases',
      maxLength: 1024,
      type: 'url',
      enter: 'go',
    });
    if (typed && typed.trim()) {
      onNavigate(typed.trim());
    } else if (typed === null) {
      onNotify?.('System keyboard unavailable here — pick a bookmark or use the Phone Companion.');
    }
  }

  function handleSystemBrowser() {
    if (!url) return;
    try {
      Linking.openURL(url);
      onNotify?.('Opened page in PS5 system browser.');
    } catch (err) {
      onNotify?.(`System browser error: ${err?.message || err}`);
    }
  }

  const downloadItems = page?.downloads || [];
  const navLinks = page?.links || [];

  return (
    <ScrollView className="flex-1 px-8 py-4">
      <View className="gap-4 pb-10">
        {/* Toolbar with Overdrive/Pegasus-style "Windows blocked: N" shield readout */}
        <View
          className="rounded-2xl border-[1px] p-4 gap-3"
          style={{backgroundColor: '#10091ed8', borderColor: '#543570'}}>
          <FocusScope row>
            <View className="flex-row items-center gap-2">
              <FocusButton label="‹ Back" onPress={onBack} accent={accent} />
              <FocusButton label="Fwd ›" onPress={onForward} accent={accent} />
              <FocusButton label="Reload" onPress={onReload} accent={accent} />
              <View
                focusable
                autoFocus
                onPress={handleAddressPress}
                className="flex-1 px-4 py-2 rounded-xl border-[2px]"
                style={({focused}) => ({
                  borderColor: focused ? '#f5d0fe' : '#4c326e',
                  backgroundColor: focused ? '#2a1a44' : '#0b0614',
                })}>
                <Text className="font-inter text-small text-ink" numberOfLines={1}>
                  {url || 'Press Cross to enter an http(s) URL…'}
                </Text>
              </View>
              <FocusButton
                label={isBookmarked ? '★ Saved' : '☆ Save'}
                primary={isBookmarked}
                accent={accent}
                onPress={() => url && onToggleBookmark({url, title: page?.title || url})} />
              <FocusButton
                label="System Browser"
                accent={accent}
                onPress={handleSystemBrowser} />
            </View>
          </FocusScope>

          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <View
                className="px-3 py-1 rounded-full border-[1px]"
                style={{
                  backgroundColor: windowBlockerEnabled ? '#092e2b' : '#3b0a1f',
                  borderColor: windowBlockerEnabled ? '#2dd4bf' : '#fb7185',
                }}>
                <Text
                  className="font-inter text-micro"
                  style={{color: windowBlockerEnabled ? '#99f6e4' : '#fecdd3'}}>
                  Windows blocked: {totalWindowsBlocked}{pageBlocked > 0 ? ` (+${pageBlocked} on page)` : ''}
                </Text>
              </View>
              <FocusButton
                label={windowBlockerEnabled ? 'Shield: ON' : 'Shield: OFF'}
                primary={windowBlockerEnabled}
                accent={windowBlockerEnabled ? '#2dd4bf' : accent}
                onPress={onToggleWindowBlocker}
                style={{paddingVertical: 4, paddingHorizontal: 12}} />
              {blockedLog.length > 0 ? (
                <FocusButton
                  label={showBlocked ? 'Hide Log' : 'View Log'}
                  accent={accent}
                  onPress={() => setShowBlocked(p => !p)}
                  style={{paddingVertical: 4, paddingHorizontal: 12}} />
              ) : null}
            </View>
            <FocusButton
              label={downloadsOnly ? 'Downloads Only' : 'All Links'}
              primary={downloadsOnly}
              accent={accent}
              onPress={() => setDownloadsOnly(prev => !prev)}
              style={{paddingVertical: 4, paddingHorizontal: 12}} />
          </View>

          {showBlocked && blockedLog.length > 0 ? (
            <View
              className="rounded-xl border-[1px] p-3 gap-1"
              style={{backgroundColor: '#0c0716', borderColor: '#4c326e'}}>
              <Text className="font-inter text-micro" style={{color: accent}}>
                Recent Blocked Popups, Redirects & Ad Windows
              </Text>
              {blockedLog.slice(0, 8).map((item, idx) => (
                <Text key={`blk-${idx}`} className="font-inter text-micro text-muted" numberOfLines={1}>
                  • [{item.kind}] {item.host} — {item.reason}
                </Text>
              ))}
            </View>
          ) : null}
        </View>

        {/* Bookmarks row */}
        <FocusScope row>
          <View className="flex-row flex-wrap gap-2">
            {bookmarks.map(bm => (
              <FocusButton
                key={bm.id || bm.url}
                label={bm.title}
                onPress={() => onNavigate(bm.url)}
                accent={accent}
                style={{paddingVertical: 6, paddingHorizontal: 14}} />
            ))}
          </View>
        </FocusScope>

        {loading ? (
          <View
            className="rounded-2xl border-[1px] p-6 items-center"
            style={{backgroundColor: '#120a22de', borderColor: '#4c326e'}}>
            <Text className="font-inter text-body" style={{color: accent}}>
              Fetching and scanning page with Window Blocker…
            </Text>
            <Text className="font-inter text-micro text-muted mt-1">{url}</Text>
          </View>
        ) : null}

        {error ? (
          <View
            className="rounded-2xl border-[1px] p-5 gap-2"
            style={{backgroundColor: '#2a0b1ae0', borderColor: '#fb7185'}}>
            <Text className="font-inter text-heading" style={{color: '#fca5a5'}}>Could not load page</Text>
            <Text className="font-inter text-small text-muted">{error}</Text>
            <View className="flex-row gap-2 mt-1">
              <FocusButton label="Retry" primary accent={accent} onPress={onReload} />
              <FocusButton label="Open in System Browser" accent={accent} onPress={handleSystemBrowser} />
            </View>
          </View>
        ) : null}

        {!loading && !error && !page ? (
          <EmptyState
            title="Built-in Browser + Window Blocker"
            body="Select a bookmark above or enter any GitHub Releases or direct download URL. Popups, meta-refresh redirects, script hijacks, ad iframes, and ad shorteners are blocked automatically and counted above."
            actionLabel="Open Goth Store Releases"
            onAction={() => onNavigate('https://github.com/abdoune1165/goth-store/releases')}
            accent={accent} />
        ) : null}

        {!loading && page ? (
          <View className="gap-4">
            <View
              className="rounded-2xl border-[1px] p-5 gap-1.5"
              style={{backgroundColor: '#10091ed8', borderColor: '#543570'}}>
              <View className="flex-row items-center gap-2">
                <Badge label={page.kind === 'github-releases' ? 'GITHUB API' : page.kind.toUpperCase()} bg="#083344" border={accent} textColor="#cffafe" />
                <Badge label={`${downloadItems.length} downloads`} bg="#064e3b" border="#10b981" textColor="#a7f3d0" />
                <Badge label={`${navLinks.length} links`} />
                {pageBlocked > 0 ? (
                  <Badge label={`${pageBlocked} blocked`} bg="#3b0a1f" border="#fb7185" textColor="#fecdd3" />
                ) : null}
                {canBack ? <Text className="font-inter text-micro text-subtle">• Back</Text> : null}
                {canForward ? <Text className="font-inter text-micro text-subtle">• Fwd</Text> : null}
              </View>
              <Text className="font-inter text-title text-ink">{page.title}</Text>
              {page.description ? (
                <Text className="font-inter text-small text-muted">{page.description}</Text>
              ) : null}
            </View>

            {downloadItems.length > 0 ? (
              <View className="gap-2.5">
                <Text className="font-inter text-heading text-ink">Detected Downloads</Text>
                {downloadItems.map(entry => {
                  const info = classifyInstallMode(entry.format);
                  const colors = modeColors(info.mode);
                  return (
                    <View
                      key={entry.url}
                      className="rounded-2xl border-[1px] p-4 flex-row items-center justify-between gap-4"
                      style={{backgroundColor: '#140c24dc', borderColor: '#4c326e'}}>
                      <View className="flex-1 gap-1">
                        <View className="flex-row items-center gap-2">
                          <Badge label={info.badge} bg={colors.bg} border={colors.border} textColor={colors.text} />
                          <Badge label={(entry.format || 'file').toUpperCase()} />
                          {entry.sizeBytes > 0 ? (
                            <Text className="font-inter text-micro text-muted">{formatBytes(entry.sizeBytes)}</Text>
                          ) : null}
                        </View>
                        <Text className="font-inter text-body text-ink">{entry.label}</Text>
                        <Text className="font-inter text-micro text-subtle">{entry.host} • {entry.filename}</Text>
                      </View>
                      <FocusButton
                        label="Queue"
                        primary
                        accent={accent}
                        onPress={() => onQueueLink(entry)} />
                    </View>
                  );
                })}
              </View>
            ) : (
              <View
                className="rounded-2xl border-[1px] p-4"
                style={{backgroundColor: '#140c24d8', borderColor: '#4c326e'}}>
                <Text className="font-inter text-small text-muted">
                  No direct .pkg/.fpkg/.exfat/.ffpkg/.zip/.7z/.elf links detected on this page. Follow a link below or use System Browser for JS-rendered sites.
                </Text>
              </View>
            )}

            {!downloadsOnly && navLinks.length > 0 ? (
              <View className="gap-2">
                <Text className="font-inter text-heading text-ink">Page Links</Text>
                {navLinks.slice(0, 40).map(link => (
                  <View
                    key={link.url}
                    focusable
                    onPress={() => onNavigate(link.url)}
                    className="rounded-xl border-[2px] px-4 py-3 flex-row items-center justify-between gap-3"
                    style={({focused}) => ({
                      borderColor: focused ? '#f5d0fe' : '#3c2758',
                      backgroundColor: focused ? '#2a1a44' : '#140c24d4',
                    })}>
                    <View className="flex-1">
                      <Text className="font-inter text-small text-ink">{link.label}</Text>
                      <Text className="font-inter text-micro text-subtle">{link.host}</Text>
                    </View>
                    <Text className="font-inter text-small" style={{color: accent}}>Open ›</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
