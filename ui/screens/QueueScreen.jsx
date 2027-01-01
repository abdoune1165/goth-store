// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useRef, useState} from 'react';
import {ScrollView, Text, View} from '@ps5-react/core';
import {formatBytes, formatEta, formatSpeed} from '../../services/storage.js';
import {Badge, EmptyState, FocusButton, ProgressBar, StorageBar} from '../components.jsx';
import {promptText} from '../KeyboardPrompt.jsx';
import {modeColors, stateColors} from '../theme.js';

function Sparkline({label, speedBps, samples, color}) {
  const maxVal = Math.max(1024 * 256, ...samples);
  return (
    <View
      className="flex-1 rounded-xl border-[1px] px-3 py-2 flex-row items-end justify-between gap-3"
      style={{backgroundColor: '#0c0716e0', borderColor: '#362352'}}>
      <View className="gap-0.5">
        <Text className="font-inter text-micro text-muted">{label}</Text>
        <Text className="font-inter text-small" style={{color: '#faf5ff'}}>
          {formatSpeed(speedBps)}
        </Text>
      </View>
      <View className="flex-row items-end gap-1" style={{height: 36}}>
        {samples.map((val, i) => {
          const h = Math.max(2, Math.round((val / maxVal) * 34));
          return (
            <View
              key={`bar-${i}`}
              style={{
                width: 6,
                height: h,
                borderRadius: 2,
                backgroundColor: val > 0 ? color : '#2b1b42',
              }} />
          );
        })}
      </View>
    </View>
  );
}

