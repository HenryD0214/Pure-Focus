#!/usr/bin/env python3
"""Generate the Soundscapes (color noise beds and nature/place scenes) and update music.json.

Original, deterministic synthesis: no third-party samples. Released under CC0 1.0.

  python3 scripts/generate_soundscapes.py                 # all of them
  python3 scripts/generate_soundscapes.py scape-ocean-tide # only the ids given

Requirements: numpy and ffmpeg.

Looping: every bed is exactly periodic over LOOP seconds. The file also carries PAD
seconds of the same loop on each side, so a player that loops [PAD, PAD + LOOP] never
touches the encoder's edges, and any decoder delay shifts both points equally.
"""

from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MUSIC_DIR = ROOT / "assets" / "music"
CATALOGUE = MUSIC_DIR / "music.json"

RATE = 48_000
LOOP = 60
PAD = 0.5
N = RATE * LOOP
TARGET_LUFS = -18.0
PEAK_DB = -1.5
BITRATE_K = 192
FREQS = np.fft.rfftfreq(N, 1 / RATE)
F = np.maximum(FREQS, 1.0)


def highpass(fc: float, order: int = 2) -> np.ndarray:
    r = (F / fc) ** (2 * order)
    return np.sqrt(r / (1 + r))


def shelf_down(fc: float, db: float) -> np.ndarray:
    """High shelf: 0 dB well below fc, `db` well above it."""
    g = 10 ** (db / 20)
    r = (F / fc) ** 2
    return (1 + g * r) / (1 + r)


SHAPES = {
    # White: flat, with only the piercing top octave eased.
    "white": highpass(35) * shelf_down(13_000, -5),
    # Pink: equal energy per octave.
    "pink": F ** -0.5 * highpass(35),
    # Blue: rises 3 dB per octave, then levels off so it stays airy instead of piercing.
    "blue": np.sqrt(F / (1 + F / 5_000)) * highpass(80) * shelf_down(10_000, -7),
    # Brown: falls 6 dB per octave; inaudible sub-bass removed so it carries on small speakers.
    "brown": 1 / np.sqrt(F ** 2 + 90 ** 2) * highpass(45),
}


def noise(rng: np.random.Generator, shape: np.ndarray) -> np.ndarray:
    """Periodic noise with the given amplitude spectrum, unit RMS."""
    spec = np.fft.rfft(rng.normal(size=N)) * shape
    spec[0] = 0
    out = np.fft.irfft(spec, N)
    return out / np.sqrt(np.mean(out ** 2))


def stereo(rng: np.random.Generator, shape: np.ndarray) -> np.ndarray:
    """Wide stereo above ~250 Hz, centred below it (keeps the low end solid)."""
    low = 1 / np.sqrt(1 + (F / 250) ** 4)
    side = 0.6 * np.sqrt(1 - low ** 2)
    mid = np.sqrt(1 - side ** 2)
    a = np.fft.rfft(rng.normal(size=N)) * shape
    b = np.fft.rfft(rng.normal(size=N)) * shape
    left, right = a * mid + b * side, a * mid - b * side
    left[0] = right[0] = 0
    out = np.stack([np.fft.irfft(left, N), np.fft.irfft(right, N)], axis=1)
    return out / np.sqrt(np.mean(out ** 2))


def droplets(rng: np.random.Generator, per_sec: float, lo: float, hi: float, decay_ms: tuple) -> np.ndarray:
    """Many tiny decaying pings at random times, pitches, levels and positions."""
    out = np.zeros((N, 2))
    for _ in range(int(per_sec * LOOP)):
        f = np.exp(rng.uniform(np.log(lo), np.log(hi)))
        tau = rng.uniform(*decay_ms) / 1000
        t = np.arange(int(tau * 7 * RATE)) / RATE
        ping = np.sin(2 * np.pi * f * t + rng.uniform(0, 2 * np.pi)) * np.exp(-t / tau) * (1 - np.exp(-t / 0.0004))
        pan = rng.uniform(0.1, 0.9) * np.pi / 2
        idx = (rng.integers(N) + np.arange(len(t))) % N      # wraps: stays periodic
        level = rng.lognormal(0, 0.55)
        out[idx, 0] += ping * level * np.cos(pan)
        out[idx, 1] += ping * level * np.sin(pan)
    return out / np.sqrt(np.mean(out ** 2))


