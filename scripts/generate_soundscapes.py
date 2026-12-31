#!/usr/bin/env python3
"""Generate the four Soundscapes (color noise beds) and update music.json.

RETIRED: H found these harsh, so on 2026-12-31 real recordings replaced them
(scripts/import_soundscapes.py, which still uses the helpers here). Running this
file would overwrite those recordings.

Original, deterministic synthesis: no third-party samples. Released under CC0 1.0.

  python3 scripts/generate_soundscapes.py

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


def render(name: str, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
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
        ("color-blue-glass", "blue"), ("color-brown-earth", "brown")]


def main() -> None:
    doc = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    tracks = {t["id"]: t for t in doc["tunes"]}
    pad = int(PAD * RATE)
    with tempfile.TemporaryDirectory(prefix="pf-soundscapes-") as tmp:
        wav = Path(tmp) / "bed.wav"
        for i, (track_id, name) in enumerate(BEDS):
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
