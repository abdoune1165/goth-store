// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {ACCENT_PRESETS} from '../services/constants.js';

export function getAccent(accentId) {
  return ACCENT_PRESETS.find(a => a.id === accentId) || ACCENT_PRESETS[0];
}

export function modeColors(mode) {
  if (mode === 'direct-mount') return {bg: '#092e2b', border: '#2dd4bf', text: '#99f6e4'};
  if (mode === 'stream-clean') return {bg: '#381e06', border: '#fbbf24', text: '#fde68a'};
  if (mode === 'install-clean') return {bg: '#2c1138', border: '#c084fc', text: '#e9d5ff'};
  if (mode === 'direct-payload') return {bg: '#3b0a1f', border: '#f43f5e', text: '#fecdd3'};
  return {bg: '#1f1530', border: '#543570', text: '#e9d5ff'};
}

export function stateColors(state) {
  if (state === 'completed') return {bg: '#092e2b', text: '#5eead4', bar: '#2dd4bf'};
  if (state === 'downloading' || state === 'probing') return {bg: '#3b0a1f', text: '#fda4af', bar: '#f43f5e'};
  if (state === 'extracting' || state === 'installing' || state === 'cleaning') return {bg: '#2c1138', text: '#e9d5ff', bar: '#c084fc'};
  if (state === 'waiting-retry' || state === 'paused') return {bg: '#381e06', text: '#fcd34d', bar: '#fbbf24'};
  if (state === 'failed') return {bg: '#450a0a', text: '#fca5a5', bar: '#ef4444'};
  return {bg: '#1f1530', text: '#d8b4fe', bar: '#7d6e96'};
}