def drift(rng: np.random.Generator, db: float) -> np.ndarray:
    """Slow, irregular level movement of about ±db, periodic over the loop."""
    t = np.arange(N) / N
    x = sum(np.sin(2 * np.pi * (k * t + rng.random())) for k in (3, 5, 8, 13)) / 2
    return 10 ** (db * x / 20)[:, None]


# ── scenes ──
# Everything below is built from circular operations (FFT filters, wrapped events), so each
# scene is periodic over the loop like the color beds are.

def unit(x: np.ndarray) -> np.ndarray:
    return x / np.sqrt(np.mean(x ** 2))


def band(lo: float, hi: float, order: int = 2) -> np.ndarray:
    return highpass(lo, order) / np.sqrt(1 + (F / hi) ** (2 * order))


def wander(rng: np.random.Generator, slowest: float, fastest: float) -> np.ndarray:
    """Smooth random curve (mean 0, RMS 1) moving at slowest..fastest Hz."""
    spec = np.zeros(len(FREQS), dtype=complex)
    k = np.arange(max(1, round(slowest * LOOP)), round(fastest * LOOP) + 1)
    spec[k] = (rng.normal(size=len(k)) + 1j * rng.normal(size=len(k))) / np.sqrt(k)
    return unit(np.fft.irfft(spec, N))


def add(out: np.ndarray, at: float, sound: np.ndarray, level: float, pan: float) -> None:
    """Mix a mono sound in at `at` seconds, wrapping round the loop. pan: 0 left .. 1 right."""
    idx = (int(at * RATE) + np.arange(len(sound))) % N
    out[idx, 0] += sound * level * np.cos(pan * np.pi / 2)
    out[idx, 1] += sound * level * np.sin(pan * np.pi / 2)


def space(rng: np.random.Generator, dry: np.ndarray, sec: float, wet: float, tone: float) -> np.ndarray:
    """Diffuse stereo reverb: RT60 of `sec`, darkened above `tone` Hz."""
    t = np.arange(N) / RATE
    env = np.exp(-6.9 * t / sec) * (1 - np.exp(-t / 0.004)) * (t < sec * 1.5)
    out = np.empty_like(dry)
    for c in (0, 1):
        ir = np.fft.rfft(rng.normal(size=N) * env) / np.sqrt(1 + (F / tone) ** 2)
        out[:, c] = np.fft.irfft(np.fft.rfft(dry[:, c]) * ir, N)
    return dry + wet * out * np.sqrt(np.mean(dry ** 2) / np.mean(out ** 2))


def soft_limit(x: np.ndarray, times_rms: float) -> np.ndarray:
    """Round off rare peaks so a sharp event can never startle."""
    top = times_rms * np.sqrt(np.mean(x ** 2))
    return top * np.tanh(x / top)


def ocean(rng: np.random.Generator) -> np.ndarray:
    out = 0.42 * stereo(rng, SHAPES["brown"] * band(45, 700, 1)) * drift(rng, 1.0)
    # Each band of a wave swells, breaks and drains on its own clock: low roar first, fizz last.
    bands = [(50, 220, 1.0, 1.5, 2.2, -0.7), (220, 700, 0.85, 1.1, 2.4, -0.3), (700, 2_000, 0.55, 0.7, 2.2, 0.0),
             (2_000, 5_000, 0.30, 0.55, 2.6, 0.3), (5_000, 13_000, 0.13, 0.6, 3.4, 0.7)]
    t = np.arange(N) / RATE
    starts = np.arange(8) * LOOP / 8 + rng.uniform(-1.3, 1.3, 8)
    sizes, pans = rng.uniform(0.62, 1.0, 8), rng.uniform(-0.3, 0.3, 8)
    for lo, hi, level, rise, fall, lag in bands:
        n = stereo(rng, SHAPES["pink"] * band(lo, hi))
        env = np.zeros((N, 2))
        for start, size, pan in zip(starts, sizes, pans):
            d = (t - start - lag + LOOP / 2) % LOOP - LOOP / 2
            swell = np.where(d < 0, np.exp(-(d / rise) ** 2), 1 / (1 + (np.maximum(d, 0) / fall) ** 2.2))
            env += size * swell[:, None] * np.array([1 - pan, 1 + pan])
        out += level * n * env * (1 + 0.10 * wander(rng, 1, 6))[:, None]
    return soft_limit(out, 4.5)


