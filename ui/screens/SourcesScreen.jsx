// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {ScrollView, Text, View} from '@ps5-react/core';
import {Badge, FocusButton} from '../components.jsx';
import {promptText} from '../KeyboardPrompt.jsx';

export function SourcesScreen({
  feeds,
  catalogCount = 206,
  companionStatus,
  settings,
  hostStats,
  updateState,
  accent,
  onAddFeed,
  onRemoveFeed,
  onRefreshFeeds,
  onCheckUpdate,
  onToggleCompanion,
  onChangePin,
  onNotify,
}) {
  async function handleAddFeed() {
    const raw = await promptText({
      title: 'Add JSON Catalog Feed URL',
      placeholder: 'https://example.org/homebrew-feed.json',
      maxLength: 512,
      type: 'url',
      enter: 'go',
    });
    if (raw && raw.trim()) {
      onAddFeed(raw.trim());
    } else if (raw === null) {
      onNotify?.('System keyboard unavailable here — add feeds via the Phone Companion.');
    }
  }

  async function handleSetPin() {
    const raw = await promptText({
      title: 'Choose 6-Digit Companion PIN',
      placeholder: 'e.g. 482915',
      maxLength: 6,
      type: 'number',
      enter: 'go',
      password: true,
    });
    if (raw && raw.trim()) {
      onChangePin(raw.trim());
    } else if (raw === null) {
      onNotify?.('System keyboard unavailable here.');
    }
  }

  return (
    <ScrollView className="flex-1 px-8 py-4">
      <View className="gap-4 pb-8">
        <View
          className="rounded-2xl border-[1px] p-5 gap-3"
          style={{backgroundColor: '#10091ed8', borderColor: '#543570'}}>
          <View className="flex-row items-center justify-between gap-4">
            <View className="flex-1 gap-0.5">
              <Text className="font-inter text-title text-ink">Sources, Open Feeds & Updates</Text>
              <Text className="font-inter text-small text-muted">
                {catalogCount} verified open-source PS5 titles loaded. Add custom FEEDS.md JSON feeds with mirror failover below.
              </Text>
            </View>
            <View className="flex-row gap-2">
              <FocusButton label="+ Add Feed" primary accent={accent} onPress={handleAddFeed} />
              <FocusButton label="Refresh All" accent={accent} onPress={onRefreshFeeds} />
              {onCheckUpdate ? (
                <FocusButton
                  label={updateState?.checking ? 'Checking…' : 'Check Updates'}
                  accent={accent}
                  onPress={onCheckUpdate} />
              ) : null}
            </View>
          </View>

          {updateState?.message ? (
            <View
              className="rounded-xl border-[1px] p-3 flex-row items-center justify-between"
              style={{backgroundColor: '#16112bd8', borderColor: updateState.hasUpdate ? '#2dd4bf' : '#4c326e'}}>
              <Text className="font-inter text-small text-ink">{updateState.message}</Text>
            </View>
          ) : null}

          <View
            className="rounded-xl border-[1px] p-3 flex-row items-center justify-between"
            style={{backgroundColor: '#1a0f2ed0', borderColor: `${accent}66`}}>
            <View className="flex-1">
              <Text className="font-inter text-small text-ink">Goth Store Nocturne Open-Source Catalog</Text>
              <Text className="font-inter text-micro text-muted">
                Built-in • 42 offline baked icons + 184 cached remote icons • Games, Emulators, Media, Streaming, Apps, Tools & System
              </Text>
            </View>
            <Badge label="ACTIVE" bg="#064e3b" border="#2dd4bf" textColor="#ccfbf1" />
          </View>

          {feeds.length === 0 ? (
            <Text className="font-inter text-small text-subtle">
              No extra JSON feeds configured yet. Custom feeds appear under the Custom filter pill in Store.
            </Text>
          ) : (
            feeds.map(feed => (
              <View
                key={feed.url}
                className="rounded-xl border-[1px] p-3 flex-row items-center justify-between gap-3"
                style={{backgroundColor: '#160d26d8', borderColor: '#4c326e'}}>
                <View className="flex-1 gap-0.5">
                  <Text className="font-inter text-small text-ink">{feed.name || feed.url}</Text>
                  <Text className="font-inter text-micro text-subtle">
                    {feed.url} • {feed.lastError ? `Error: ${feed.lastError}` : `${feed.itemCount || 0} items`}
                  </Text>
                </View>
                <FocusButton label="Remove" danger accent={accent} onPress={() => onRemoveFeed(feed.url)} />
              </View>
            ))
          )}
        </View>

        <View
          className="rounded-2xl border-[1px] p-5 gap-3"
          style={{backgroundColor: '#10091ed8', borderColor: '#543570'}}>
          <View className="flex-row items-center justify-between">
            <View className="gap-0.5">
              <Text className="font-inter text-heading text-ink">LAN Phone Companion</Text>
              <Text className="font-inter text-micro text-muted">
                Queue links or add feeds from your phone on the same Wi-Fi. Protected by a 6-digit PIN.
              </Text>
            </View>
            <Badge
              label={companionStatus.state.toUpperCase()}
              bg={companionStatus.state === 'listening' ? '#064e3b' : '#1e1630'}
              border={companionStatus.state === 'listening' ? '#10b981' : '#543570'}
              textColor="#f8fafc" />
          </View>
          <View className="flex-row items-center justify-between pt-2 border-t-[1px] border-edge">
            <View>
              <Text className="font-inter text-small text-ink">
                {companionStatus.state === 'listening' && companionStatus.address
                  ? `http://${companionStatus.address}:${companionStatus.port}`
                  : 'Server stopped'}
              </Text>
              <Text className="font-inter text-micro text-subtle">
                PIN: {settings.companionPin ? '•••••• (configured)' : 'Not set'}
                {companionStatus.error ? ` • ${companionStatus.error}` : ''}
              </Text>
            </View>
            <View className="flex-row gap-2">
              <FocusButton label="Set / Change PIN" accent={accent} onPress={handleSetPin} />
              <FocusButton
                label={settings.companionEnabled ? 'Disable Server' : 'Enable Server'}
                primary={!settings.companionEnabled}
                danger={settings.companionEnabled}
                accent={accent}
                onPress={onToggleCompanion} />
            </View>
          </View>
        </View>

        <View
          className="rounded-2xl border-[1px] p-5 gap-2"
          style={{backgroundColor: '#10091ed8', borderColor: '#543570'}}>
          <Text className="font-inter text-heading text-ink">Tracked Origins & Circuit Breakers ({hostStats.length})</Text>
          {hostStats.length === 0 ? (
            <Text className="font-inter text-small text-subtle">
              No remote hosts contacted yet. Downloads automatically track health and mirror failover here.
            </Text>
          ) : (
            hostStats.map(h => (
              <View key={h.host} className="flex-row items-center justify-between py-1 border-t-[1px] border-edge">
                <Text className="font-inter text-small text-ink">{h.host}</Text>
                <Text className="font-inter text-micro text-muted">
                  ok {h.successes} • fail {h.failures} {h.coolingDown ? '• COOLING DOWN' : ''}
                </Text>
              </View>
            ))
          )}
        </View>
      </View>
    </ScrollView>
  );
}
