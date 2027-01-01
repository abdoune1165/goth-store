// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {Image, Text, View} from '@ps5-react/core';
import {VESPERA_PORTRAIT} from './icons.js';

export function NarratorBar({
  mode = 'full',
  speaker = 'Vespera',
  message = '',
  accent = '#c084fc',
  soundtrackOn = true,
  counterText = '',
  hintText = '+ Navigate  •  × Open  •  ○ Back  •  △ Search  •  □ Music',
}) {
  if (mode === 'hidden') {
    return (
      <View
        className="w-full flex-row items-center justify-between px-7 py-2 border-t-[1px]"
        style={{backgroundColor: '#0b0614cc', borderTopColor: '#54357066'}}>
        <Text className="font-inter text-micro" style={{color: '#b4a7c8'}}>{hintText}</Text>
        <View className="flex-row items-center gap-3">
          <Text className="font-inter text-micro" style={{color: soundtrackOn ? accent : '#7d6e96'}}>
            {soundtrackOn ? 'Nocturne OST: ON' : 'Nocturne OST: OFF'}
          </Text>
          {counterText ? (
            <Text className="font-inter text-small" style={{color: '#faf5ff'}}>{counterText}</Text>
          ) : null}
        </View>
      </View>
    );
  }

  const compact = mode === 'compact';
  const portraitSize = compact ? 38 : 62;

  return (
    <View
      className="w-full flex-row items-center justify-between gap-4 px-7 py-2 border-t-[1px]"
      style={{backgroundColor: '#0a0513dc', borderTopColor: `${accent}88`}}>
      <View className="flex-1 flex-row items-center gap-3">
        <View
          className="rounded-full overflow-hidden border-[2px]"
          style={{width: portraitSize, height: portraitSize, borderColor: accent, backgroundColor: '#120922'}}>
          <Image
            source={VESPERA_PORTRAIT}
            resizeMode="cover"
            style={{width: portraitSize - 4, height: portraitSize - 4}} />
        </View>
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text className="font-inter text-micro" style={{color: accent}}>
              ★ {speaker.toUpperCase()} — GOTHIC GUIDE
            </Text>
            <View
              className="px-1.5 py-0.5 rounded-full"
              style={{backgroundColor: soundtrackOn ? '#2c1138' : '#1b1626'}}>
              <Text className="font-inter text-micro" style={{color: soundtrackOn ? '#e9d5ff' : '#7d6e96'}}>
                {soundtrackOn ? '● Nocturne OST' : '○ Muted'}
              </Text>
            </View>
          </View>
          <Text
            className="font-inter text-small"
            numberOfLines={compact ? 1 : 2}
            style={{color: '#f3e8ff'}}>
            {message}
          </Text>
        </View>
      </View>

      <View className="items-end gap-0.5">
        {counterText ? (
          <Text className="font-inter text-small" style={{color: '#faf5ff'}}>{counterText}</Text>
        ) : null}
        <Text className="font-inter text-micro" style={{color: '#b4a7c8'}}>{hintText}</Text>
      </View>
    </View>
  );
}