def campfire(rng: np.random.Generator) -> np.ndarray:
    flutter = np.clip(1 + 0.20 * wander(rng, 1.5, 11) + 0.15 * wander(rng, 0.1, 0.8), 0.2, 2)[:, None]
    out = stereo(rng, SHAPES["brown"] * band(50, 420, 1)) * flutter
    out += 0.22 * stereo(rng, SHAPES["pink"] * band(900, 7_000)) * np.clip(1 + 0.4 * wander(rng, 0.2, 5), 0.2, 2)[:, None]
    snaps = np.zeros((N, 2))
    busy = np.exp(0.8 * wander(rng, 0.1, 1.2))                 # crackles come in flurries
    times = rng.choice(N, 1_500, p=busy / busy.sum()) / RATE
    for at in times:
        f, tau = np.exp(rng.uniform(np.log(900), np.log(6_500))), rng.uniform(0.0006, 0.004)
        t = np.arange(int(tau * 8 * RATE)) / RATE
        snap = (np.sin(2 * np.pi * f * t) + 0.9 * rng.normal(size=len(t))) * np.exp(-t / tau) * (1 - np.exp(-t / 0.00015))
        add(snaps, at, snap, min(rng.lognormal(-0.6, 0.85), 3.5), rng.uniform(0.25, 0.75))
    for _ in range(34):                                         # the odd log settling
        f = rng.uniform(260, 700)
        t = np.arange(int(0.12 * RATE)) / RATE
        pop = np.sin(2 * np.pi * f * t * (1 - 0.8 * t)) * np.exp(-t / rng.uniform(0.008, 0.02)) * (1 - np.exp(-t / 0.0006))
        add(snaps, rng.uniform(0, LOOP), pop, rng.uniform(0.8, 2.0), rng.uniform(0.3, 0.7))
    return unit(out) + 0.50 * soft_limit(unit(space(rng, snaps, 0.25, 0.35, 3_000)), 6)


def bubbles(rng: np.random.Generator, per_sec: float, lo: float, hi: float) -> np.ndarray:
    """Air bubbles, the sound of running water: short sines that ring down while rising in pitch."""
    out = np.zeros((N, 2))
    for _ in range(int(per_sec * LOOP)):
        f = np.exp(rng.uniform(np.log(lo), np.log(hi)))
        r = 3 / f                                               # radius in metres (Minnaert)
        damp = 0.13 / r + 0.0072 * r ** -1.5
        t = np.arange(int(min(6 / damp, 0.25) * RATE)) / RATE
        phase = 2 * np.pi * f * (t + 0.5 * rng.uniform(0, 0.12) * damp * t ** 2)
        ping = np.sin(phase) * np.exp(-damp * t) * (1 - np.exp(-t / 0.0008))
        add(out, rng.uniform(0, LOOP), ping, (700 / f) ** 0.6 * min(rng.lognormal(0, 0.6), 4), rng.uniform(0.08, 0.92))
    return unit(out)


def stream(rng: np.random.Generator) -> np.ndarray:
    wash = stereo(rng, SHAPES["pink"] * band(250, 6_500, 1)) * np.exp(0.10 * wander(rng, 0.2, 4))[:, None]
    return (0.62 * wash + 0.62 * bubbles(rng, 420, 450, 3_800) * drift(rng, 1.0)
            + 0.30 * bubbles(rng, 26, 220, 700))


def thunder(rng: np.random.Generator) -> np.ndarray:
    rain = stereo(rng, SHAPES["pink"] * shelf_down(3_500, -6)) * drift(rng, 1.0)
    rain += 0.20 * droplets(rng, 380, 1_600, 7_000, (0.8, 3.0)) + 0.10 * droplets(rng, 40, 500, 1_800, (3.0, 9.0))
    t = np.arange(N) / RATE
    for at, size, pan in ((5, 0.9, -0.35), (21, 0.55, 0.4), (34, 1.0, 0.1), (49, 0.65, -0.2)):
        d = (t - at) % LOOP
        env = np.zeros(N)
        for k in range(7):                                      # one roll is many overlapping echoes
            on = np.maximum(d - k * 0.75 - rng.uniform(0, 0.5), 0)
            env += rng.uniform(0.4, 1.0) * 0.80 ** k * (1 - np.exp(-on / 0.45)) * np.exp(-on / 1.5)
        env *= 1 + 0.25 * wander(rng, 2, 9)
        for shape, level in ((SHAPES["brown"] * band(38, 140), 1.5), (SHAPES["brown"] * band(120, 420), 0.65)):
            rain += size * level * stereo(rng, shape) * (env / env.max())[:, None] * np.array([1 - pan, 1 + pan])
    return rain


