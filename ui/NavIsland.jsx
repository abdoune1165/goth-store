// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {FocusScope, Image, Text, View, useIsFocused} from '@ps5-react/core';
import {APP_VERSION} from '../services/constants.js';
import {GOTH_EMBLEM} from './icons.js';

const LEFT_TABS = [
  {id: 'store', label: 'Store'},
  {id: 'library', label: 'Library'},
  {id: 'downloads', label: 'Downloads'},
];

const RIGHT_TABS = [
  {id: 'browser', label: 'Browser'},
  {id: 'files', label: 'File Manager'},
  {id: 'sources', label: 'Sources'},
  {id: 'settings', label: 'Settings'},
];

function TabText({label, active, badge, accent}) {
  const focused = useIsFocused();
  const color = active ? '#ffffff' : focused ? '#faf5ff' : '#cbbde3';
  return (
    <View className="flex-col items-center gap-0.5">
      <View className="flex-row items-center gap-1.5">
        <Text className="font-inter text-small" style={{color}}>{label}</Text>
        {badge > 0 ? (
          <View className="px-1.5 py-0.5 rounded-full" style={{backgroundColor: '#e11d48'}}>
            <Text className="font-inter text-micro" style={{color: '#fff1f2'}}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <View
        style={{
          height: 2,
          width: active ? 46 : focused ? 30 : 0,
          borderRadius: 2,
          backgroundColor: active ? accent : '#e9d5ff',
        }} />
    </View>
  );
}

function NavTab({tab, activeTab, onSelectTab, activeCount, accent}) {
  const active = tab.id === activeTab;
  return (
    <View
      focusable
      focusKey={`tab-${tab.id}`}
      onPress={() => onSelectTab(tab.id)}
      className="px-3.5 py-1.5 rounded-xl border-[2px] items-center justify-center"
      style={({focused}) => ({
        backgroundColor: focused ? '#2d1c47d9' : active ? '#1c1230b0' : 'transparent',
        borderColor: focused ? '#f5d0fe' : active ? `${accent}90` : 'transparent',
      })}>
      <TabText
        label={tab.label}
        active={active}
        badge={tab.id === 'downloads' ? activeCount : 0}
        accent={accent} />
    </View>
  );
}

export function NavIsland({
  activeTab,
  onSelectTab,
  activeCount = 0,
  accent = '#c084fc',
  soundtrackOn = true,
  onToggleSoundtrack,
}) {
  return (
    <View
      className="w-full flex-row items-center justify-between px-7 py-2 border-b-[1px]"
      style={{backgroundColor: '#0b0614c8', borderBottomColor: '#54357088'}}>
      <View className="px-2.5 py-1 rounded-md border-[1px]" style={{backgroundColor: '#191028cc', borderColor: '#543570'}}>
        <Text className="font-inter text-micro" style={{color: '#e9d5ff'}}>L1</Text>
      </View>

      <FocusScope row>
        <View className="flex-row items-center gap-3">
          <View className="flex-row items-center gap-1">
            {LEFT_TABS.map(tab => (
              <NavTab
                key={tab.id}
                tab={tab}
                activeTab={activeTab}
                onSelectTab={onSelectTab}
                activeCount={activeCount}
                accent={accent} />
            ))}
          </View>

          <View
            focusable
            focusKey="crest-soundtrack"
            onPress={onToggleSoundtrack}
            className="items-center px-3 py-0.5 rounded-xl border-[2px]"
            style={({focused}) => ({
              backgroundColor: focused ? '#28193dd0' : 'transparent',
              borderColor: focused ? '#f5d0fe' : 'transparent',
            })}>
            <Image source={GOTH_EMBLEM} resizeMode="contain" style={{width: 68, height: 34}} />
            <Text className="font-inter text-micro" style={{color: soundtrackOn ? accent : '#7d6e96'}}>
              {APP_VERSION} {soundtrackOn ? '• OST' : '• MUTE'}
            </Text>
          </View>

          <View className="flex-row items-center gap-1">
            {RIGHT_TABS.map(tab => (
              <NavTab
                key={tab.id}
                tab={tab}
                activeTab={activeTab}
                onSelectTab={onSelectTab}
                activeCount={activeCount}
                accent={accent} />
            ))}
          </View>
        </View>
      </FocusScope>

      <View className="px-2.5 py-1 rounded-md border-[1px]" style={{backgroundColor: '#191028cc', borderColor: '#543570'}}>
        <Text className="font-inter text-micro" style={{color: '#e9d5ff'}}>R1</Text>
      </View>
    </View>
  );
}
