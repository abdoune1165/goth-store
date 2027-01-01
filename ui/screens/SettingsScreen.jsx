// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {ScrollView, Text, View} from '@ps5-react/core';
import {ACCENT_PRESETS, APP_ID, APP_NAME, APP_VERSION} from '../../services/constants.js';
import {Badge, FocusButton} from '../components.jsx';
import {promptText} from '../KeyboardPrompt.jsx';

function SettingToggle({title, description, enabled, onToggle, accent}) {
  return (
    <View className="flex-row items-center justify-between gap-4 py-3 border-t-[1px] border-edge">
      <View className="flex-1 gap-0.5">
        <Text className="font-inter text-body text-ink">{title}</Text>
        <Text className="font-inter text-micro text-muted">{description}</Text>
      </View>
      <FocusButton
        label={enabled ? 'ON' : 'OFF'}
        primary={enabled}
        accent={accent}
        onPress={onToggle} />
    </View>
  );
}

export function SettingsScreen({
  settings,
  feeds,
  companionStatus,
  hostStats,
  logEntries,
  accent,
  onUpdateSettings,
  onAddFeed,
  onRemoveFeed,
  onRefreshFeeds,
  onToggleCompanion,
  onChangePin,
  onClearLogs,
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

  const connChoices = [4, 8, 16, 32];
  const retryChoices = [2, 4, 6];
  const speedChoices = [0, 50, 100, 250];

  return (
    <ScrollView className="flex-1 px-8 py-5">
      <View className="gap-5 pb-10">
        {/* Single-Storage & Direct Install */}
        <View className="rounded-2xl border-[1px] border-edge bg-surface p-5 gap-2">
          <Text className="font-inter text-heading text-ink">Single-Storage & Direct Install</Text>
          <SettingToggle
            title="Single-Storage Mode (1× Routing)"
            description="Downloads images directly into homebrew/ and enables automatic cleanup of intermediate installers and archives."
            enabled={settings.singleStorageMode}
            accent={accent}
            onToggle={() => onUpdateSettings({singleStorageMode: !settings.singleStorageMode})} />
          <SettingToggle
            title="Auto-Delete Archive After Extraction"
            description="Deletes source .zip/.rar/.7z/.tar volumes in the background after atomic promotion to homebrew/."
            enabled={settings.autoDeleteArchiveAfterExtract}
            accent={accent}
            onToggle={() => onUpdateSettings({autoDeleteArchiveAfterExtract: !settings.autoDeleteArchiveAfterExtract})} />
          <SettingToggle
            title="Auto-Delete PKG After Install"
            description="Deletes the installer .pkg once the PS5 install service marks the title playable."
            enabled={settings.autoDeletePkgAfterInstall}
            accent={accent}
            onToggle={() => onUpdateSettings({autoDeletePkgAfterInstall: !settings.autoDeletePkgAfterInstall})} />
          <SettingToggle
            title="Pause Downloads During Extraction"
            description="Prevents concurrent download + libarchive buffers from exceeding the 128 MiB flexible-memory floor."
            enabled={settings.pauseDownloadsDuringExtract}
            accent={accent}
            onToggle={() => onUpdateSettings({pauseDownloadsDuringExtract: !settings.pauseDownloadsDuringExtract})} />
          <SettingToggle
            title="Browser Window / Popup Blocker"
            description="Blocks window.open popups, meta-refresh hijacks, script redirects, ad iframes, and ad shorteners inside the Browser tab."
            enabled={settings.windowBlockerEnabled !== false}
            accent={accent}
            onToggle={() => onUpdateSettings({windowBlockerEnabled: !(settings.windowBlockerEnabled !== false)})} />
        </View>

        {/* Connectivity & Resilience */}
        <View className="rounded-2xl border-[1px] border-edge bg-surface p-5 gap-3">
          <Text className="font-inter text-heading text-ink">Connectivity & Reliability</Text>
          <SettingToggle
            title="Adaptive AIMD Parallel Connections"
            description="Grows range workers on healthy origins and automatically backs off on HTTP 408/429/5xx."
            enabled={settings.adaptiveConnections}
            accent={accent}
            onToggle={() => onUpdateSettings({adaptiveConnections: !settings.adaptiveConnections})} />
          <View className="flex-row items-center justify-between pt-2 border-t-[1px] border-edge">
            <Text className="font-inter text-small text-ink">Max Parallel Connections</Text>
            <View className="flex-row gap-2">
              {connChoices.map(n => (
                <FocusButton
                  key={n}
                  label={String(n)}
                  primary={settings.maxConnections === n}
                  accent={accent}
                  onPress={() => onUpdateSettings({maxConnections: n})} />
              ))}
            </View>
          </View>
          <View className="flex-row items-center justify-between pt-2 border-t-[1px] border-edge">
            <Text className="font-inter text-small text-ink">Retry Attempts (Backoff + Mirror Failover)</Text>
            <View className="flex-row gap-2">
              {retryChoices.map(n => (
                <FocusButton
                  key={n}
                  label={String(n)}
                  primary={settings.maxRetries === n}
                  accent={accent}
                  onPress={() => onUpdateSettings({maxRetries: n})} />
              ))}
            </View>
          </View>
          <View className="flex-row items-center justify-between pt-2 border-t-[1px] border-edge">
            <Text className="font-inter text-small text-ink">Speed Limit (Mbps, 0 = unlimited)</Text>
            <View className="flex-row gap-2">
              {speedChoices.map(n => (
                <FocusButton
                  key={n}
                  label={n === 0 ? 'Unlimited' : `${n}`}
                  primary={settings.speedLimitMbps === n}
                  accent={accent}
                  onPress={() => onUpdateSettings({speedLimitMbps: n})} />
              ))}
            </View>
          </View>
        </View>

        {/* Custom JSON Catalog Feeds */}
        <View className="rounded-2xl border-[1px] border-edge bg-surface p-5 gap-3">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="font-inter text-heading text-ink">Custom JSON Catalog Feeds</Text>
              <Text className="font-inter text-micro text-muted">
                Open FEEDS.md JSON schema with automatic mirror failover and offline caching.
              </Text>
            </View>
            <View className="flex-row gap-2">
              <FocusButton label="+ Add Feed" primary accent={accent} onPress={handleAddFeed} />
              <FocusButton label="Refresh All" accent={accent} onPress={onRefreshFeeds} />
            </View>
          </View>
          {feeds.length === 0 ? (
            <Text className="font-inter text-small text-subtle">
              No custom feeds added yet. Using the built-in open-source starter catalog.
            </Text>
          ) : (
            feeds.map(feed => (
              <View
                key={feed.url}
                className="rounded-xl border-[1px] border-edge bg-card p-3 flex-row items-center justify-between gap-3">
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

        {/* Phone Companion */}
        <View className="rounded-2xl border-[1px] border-edge bg-surface p-5 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="gap-0.5">
              <Text className="font-inter text-heading text-ink">LAN Phone Companion</Text>
              <Text className="font-inter text-micro text-muted">
                Off by default. Requires a non-trivial 6-digit PIN; avoid on shared/public networks.
              </Text>
            </View>
            <Badge
              label={companionStatus.state.toUpperCase()}
              bg={companionStatus.state === 'listening' ? '#064e3b' : '#1e293b'}
              border={companionStatus.state === 'listening' ? '#10b981' : '#334b6e'}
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

        {/* Look, Soundtrack & Vespera */}
        <View className="rounded-2xl border-[1px] border-edge bg-surface p-5 gap-3">
          <Text className="font-inter text-heading text-ink">Theme, Soundtrack & Vespera Guide</Text>
          <View className="flex-row flex-wrap gap-2">
            {ACCENT_PRESETS.map(p => (
              <FocusButton
                key={p.id}
                label={p.name}
                primary={settings.accentId === p.id}
                accent={p.hex}
                onPress={() => onUpdateSettings({accentId: p.id})} />
            ))}
          </View>
          <SettingToggle
            title="Nocturne Gothic Soundtrack"
            description="Original looping dark organ, cello drone, celesta arpeggio & cathedral bell ambience (Square button toggles quickly)."
            enabled={settings.soundtrackEnabled !== false}
            accent={accent}
            onToggle={() => onUpdateSettings({soundtrackEnabled: !(settings.soundtrackEnabled !== false)})} />
          <View className="flex-row items-center justify-between pt-2 border-t-[1px] border-edge">
            <Text className="font-inter text-small text-ink">Soundtrack Volume</Text>
            <View className="flex-row gap-2">
              {[{v: 0.22, label: 'Soft'}, {v: 0.42, label: 'Normal'}, {v: 0.68, label: 'Rich'}].map(opt => (
                <FocusButton
                  key={opt.label}
                  label={opt.label}
                  primary={Math.abs((settings.soundtrackVolume ?? 0.42) - opt.v) < 0.08}
                  accent={accent}
                  onPress={() => onUpdateSettings({soundtrackVolume: opt.v, soundtrackEnabled: true})} />
              ))}
            </View>
          </View>
          <View className="flex-row items-center justify-between pt-2 border-t-[1px] border-edge">
            <Text className="font-inter text-small text-ink">Vespera Gothic Guide Bar</Text>
            <View className="flex-row gap-2">
              {[{id: 'full', label: 'Full'}, {id: 'compact', label: 'Compact'}, {id: 'hidden', label: 'Minimal'}].map(opt => (
                <FocusButton
                  key={opt.id}
                  label={opt.label}
                  primary={(settings.narratorMode || 'full') === opt.id}
                  accent={accent}
                  onPress={() => onUpdateSettings({narratorMode: opt.id})} />
              ))}
            </View>
          </View>
          <SettingToggle
            title="Vespera Spectral Chime Cue"
            description="Soft violet bell chime when Vespera speaks about a newly focused section."
            enabled={settings.narratorChime !== false}
            accent={accent}
            onToggle={() => onUpdateSettings({narratorChime: !(settings.narratorChime !== false)})} />
          <SettingToggle
            title="Gothic UI Navigation Sounds"
            description="Custom velvet ticks, chimes, and cathedral notifications."
            enabled={settings.soundsEnabled}
            accent={accent}
            onToggle={() => onUpdateSettings({soundsEnabled: !settings.soundsEnabled})} />
          <SettingToggle
            title="DualSense Light-Bar Status"
            description="Orchid = idle, Crimson = downloading, Violet = extracting, Butterfly Blue = installing, Amber = paused, Red = error."
            enabled={settings.ledEnabled}
            accent={accent}
            onToggle={() => onUpdateSettings({ledEnabled: !settings.ledEnabled})} />
        </View>

        {/* Host health & Diagnostics */}
        <View className="rounded-2xl border-[1px] border-edge bg-surface p-5 gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="font-inter text-heading text-ink">Diagnostics & Host Health</Text>
            <FocusButton label="Clear Log" accent={accent} onPress={onClearLogs} />
          </View>
          {hostStats.length > 0 ? (
            <View className="gap-1">
              {hostStats.slice(0, 6).map(h => (
                <Text key={h.origin} className="font-inter text-micro text-muted">
                  {h.origin} — {h.successes} ok / {h.failures} fail
                  {h.lastError ? ` (last: ${h.lastError})` : ''}
                </Text>
              ))}
            </View>
          ) : null}
          <View className="rounded-xl border-[1px] border-edge bg-card p-3 gap-1">
            {logEntries.slice(0, 8).map((entry, idx) => (
              <Text
                key={`${entry.time}-${idx}`}
                className="font-inter text-micro"
                style={{color: entry.level === 'ERROR' ? '#fca5a5' : entry.level === 'WARN' ? '#fde68a' : '#94a3b8'}}>
                [{entry.time}] [{entry.scope}] {entry.message}
              </Text>
            ))}
            {logEntries.length === 0 ? (
              <Text className="font-inter text-micro text-subtle">No log entries yet.</Text>
            ) : null}
          </View>
          <Text className="font-inter text-micro text-subtle">
            {APP_NAME} v{APP_VERSION} ({APP_ID}) • GPL-3.0-or-later • Built on PS5 React. Hardware validation pending on console.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