def crickets(rng: np.random.Generator) -> np.ndarray:
    chorus = np.zeros((N, 2))
    for i in range(11):
        f = rng.uniform(2_700, 3_500) if i < 8 else rng.uniform(4_100, 4_600)
        count = int(rng.uniform(1.5, 2.6) * LOOP)               # whole chirps per loop
        pulses, gap = int(rng.integers(3, 7)), rng.uniform(0.020, 0.028)
        t = np.arange(int(pulses * gap * RATE)) / RATE
        chirp = np.sin(2 * np.pi * f * t) * np.sin(np.pi * ((t / gap) % 1)) ** 2 * np.sin(np.pi * t / t[-1]) ** 0.6
        level, pan, phase = rng.uniform(0.25, 1.0), rng.uniform(0.05, 0.95), rng.uniform(0, 1)
        rest = wander(rng, 0.03, 0.12)                          # each one falls quiet now and then
        for k in range(count):
            at = (k + phase + rng.uniform(-0.05, 0.05)) * LOOP / count
            now = rest[int(at * RATE) % N]
            add(chorus, at, chirp, level * rng.uniform(0.8, 1.0) / (1 + np.exp(-4 * (now + 0.8))), pan)
    night = stereo(rng, SHAPES["pink"] * band(60, 1_400, 1)) * np.exp(0.16 * wander(rng, 0.05, 0.6))[:, None]
    leaves = stereo(rng, SHAPES["pink"] * band(1_800, 7_000)) * np.exp(0.5 * wander(rng, 0.05, 0.5))[:, None]
    return night + 0.10 * leaves + 0.34 * unit(space(rng, chorus, 1.4, 0.9, 5_000))


def train(rng: np.random.Generator) -> np.ndarray:
    sway = np.exp(0.10 * wander(rng, 0.1, 1.5))[:, None]
    out = stereo(rng, SHAPES["brown"] * band(45, 500, 1)) * sway
    out += 0.14 * stereo(rng, SHAPES["pink"] * band(500, 4_500, 1)) * sway
    clacks = np.zeros((N, 2))
    t = np.arange(int(0.35 * RATE)) / RATE
    lowpass = np.exp(-np.arange(200) / 14.0)
    for joint in range(40):                                     # a rail joint every 1.5 s, two axles per bogie
        for offset, level in ((0.0, 1.0), (0.15, 0.85), (0.62, 0.7), (0.77, 0.6)):
            thud = np.sin(2 * np.pi * rng.uniform(92, 104) * t) * np.exp(-t / 0.05)
            thud += 0.6 * np.sin(2 * np.pi * rng.uniform(205, 230) * t) * np.exp(-t / 0.028)
            knock = np.convolve(rng.normal(size=len(t)), lowpass)[:len(t)] * np.exp(-t / 0.018)
            hit = (thud + 0.16 * knock) * (1 - np.exp(-t / 0.003))
            add(clacks, joint * 1.5 + offset + rng.uniform(-0.006, 0.006), hit, level * rng.uniform(0.8, 1.0), rng.uniform(0.42, 0.58))
    return unit(out) + 0.42 * unit(space(rng, clacks, 0.35, 0.5, 1_200))


def pines(rng: np.random.Generator) -> np.ndarray:
    gust = wander(rng, 0.03, 0.22)
    out = np.zeros((N, 2))
    # Stronger wind is brighter wind: the higher the band, the harder it follows the gusts.
    for lo, hi, level, follow in ((60, 250, 0.55, 0.16), (250, 700, 0.8, 0.26), (700, 1_800, 0.75, 0.38),
                                  (1_800, 4_500, 0.42, 0.50), (4_500, 11_000, 0.13, 0.58)):
        n = stereo(rng, SHAPES["pink"] * band(lo, hi))
        for c in (0, 1):                                        # the wind crosses from side to side
            env = follow * (0.85 * gust + 0.4 * wander(rng, 0.05, 0.4)) + 0.07 * wander(rng, 1, 7)
            out[:, c] += level * n[:, c] * np.exp(env)
    return out


def starship(rng: np.random.Generator) -> np.ndarray:
    t = np.arange(N) / RATE
    hum = np.zeros((N, 2))
    for f, level in ((55, 0.8), (82.5, 0.55), (110, 0.7), (165, 0.32), (220, 0.22), (330, 0.09)):
        for c in (0, 1):                                        # pairs a few cycles per minute apart: a slow shimmer
            for beat in (-rng.integers(2, 7), rng.integers(2, 7)):
                hum[:, c] += level * np.sin(2 * np.pi * ((f + beat / LOOP) * t + rng.random()))
    air = stereo(rng, SHAPES["pink"] * band(180, 1_500, 1)) * (1 + 0.16 * np.sin(2 * np.pi * 6 * t / LOOP))[:, None]
    return 0.50 * unit(hum) + 0.75 * stereo(rng, SHAPES["brown"]) + 0.42 * air


