// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {Text, View, useIsFocused} from '@ps5-react/core';

export function Badge({label, bg = '#1e293b', border = '#334b6e', textColor = '#e2e8f0'}) {
  return (
    <View
      className="px-2.5 py-1 rounded-full border-[1px]"
      style={{backgroundColor: bg, borderColor: border}}>
      <Text className="font-inter text-micro" style={{color: textColor}}>{label}</Text>
    </View>
  );
}

function FocusButtonLabel({label, subtle, activeText}) {
  const focused = useIsFocused();
  return (
    <Text
      className="font-inter text-small"
      style={{color: focused ? activeText : subtle ? '#cbd5e1' : '#f8fafc'}}>
      {label}
    </Text>
  );
}

export function FocusButton({
  label,
  onPress,
  primary = false,
  danger = false,
  accent = '#c084fc',
  autoFocus = false,
  focusKey,
  style,
}) {
  const baseBg = primary ? accent : danger ? '#6b1426e0' : '#181026d8';
  const focusBg = primary ? '#f5d0fe' : danger ? '#be123c' : '#2e1d48f0';
  const baseBorder = primary ? accent : danger ? '#fb7185' : '#4c326e';
  const activeText = primary ? '#09050f' : '#faf5ff';
  return (
    <View
      focusable
      autoFocus={autoFocus}
      focusKey={focusKey}
      onPress={onPress}
      className="px-4 py-2 rounded-xl border-[2px] items-center justify-center"
      style={({focused, pressed}) => [
        {
          backgroundColor: focused ? focusBg : baseBg,
          borderColor: focused ? '#ffffff' : baseBorder,
          opacity: pressed ? 0.85 : 1,
        },
        style,
      ]}>
      {primary ? (
        <Text className="font-inter text-small" style={{color: '#09050f'}}>{label}</Text>
      ) : (
        <FocusButtonLabel label={label} subtle={!danger} activeText={activeText} />
      )}
    </View>
  );
}

export function ProgressBar({progress = 0, color = '#22d3ee', height = 8}) {
  const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
  const pct = `${Math.round(clamped * 100)}%`;
  return (
    <View
      className="w-full rounded-full overflow-hidden"
      style={{height, backgroundColor: '#0b1220'}}>
      <View
        className="rounded-full"
        style={{height, width: pct, backgroundColor: color}} />
    </View>
  );
}

const STAGES = ['Probe', 'Download', 'Verify', 'Install'];

export function StageTimeline({state, mode, accent = '#22d3ee'}) {
  let activeIdx = 0;
  if (state === 'queued' || state === 'probing') activeIdx = 0;
  else if (state === 'downloading' || state === 'waiting-retry' || state === 'paused') activeIdx = 1;
  else if (state === 'extracting' || state === 'cleaning') activeIdx = 2;
  else if (state === 'installing') activeIdx = 3;
  else if (state === 'completed') activeIdx = 4;

  const finalLabel = mode === 'direct-mount' ? 'Mount Ready' : mode === 'stream-clean' ? 'Extract+Clean' : mode === 'install-clean' ? 'Install+Clean' : 'Saved';
  const labels = [STAGES[0], STAGES[1], mode === 'direct-mount' ? 'SHA-256' : STAGES[2], finalLabel];

  return (
    <View className="flex-row items-center gap-2">
      {labels.map((label, idx) => {
        const done = activeIdx > idx;
        const active = activeIdx === idx && state !== 'failed';
        const failed = activeIdx === idx && state === 'failed';
        const dotColor = failed ? '#ef4444' : done ? '#10b981' : active ? accent : '#334155';
        const textColor = failed ? '#fca5a5' : done ? '#a7f3d0' : active ? '#f8fafc' : '#64748b';
        return (
          <View key={label} className="flex-row items-center gap-1.5">
            <View
              className="rounded-full"
              style={{width: 8, height: 8, backgroundColor: dotColor}} />
            <Text className="font-inter text-micro" style={{color: textColor}}>{label}</Text>
            {idx < labels.length - 1 ? (
              <Text className="font-inter text-micro" style={{color: '#334155'}}>›</Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export function KpiCard({label, value, sub, color = '#22d3ee'}) {
  return (
    <View className="flex-1 rounded-2xl border-[1px] border-edge bg-card p-3.5 gap-1">
      <Text className="font-inter text-micro text-muted">{label}</Text>
      <Text className="font-inter text-heading" style={{color}}>{value}</Text>
      {sub ? <Text className="font-inter text-micro text-subtle">{sub}</Text> : null}
    </View>
  );
}

export function EmptyState({title, body, actionLabel, onAction, accent = '#22d3ee'}) {
  return (
    <View className="w-full rounded-2xl border-[1px] border-edge bg-surface p-8 items-center justify-center gap-3">
      <Text className="font-inter text-heading text-ink">{title}</Text>
      <Text className="font-inter text-small text-muted">{body}</Text>
      {actionLabel && onAction ? (
        <View className="mt-2">
          <FocusButton label={actionLabel} onPress={onAction} primary accent={accent} />
        </View>
      ) : null}
    </View>
  );
}

export function StorageBar({label, free, total, accent = '#22d3ee'}) {
  const used = Math.max(0, (total || 0) - (free || 0));
  const ratio = total > 0 ? Math.min(1, used / total) : 0;
  const barColor = ratio > 0.9 ? '#ef4444' : ratio > 0.78 ? '#f59e0b' : accent;
  return (
    <View className="gap-1">
      <View className="flex-row justify-between items-center">
        <Text className="font-inter text-small text-ink">{label}</Text>
        <Text className="font-inter text-micro text-muted">{Math.round((1 - ratio) * 100)}% free</Text>
      </View>
      <ProgressBar progress={ratio} color={barColor} height={7} />
    </View>
  );
}
