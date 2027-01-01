// Copyright (C) 2026 Goth Store contributors
// SPDX-License-Identifier: GPL-3.0-or-later
// Original procedural Gothic Nocturne soundtrack (scripts/make_goth_audio.py) + custom UI chimes.
import {useEffect, useRef} from 'react';
import {Sound, useNavigationEvents} from '@ps5-react/core';
import focus from './assets/sounds/focus.wav';
import confirm from './assets/sounds/confirm.wav';
import back from './assets/sounds/back.wav';
import error from './assets/sounds/error.wav';
import page from './assets/sounds/page.wav';
import notify from './assets/sounds/notify.wav';
import narratorCue from './assets/sounds/narrator_cue.wav';
import bgm1 from './assets/sounds/bgm_1.wav';
import bgm2 from './assets/sounds/bgm_2.wav';
import bgm3 from './assets/sounds/bgm_3.wav';
import bgm4 from './assets/sounds/bgm_4.wav';
import bgm5 from './assets/sounds/bgm_5.wav';
import bgm6 from './assets/sounds/bgm_6.wav';

const PAGE_PAN = {l1: -0.45, l2: -0.45, r1: 0.45, r2: 0.45};
const BGM_TRACKS = [bgm1, bgm2, bgm3, bgm4, bgm5, bgm6];
const BGM_STEP_MS = 8600; // Crossfade cleanly inside each 9.2s phrase

let lastCueAt = 0;

export function playNotify() {
  try { Sound.play(notify, {volume: 0.65}); } catch {}
}

export function playError() {
  try { Sound.play(error, {volume: 0.6}); } catch {}
}

export function playConfirm() {
  try { Sound.play(confirm, {volume: 0.72}); } catch {}
}

export function playNarratorCue(enabled = true) {
  if (!enabled) return;
  const now = Date.now();
  if (now - lastCueAt < 1800) return;
  lastCueAt = now;
  try { Sound.play(narratorCue, {volume: 0.34}); } catch {}
}

export function useGothicSoundtrack(enabled = true, volume = 0.42) {
  const idxRef = useRef(0);
  useEffect(() => {
    if (!enabled || volume <= 0.01) return undefined;
    const clampedVol = Math.max(0, Math.min(1, Number(volume) || 0.42));
    let cancelled = false;
    let timer = null;

    function playNext() {
      if (cancelled) return;
      const track = BGM_TRACKS[idxRef.current % BGM_TRACKS.length];
      idxRef.current = (idxRef.current + 1) % BGM_TRACKS.length;
      try { Sound.play(track, {volume: clampedVol}); } catch {}
      timer = setTimeout(playNext, BGM_STEP_MS);
    }

    // Start gently shortly after frame 0 so boot stays crisp
    timer = setTimeout(playNext, 320);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [enabled, volume]);
}

export function useInterfaceSounds(enabled = true) {
  useNavigationEvents(event => {
    if (!enabled) return;
    try {
      if (event.type === 'move') Sound.play(focus, {volume: 0.52});
      else if (event.type === 'blocked') Sound.play(error, {volume: 0.42});
      else if (event.type === 'press') Sound.play(event.handled ? confirm : error, {volume: 0.62});
      else if (event.handled && event.type === 'back') Sound.play(back, {volume: 0.6});
      else if (event.handled && event.action in PAGE_PAN) Sound.play(page, {pan: PAGE_PAN[event.action], volume: 0.65});
      else if (event.handled) Sound.play(confirm, {volume: 0.58});
    } catch {}
  });
}