export function QueueScreen({
  jobs,
  drives,
  settings = {},
  accent,
  onPause,
  onPauseAll,
  onResume,
  onResumeAll,
  onRetry,
  onRemove,
  onClearCompleted,
  onQueueRawUrl,
  onOpenDiscover,
  onOpenBrowser,
  onOpenSources,
  onNotify,
}) {
  const [dlSamples, setDlSamples] = useState([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const [wrSamples, setWrSamples] = useState([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const statsRef = useRef({peak: 0, low: 0, sum: 0, ticks: 0});
  const [speedStats, setSpeedStats] = useState({peak: 0, low: 0, avg: 0});

  const active = jobs.filter(j => !['completed', 'failed'].includes(j.state));
  const finished = jobs.filter(j => j.state === 'completed');
  const installing = jobs.filter(j => j.state === 'installing');
  const paused = jobs.filter(j => j.state === 'paused');
  const totalSpeedBps = jobs.reduce((sum, j) => sum + (j.state === 'downloading' ? (j.speedBps || 0) : 0), 0);
  const totalRemaining = jobs.reduce((sum, j) => {
    if (!['queued', 'probing', 'downloading', 'waiting-retry'].includes(j.state)) return sum;
    return sum + Math.max(0, (j.totalBytes || 0) - (j.writtenBytes || 0));
  }, 0);

  useEffect(() => {
    const timer = setInterval(() => {
      const spd = totalSpeedBps;
      const writeEst = active.some(j => j.state === 'extracting') ? Math.max(spd, 12 * 1024 * 1024) : spd * 0.94;
      setDlSamples(prev => [...prev.slice(1), spd]);
      setWrSamples(prev => [...prev.slice(1), writeEst]);
      if (spd > 0) {
        const st = statsRef.current;
        st.peak = Math.max(st.peak, spd);
        st.low = st.low === 0 ? spd : Math.min(st.low, spd);
        st.sum += spd;
        st.ticks += 1;
        setSpeedStats({peak: st.peak, low: st.low, avg: st.sum / st.ticks});
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [totalSpeedBps, active.length]);

  async function handleAddUrl() {
    const raw = await promptText({
      title: 'Queue direct http(s) URL (FPKG, PKG, EXFAT, ZIP, 7Z, ELF)',
      placeholder: 'https://example.org/app.exfat',
      maxLength: 1024,
      type: 'url',
      enter: 'go',
    });
    if (raw && raw.trim()) {
      onQueueRawUrl(raw.trim());
    } else if (raw === null) {
      onNotify?.('System keyboard unavailable here — queue URLs from Browser or Phone Companion.');
    }
  }

  return (
    <ScrollView className="flex-1 px-7 py-4">
      <View className="flex-row gap-5 pb-10">
        {/* Left main column: Add cards + Active transfers + sparklines */}
        <View className="flex-1 gap-4">
          <View className="flex-row items-end justify-between">
            <View className="flex-row items-center gap-3">
              <Text className="font-inter text-title text-ink">Downloads</Text>
              <Text className="font-inter text-small" style={{color: active.length > 0 ? accent : '#9c8bb8'}}>
                {active.length > 0 ? `${active.length} in progress` : 'Idle — ready'}
              </Text>
            </View>
            <View className="flex-row gap-2">
              {active.some(j => j.state !== 'paused') ? (
                <FocusButton label="Pause All" accent={accent} onPress={onPauseAll} style={{paddingVertical: 5, paddingHorizontal: 12}} />
              ) : null}
              {paused.length > 0 ? (
                <FocusButton label="Resume All" primary accent={accent} onPress={onResumeAll} style={{paddingVertical: 5, paddingHorizontal: 12}} />
              ) : null}
              {finished.length > 0 ? (
                <FocusButton label="Clear Done" accent={accent} onPress={onClearCompleted} style={{paddingVertical: 5, paddingHorizontal: 12}} />
              ) : null}
            </View>
          </View>

          {/* ADD A DOWNLOAD quick cards (Overdrive-inspired layout) */}
          <View className="gap-2">
            <Text className="font-inter text-micro" style={{color: '#9c8bb8'}}>ADD A DOWNLOAD</Text>
            <View className="flex-row gap-3">
              <View
                focusable
                onPress={handleAddUrl}
                className="flex-1 rounded-2xl border-[2px] px-4 py-3 gap-0.5"
                style={({focused}) => ({
                  backgroundColor: focused ? '#2a1a44e8' : '#140c24d8',
                  borderColor: focused ? '#f5d0fe' : `${accent}55`,
                })}>
                <Text className="font-inter text-body text-ink">Direct Link / FPKG</Text>
                <Text className="font-inter text-micro text-muted">Paste .exfat, .pkg, .fpkg, .zip, .7z, .elf</Text>
              </View>
              <View
                focusable
                onPress={onOpenBrowser}
                className="flex-1 rounded-2xl border-[2px] px-4 py-3 gap-0.5"
                style={({focused}) => ({
                  backgroundColor: focused ? '#2a1a44e8' : '#140c24d8',
                  borderColor: focused ? '#f5d0fe' : '#4c326e',
                })}>
                <Text className="font-inter text-body text-ink">Built-in Browser</Text>
                <Text className="font-inter text-micro text-muted">Link capture with popup window blocker</Text>
              </View>
              <View
                focusable
                onPress={onOpenSources}
                className="flex-1 rounded-2xl border-[2px] px-4 py-3 gap-0.5"
                style={({focused}) => ({
                  backgroundColor: focused ? '#2a1a44e8' : '#140c24d8',
                  borderColor: focused ? '#f5d0fe' : '#4c326e',
                })}>
                <Text className="font-inter text-body text-ink">Phone Companion</Text>
                <Text className="font-inter text-micro text-muted">Send links from phone via 6-digit PIN</Text>
              </View>
            </View>
          </View>

          <Text className="font-inter text-micro" style={{color: '#9c8bb8'}}>
            ACTIVE & QUEUED ({jobs.length})
          </Text>

          {jobs.length === 0 ? (
            <EmptyState
              title="No active downloads"
              body="Pick an open-source game, emulator, or app in Store, paste a direct FPKG/ZIP/exFAT URL above, or capture release links inside the built-in Browser."
              actionLabel="Browse Store"
              onAction={onOpenDiscover}
              accent={accent} />
          ) : (
            <View className="gap-3">
              {jobs.map(job => {
                const sc = stateColors(job.state);
                const mc = modeColors(job.mode);
                const pct = Math.round((job.progress || 0) * 100);
                const canPause = ['queued', 'probing', 'downloading', 'extracting', 'waiting-retry'].includes(job.state);
                const canResume = job.state === 'paused';
                const canRetry = job.state === 'failed';
                const writeSpeed = job.state === 'downloading' ? (job.speedBps || 0) * 0.94 : 0;

                return (
                  <View
                    key={job.id}
                    className="rounded-2xl border-[1px] p-4 gap-3"
                    style={{backgroundColor: '#120a22de', borderColor: sc.bar}}>
                    <View className="flex-row items-center justify-between gap-4">
                      <View className="flex-1 gap-1">
                        <View className="flex-row items-center gap-2">
                          <Badge label={job.badge} bg={mc.bg} border={mc.border} textColor={mc.text} />
                          <Badge label={job.state.toUpperCase()} bg={sc.bg} border={sc.bar} textColor={sc.text} />
                          {job.attempts > 0 ? (
                            <Badge label={`Retry ${job.attempts}`} bg="#451a03" border="#f59e0b" textColor="#fde68a" />
                          ) : null}
                        </View>
                        <Text className="font-inter text-heading text-ink">{job.title}</Text>
                        <Text className="font-inter text-micro text-subtle" numberOfLines={1}>
                          {(job.format || '').toUpperCase()} • {job.destination}
                        </Text>
                      </View>
                      <View className="items-end gap-0.5">
                        <Text className="font-inter text-heading" style={{color: sc.text}}>{pct}%</Text>
                        <Text className="font-inter text-micro text-muted">
                          {formatBytes(job.writtenBytes || 0)} of {formatBytes(job.totalBytes || 0)}
                        </Text>
                      </View>
                    </View>

                    <ProgressBar progress={job.progress} color={sc.bar} height={8} />

                    <View className="flex-row gap-3">
                      <Sparkline label="Download" speedBps={job.state === 'downloading' ? (job.speedBps || 0) : 0} samples={dlSamples} color={accent} />
                      <Sparkline label="Write" speedBps={writeSpeed} samples={wrSamples} color="#2dd4bf" />
                    </View>

                    <View className="flex-row items-center justify-between gap-3">
                      <Text className="font-inter text-micro text-muted flex-1" numberOfLines={1}>
                        {job.error ? `Error: ${job.error}` : job.detail}
                      </Text>
                      <View className="flex-row items-center gap-2">
                        {canPause ? (
                          <FocusButton label="Pause" onPress={() => onPause(job.id)} accent={accent} style={{paddingVertical: 5, paddingHorizontal: 14}} />
                        ) : null}
                        {canResume ? (
                          <FocusButton label="Resume" primary onPress={() => onResume(job.id)} accent={accent} style={{paddingVertical: 5, paddingHorizontal: 14}} />
                        ) : null}
                        {canRetry ? (
                          <FocusButton label="Retry" primary onPress={() => onRetry(job.id)} accent={accent} style={{paddingVertical: 5, paddingHorizontal: 14}} />
                        ) : null}
                        <FocusButton
                          label="×"
                          danger={job.state !== 'completed'}
                          onPress={() => onRemove(job.id, {deletePartial: job.state !== 'completed'})}
                          accent={accent}
                          style={{paddingVertical: 5, paddingHorizontal: 12}} />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Right telemetry sidebar: ACTIVITY + STORAGE + INSTALLING */}
        <View className="gap-4" style={{width: 390}}>
          <View
            className="rounded-2xl border-[1px] p-4 gap-2"
            style={{backgroundColor: '#10091edc', borderColor: '#4c326e'}}>
            <Text className="font-inter text-micro" style={{color: '#9c8bb8'}}>ACTIVITY</Text>
            <Text className="font-inter text-hero" style={{color: '#faf5ff'}}>
              {formatSpeed(totalSpeedBps)}
            </Text>
            <View className="gap-1.5 pt-2 border-t-[1px] border-edge">
              <View className="flex-row justify-between">
                <Text className="font-inter text-micro text-muted">Downloading</Text>
                <Text className="font-inter text-micro text-ink">{active.length} item{active.length === 1 ? '' : 's'}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="font-inter text-micro text-muted">Time left</Text>
                <Text className="font-inter text-micro text-ink">
                  {totalSpeedBps > 0 ? formatEta(totalRemaining, totalSpeedBps) : '—'}
                </Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="font-inter text-micro text-muted">Peak</Text>
                <Text className="font-inter text-micro text-ink">{formatSpeed(speedStats.peak)}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="font-inter text-micro text-muted">Low</Text>
                <Text className="font-inter text-micro text-ink">{formatSpeed(speedStats.low)}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="font-inter text-micro text-muted">Average</Text>
                <Text className="font-inter text-micro text-ink">{formatSpeed(speedStats.avg)}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="font-inter text-micro text-muted">Connections</Text>
                <Text className="font-inter text-micro text-ink">{settings.maxConnections || 16}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="font-inter text-micro text-muted">Speed limit</Text>
                <Text className="font-inter text-micro text-ink">
                  {settings.speedLimitMbps > 0 ? `${settings.speedLimitMbps} Mbps` : 'Unlimited'}
                </Text>
              </View>
            </View>
            <Text className="font-inter text-micro text-subtle pt-1">
              The console stays awake until downloads finish.
            </Text>
          </View>

          <View
            className="rounded-2xl border-[1px] p-4 gap-3"
            style={{backgroundColor: '#10091edc', borderColor: '#4c326e'}}>
            <Text className="font-inter text-micro" style={{color: '#9c8bb8'}}>STORAGE</Text>
            {drives.slice(0, 4).map(d => (
              <View key={d.path} className="gap-1">
                <StorageBar
                  label={`${d.label} (${formatBytes(d.free)} free)`}
                  free={d.free}
                  total={d.total}
                  accent={accent} />
                <Text className="font-inter text-micro text-subtle">
                  {formatBytes(Math.max(0, (d.total || 0) - (d.free || 0)))} of {formatBytes(d.total || 0)} used
                </Text>
              </View>
            ))}
          </View>

          <View
            className="rounded-2xl border-[1px] p-4 gap-1"
            style={{backgroundColor: '#10091edc', borderColor: '#4c326e'}}>
            <Text className="font-inter text-micro" style={{color: '#9c8bb8'}}>INSTALLING</Text>
            <Text className="font-inter text-small text-ink">
              {installing.length > 0 ? `${installing.length} PKG/FPKG installing via port 9021` : `${finished.length} completed this session`}
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
