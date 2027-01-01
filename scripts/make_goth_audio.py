#!/usr/bin/env python3
"""Generate original royalty-free Gothic Nocturne soundtrack + SFX for Goth Store.
Pure Python stdlib (zero copyrighted audio). Outputs 16-bit PCM mono WAVs under assets/sounds/.
"""
import math
import os
import random
import struct
import wave

OUT_DIR = "/home/antigravity/directbrew/assets/sounds"
os.makedirs(OUT_DIR, exist_ok=True)

def write_wav(path, samples, rate):
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(rate)
        data = bytearray()
        for s in samples:
            v = int(max(-1.0, min(1.0, s)) * 32767.0)
            data.extend(struct.pack("<h", v))
        wf.writeframes(data)

def note_hz(midi):
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))

def soft_sat(x):
    return x / (1.0 + 0.35 * abs(x))

def compose_bgm_bar(chord_bass, pad_notes, arp_notes, bell_midi, rate=11025, dur=9.2, seed=0):
    """Synthesize one lush dark-gothic phrase (pipe organ + cello pad + harpsichord arp + cathedral bell + rain)."""
    n = int(rate * dur)
    buf = [0.0] * n
    rng = random.Random(1000 + seed)

    # Precompute frequencies
    bass_hz = note_hz(chord_bass)
    bass_fifth = note_hz(chord_bass + 7)
    pad_hz = [note_hz(m) for m in pad_notes]
    arp_hz = [note_hz(m) for m in arp_notes]
    bell_hz = note_hz(bell_midi) if bell_midi else 0.0

    # Gentle dark pink-ish wind/rain air bed
    lp1 = 0.0
    lp2 = 0.0
    for i in range(n):
        t = i / rate
        # Smooth bar envelope (crossfades cleanly with neighbor bar)
        fade = 1.0
        if t < 0.75:
            fade = math.sin((t / 0.75) * (math.pi * 0.5)) ** 2
        elif t > dur - 0.95:
            fade = math.sin(((dur - t) / 0.95) * (math.pi * 0.5)) ** 2

        # Slow breathing LFO
        lfo = 0.86 + 0.14 * math.sin(2.0 * math.pi * 0.22 * t + seed)
        vib = 1.0 + 0.0022 * math.sin(2.0 * math.pi * 4.8 * t)

        # 1) Deep cathedral pipe organ + cello drone
        b = (
            0.22 * math.sin(2.0 * math.pi * bass_hz * t)
            + 0.10 * math.sin(2.0 * math.pi * bass_hz * 2.0 * t + 0.4)
            + 0.04 * math.sin(2.0 * math.pi * bass_hz * 3.0 * t)
            + 0.07 * math.sin(2.0 * math.pi * bass_fifth * t + 0.2)
        ) * lfo

        # 2) Dark minor string/choir pad (detuned dual oscillators)
        p = 0.0
        for j, f in enumerate(pad_hz):
            p += (
                math.sin(2.0 * math.pi * f * vib * t + j * 0.9)
                + 0.5 * math.sin(2.0 * math.pi * (f * 1.004) * t + j * 1.7)
                + 0.18 * math.sin(2.0 * math.pi * (f * 2.0) * t)
            )
        p *= (0.045 / max(1, len(pad_hz))) * (0.75 + 0.25 * math.sin(2.0 * math.pi * 0.17 * t + seed * 0.6))

        # 3) Atmospheric gothic celesta / harpsichord arpeggio (16 notes over 9.2s = 0.575s each)
        step = dur / len(arp_hz)
        a = 0.0
        idx = int(t / step)
        for k in (idx, idx - 1, idx - 2):
            if 0 <= k < len(arp_hz):
                dt = t - k * step
                if 0.0 <= dt < 2.2:
                    f = arp_hz[k]
                    env = math.exp(-dt * 2.7) * (1.0 - math.exp(-dt * 120.0))
                    # Metallic gothic music-box harmonics
                    a += env * 0.085 * (
                        math.sin(2.0 * math.pi * f * dt)
                        + 0.35 * math.sin(2.0 * math.pi * f * 2.0 * dt) * math.exp(-dt * 3.0)
                        + 0.15 * math.sin(2.0 * math.pi * f * 3.01 * dt) * math.exp(-dt * 6.0)
                    )

        # 4) Distant cathedral bell strike at bar entry
        bell = 0.0
        if bell_hz > 0.0 and t > 0.12 and t < 6.5:
            dt = t - 0.12
            benv = math.exp(-dt * 0.62) * (1.0 - math.exp(-dt * 45.0))
            bell = benv * 0.075 * (
                math.sin(2.0 * math.pi * bell_hz * dt)
                + 0.40 * math.sin(2.0 * math.pi * bell_hz * 2.0 * dt) * math.exp(-dt * 0.5)
                + 0.24 * math.sin(2.0 * math.pi * bell_hz * 2.38 * dt) * math.exp(-dt * 0.9)
                + 0.12 * math.sin(2.0 * math.pi * bell_hz * 4.02 * dt) * math.exp(-dt * 1.4)
            )

        # 5) Subtle midnight wind/rain ambience
        wn = rng.uniform(-1.0, 1.0)
        lp1 = lp1 * 0.92 + wn * 0.08
        lp2 = lp2 * 0.96 + lp1 * 0.04
        air = lp2 * 0.055 * (0.7 + 0.3 * math.sin(2.0 * math.pi * 0.11 * t + seed))

        buf[i] = soft_sat((b + p + a + bell + air) * fade * 0.88)

    # Cathedral feedback echo (two tapped delays for huge gothic hall feel)
    d1 = int(rate * 0.39)
    d2 = int(rate * 0.61)
    out = [0.0] * n
    for i in range(n):
        wet = 0.0
        if i >= d1:
            wet += 0.26 * out[i - d1]
        if i >= d2:
            wet += 0.18 * out[i - d2]
        out[i] = soft_sat(buf[i] * 0.82 + wet)
    return out

