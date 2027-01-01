// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {useState} from 'react';
import {FocusScope, Image, Text, View} from '@ps5-react/core';
import {checkFreeSpace, formatBytes, planArtifactStorage} from '../services/storage.js';
import {narrateItem} from '../services/narrator.js';
import {resolveTitleIcon} from './icons.js';
import {Badge, FocusButton} from './components.jsx';
import {modeColors} from './theme.js';

export function DetailModal({
  item,
  drives,
  settings,
  accent,
  isFavorite = false,
  onToggleFavorite,
  onClose,
  onQueue,
  onOpenRepo,
}) {
  const releases = item?.releases || [];
  const [releaseIdx, setReleaseIdx] = useState(0);
  const defaultDriveIdx = Math.max(0, drives.findIndex(d => d.path === settings.preferredRoot));
  const [driveIdx, setDriveIdx] = useState(defaultDriveIdx);

  if (!item) return null;
  const rel = releases[releaseIdx] || releases[0];
  if (!rel) return null;
  const drive = drives[driveIdx] || drives[0] || {path: '/download0', label: 'App Data', free: 0, total: 0};
  const plan = planArtifactStorage({
    filename: rel.filename,
    format: rel.format,
    sizeBytes: rel.sizeBytes || 0,
    storageRoot: drive.path,
    settings,
  });
  const space = checkFreeSpace(plan, drive.free);
  const colors = modeColors(plan.mode);

  return (
    <View
      className="absolute left-0 top-0 w-screen h-screen items-center justify-center p-10"
      style={{backgroundColor: '#05030be8'}}>
      <FocusScope trap autoFocus onBack={() => { onClose(); return true; }}>
        <View
          className="w-[960px] rounded-3xl border-[2px] p-7 gap-4"
          style={{backgroundColor: '#110820f2', borderColor: accent}}>
          <View className="flex-row items-start justify-between gap-5">
            <View
              className="rounded-2xl overflow-hidden border-[2px]"
              style={{width: 120, height: 120, borderColor: `${accent}88`, backgroundColor: '#1b102c'}}>
              <Image
                source={resolveTitleIcon(item)}
                resizeMode="cover"
                style={{width: 116, height: 116}} />
            </View>
            <View className="flex-1 gap-1.5">
              <View className="flex-row flex-wrap items-center gap-2">
                <Badge label={plan.badge} bg={colors.bg} border={colors.border} textColor={colors.text} />
                <Badge label={rel.format.toUpperCase()} />
                {item.titleId ? <Badge label={item.titleId} /> : null}
                {item.license ? <Badge label={item.license} /> : null}
              </View>
              <Text className="font-inter text-title text-ink">{item.title}</Text>
              <Text className="font-inter text-small text-muted">
                {item.developer} • {rel.version} • {rel.provider}
              </Text>
              <Text className="font-inter text-micro" style={{color: '#e9d5ff'}}>
                Vespera: “{narrateItem(item)}”
              </Text>
            </View>
            <FocusButton label="Close (○)" onPress={onClose} accent={accent} />
          </View>

          {item.summary ? (
            <Text className="font-inter text-small text-muted">{item.summary}</Text>
          ) : null}

          <View className="rounded-2xl border-[1px] border-edge bg-card p-4 gap-2">
            <Text className="font-inter text-small text-ink">Pre-Flight Storage Plan</Text>
            <Text className="font-inter text-micro text-muted">{plan.modeDescription}</Text>
            <View className="flex-row gap-6 mt-1">
              <View>
                <Text className="font-inter text-micro text-subtle">Download</Text>
                <Text className="font-inter text-small text-ink">{formatBytes(plan.downloadBytes)}</Text>
              </View>
              <View>
                <Text className="font-inter text-micro text-subtle">Peak Needed</Text>
                <Text className="font-inter text-small text-stream">{formatBytes(plan.peakBytes)}</Text>
              </View>
              <View>
                <Text className="font-inter text-micro text-subtle">Final Footprint</Text>
                <Text className="font-inter text-small text-direct">{formatBytes(plan.finalBytes)}</Text>
              </View>
              <View className="flex-1">
                <Text className="font-inter text-micro text-subtle">Target Path</Text>
                <Text className="font-inter text-micro text-ink">{plan.destination}</Text>
              </View>
            </View>
            <Text
              className="font-inter text-micro mt-1"
              style={{color: space.hasSpace ? '#6ee7b7' : '#fca5a5'}}>
              {space.note}
            </Text>
            {plan.warning ? (
              <Text className="font-inter text-micro text-stream">{plan.warning}</Text>
            ) : null}
          </View>

          {releases.length > 1 ? (
            <View className="gap-2">
              <Text className="font-inter text-small text-muted">Release Asset</Text>
              <View className="flex-row flex-wrap gap-2">
                {releases.map((option, idx) => (
                  <FocusButton
                    key={`${option.url}-${idx}`}
                    label={`${option.label} (${formatBytes(option.sizeBytes)})`}
                    primary={idx === releaseIdx}
                    accent={accent}
                    onPress={() => setReleaseIdx(idx)} />
                ))}
              </View>
            </View>
          ) : null}

          <View className="gap-2">
            <Text className="font-inter text-small text-muted">Destination Drive</Text>
            <View className="flex-row flex-wrap gap-2">
              {drives.map((d, idx) => (
                <FocusButton
                  key={d.path}
                  label={`${d.label} • ${formatBytes(d.free)} free`}
                  primary={idx === driveIdx}
                  accent={accent}
                  onPress={() => setDriveIdx(idx)} />
              ))}
            </View>
          </View>

          <View className="flex-row items-center justify-between pt-2 border-t-[1px] border-edge">
            <View className="flex-row gap-2">
              {onToggleFavorite ? (
                <FocusButton
                  label={isFavorite ? '★ Favorited' : '☆ Favorite'}
                  primary={isFavorite}
                  accent={isFavorite ? '#fbbf24' : accent}
                  onPress={() => onToggleFavorite(item.id)} />
              ) : null}
              {item.repoUrl && onOpenRepo ? (
                <FocusButton label="Open in Browser" onPress={() => onOpenRepo(item.repoUrl)} accent={accent} />
              ) : null}
            </View>
            <FocusButton
              label={space.hasSpace ? `Queue Download (${plan.badge})` : 'Queue Anyway'}
              primary
              autoFocus
              accent={space.hasSpace ? accent : '#f59e0b'}
              onPress={() => onQueue({
                title: item.title,
                url: rel.url,
                mirrors: rel.mirrors || [],
                filename: rel.filename,
                format: rel.format,
                sizeBytes: rel.sizeBytes || 0,
                sha256: rel.sha256 || '',
                archivePassword: rel.archivePassword || '',
                storageRoot: drive.path,
              })} />
          </View>
        </View>
      </FocusScope>
    </View>
  );
}