SCENES = {"ocean": ocean, "campfire": campfire, "stream": stream, "thunder": thunder,
          "crickets": crickets, "train": train, "pines": pines, "starship": starship}


def render(name: str, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    if name in SCENES:
        return unit(SCENES[name](rng))
    if name == "rain":
        bed = stereo(rng, SHAPES["pink"])
        fine = droplets(rng, 420, 2_200, 9_000, (0.8, 3.0))
        big = droplets(rng, 35, 700, 2_400, (3.0, 9.0))
        return bed * drift(rng, 0.8) + 0.26 * fine * drift(rng, 1.0) + 0.10 * big
    if name == "brown":
        return stereo(rng, SHAPES["brown"]) * drift(rng, 0.7)
    return stereo(rng, SHAPES[name])


def measure(path: Path) -> dict:
    log = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true",
                          "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    tail = log[log.rindex("Summary:"):]
    grab = lambda pat: float(re.search(pat, tail).group(1))
    return {"lufs": grab(r"I:\s+(-?[\d.]+) LUFS"), "lra": grab(r"LRA:\s+(-?[\d.]+) LU"),
            "peak": grab(r"Peak:\s+(-?[\d.]+) dBFS")}


def write_wav(path: Path, data: np.ndarray) -> None:
    dither = np.random.default_rng(7).triangular(-1, 0, 1, size=data.shape)
    pcm = np.clip(np.round(data * 32767 + dither), -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm.tobytes())


BEDS = [("color-white-air", "white"), ("color-pink-rain", "rain"),
        ("color-blue-glass", "blue"), ("color-brown-earth", "brown"),
        ("scape-ocean-tide", "ocean"), ("scape-campfire-glow", "campfire"),
        ("scape-mountain-stream", "stream"), ("scape-distant-thunder", "thunder"),
        ("scape-cricket-night", "crickets"), ("scape-night-train", "train"),
        ("scape-whispering-pines", "pines"), ("scape-starship-hum", "starship")]


def main() -> None:
    doc = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    tracks = {t["id"]: t for t in doc["tunes"]}
    pad = int(PAD * RATE)
    only = set(sys.argv[1:])
    unknown = only - {track_id for track_id, _ in BEDS}
    if unknown:
        sys.exit(f"Unknown soundscape: {', '.join(sorted(unknown))}")
    with tempfile.TemporaryDirectory(prefix="pf-soundscapes-") as tmp:
        wav = Path(tmp) / "bed.wav"
        for i, (track_id, name) in enumerate(BEDS):
            if only and track_id not in only:
                continue
            data = render(name, 2000 + i) * 0.1
            write_wav(wav, data)
            m = measure(wav)
            gain = min(TARGET_LUFS - m["lufs"], PEAK_DB - m["peak"])
            data *= 10 ** (gain / 20)
            write_wav(wav, np.concatenate([data[-pad:], data, data[:pad]]))
            entry = tracks[track_id]
            out = MUSIC_DIR / entry["file"]
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", f"{BITRATE_K}k",
                            "-aac_pns", "0", "-cutoff", "20000", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
                            "-movflags", "+faststart", str(out)], check=True)
            m = measure(out)
            blob = out.read_bytes()
            entry.update({
                "transcode": {"from": "generated WAV",
                              "cmd": f"scripts/generate_soundscapes.py (numpy synthesis → ffmpeg AAC-LC {BITRATE_K}k stereo)"},
                "encoding": f"AAC-LC {BITRATE_K}k stereo", "bitrateKbps": BITRATE_K, "sampleRate": RATE,
                "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest(),
                "gainDb": round(-16 - m["lufs"], 1), "lufs": m["lufs"], "lra": m["lra"], "truePeakDb": m["peak"],
                "durationSec": LOOP + 2 * PAD, "outSec": LOOP + 2 * PAD,
                "loopStartSec": PAD, "loopSec": LOOP,
            })
            print(track_id, m, f"{len(blob) / 1000:.0f} kB")
    total = sum(int(t.get("bytes") or 0) for t in doc["tracks"] + doc["tunes"])
    doc["budget"]["estimatedBytes"] = doc["budget"]["actualBytes"] = total
    CATALOGUE.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