def main():
    # D harmonic minor gothic progression: Dm -> Bbmaj7 -> Gm -> Em7b5 -> Dm/F -> A7
    # 6 phrases x 9.2s = 55.2s looping soundtrack at 11025 Hz (compact baked C arrays!)
    bars = [
        ("bgm_1", 38, [50, 53, 57, 62], [62, 65, 69, 74, 72, 69, 65, 64, 62, 65, 69, 73, 74, 69, 65, 62], 62),
        ("bgm_2", 34, [46, 50, 53, 57], [58, 62, 65, 69, 70, 69, 65, 62, 65, 69, 74, 70, 69, 65, 62, 58], 58),
        ("bgm_3", 31, [43, 46, 50, 55], [55, 58, 62, 67, 70, 67, 62, 58, 62, 67, 69, 67, 65, 62, 58, 55], 55),
        ("bgm_4", 40, [52, 55, 58, 62], [64, 67, 70, 74, 73, 70, 67, 64, 62, 64, 67, 70, 69, 67, 64, 61], 64),
        ("bgm_5", 41, [53, 57, 62, 65], [65, 69, 74, 76, 77, 74, 69, 65, 62, 65, 69, 72, 69, 65, 64, 62], 62),
        ("bgm_6", 33, [45, 49, 52, 55], [57, 61, 64, 67, 69, 73, 76, 73, 69, 67, 64, 61, 64, 67, 64, 61], 57),
    ]
    for idx, (name, bass, pad, arp, bell) in enumerate(bars):
        samples = compose_bgm_bar(bass, pad, arp, bell, rate=11025, dur=9.2, seed=idx)
        path = os.path.join(OUT_DIR, f"{name}.wav")
        write_wav(path, samples, 11025)
        print(f"Wrote {name}.wav ({os.path.getsize(path)} bytes)")

    # Spectral narrator cue (soft shimmering violet glass chime when Vespera speaks)
    rate = 22050
    dur = 0.72
    n = int(rate * dur)
    cue = []
    for i in range(n):
        t = i / rate
        env = math.exp(-t * 4.5) * (1.0 - math.exp(-t * 90.0))
        s = env * 0.24 * (
            math.sin(2.0 * math.pi * 659.25 * t) * 0.6
            + math.sin(2.0 * math.pi * 987.77 * t) * 0.35
            + math.sin(2.0 * math.pi * 1318.5 * t) * 0.25 * math.exp(-t * 3.0)
        )
        # Soft breathy tail
        cue.append(s)
    write_wav(os.path.join(OUT_DIR, "narrator_cue.wav"), cue, rate)

    # Custom gothic UI SFX
    def make_sfx(fname, freqs, dur_s, decay):
        r = 22050
        samples = []
        for i in range(int(r * dur_s)):
            t = i / r
            v = 0.0
            for j, (f, amp, delay) in enumerate(freqs):
                dt = t - delay
                if dt >= 0:
                    e = math.exp(-dt * decay) * (1.0 - math.exp(-dt * 240.0))
                    v += e * amp * (math.sin(2 * math.pi * f * dt) + 0.2 * math.sin(4 * math.pi * f * dt))
            samples.append(soft_sat(v))
        write_wav(os.path.join(OUT_DIR, fname), samples, r)

    make_sfx("focus.wav", [(440, 0.14, 0.0), (880, 0.05, 0.0)], 0.09, 42.0)
    make_sfx("confirm.wav", [(587.33, 0.22, 0.0), (880.0, 0.18, 0.04), (1174.66, 0.12, 0.08)], 0.38, 9.5)
    make_sfx("back.wav", [(392.0, 0.18, 0.0), (293.66, 0.16, 0.045)], 0.26, 13.0)
    make_sfx("page.wav", [(523.25, 0.12, 0.0), (659.25, 0.10, 0.03)], 0.18, 20.0)
    make_sfx("error.wav", [(196.0, 0.24, 0.0), (185.0, 0.22, 0.02)], 0.42, 7.0)
    make_sfx("notify.wav", [(587.33, 0.22, 0.0), (698.46, 0.20, 0.11), (880.0, 0.22, 0.22)], 0.85, 4.2)
    print("Wrote narrator_cue.wav + 6 gothic UI SFX")

if __name__ == "__main__":
    main()
