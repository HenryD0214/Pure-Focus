#!/usr/bin/env python3
"""Turn real field recordings into the seamless nature Soundscapes and update music.json.

The recordings come from the Blanket project's source package, which documents the author and
licence of each one (SOUNDS_LICENSING.md); all are CC0, public domain or CC BY 4.0:

  http://archive.ubuntu.com/ubuntu/pool/universe/b/blanket/blanket_0.8.0.orig.tar.gz
  sha256 46bc401182a738d9b4986b7491dfe330127117a511c24b81309b49ed5b9e6e83

  python3 scripts/import_soundscapes.py <unpacked>/data/resources/sounds [id ...]

Requirements: numpy, scipy and ffmpeg. Loop format and loudness match generate_soundscapes.py.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.ndimage import maximum_filter1d

from generate_soundscapes import (BITRATE_K, CATALOGUE, F, FREQS, LOOP, MUSIC_DIR, N, PAD, PEAK_DB, RATE,
                                  TARGET_LUFS, measure, write_wav)


def load(folder: Path, name: str, filters: str = "anull") -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(folder / f"{name}.ogg"), "-af", filters,
                          "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype="<f4").reshape(-1, 2).astype(float)


def cut(x: np.ndarray, start: float, fade: float) -> np.ndarray:
    """LOOP seconds from `start`, with the following `fade` seconds blended into the beginning."""
    a, k = int(start * RATE), int(fade * RATE)
    out = x[a:a + N].copy()
    tail = x[a + N:a + N + k]
    if len(out) < N or len(tail) < k:
        raise ValueError("recording too short for this cut")
    t = np.linspace(0, np.pi / 2, k)[:, None]
    out[:k] = out[:k] * np.sin(t) + tail * np.cos(t)
    return out


def weave(x: np.ndarray, seed: int, piece: float, fade: float) -> np.ndarray:
    """Fill the loop from a short, even recording: overlapping pieces from ever different places."""
    rng = np.random.default_rng(seed)
    count = round(LOOP / (piece - fade))
    step, k = N // count, int(fade * RATE)
    size = step + k
    ramp = np.sin(np.linspace(0, np.pi / 2, k))
    window = np.ones(size)
    window[:k], window[-k:] = ramp, ramp[::-1]
    out, last = np.zeros((N, 2)), -RATE * 9
    for i in range(count):
        at = int(rng.integers(len(x) - size))
        while abs(at - last) < RATE * 3:                    # never the same bit twice running
            at = int(rng.integers(len(x) - size))
        last = at
        out[(i * step + np.arange(size)) % N] += x[at:at + size] * window[:, None]
    return out


def widen(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Stereo from a mono recording: two different weaves of it, one leaning to each side."""
    return np.stack([a[:, 0] + 0.45 * b[:, 0], b[:, 0] + 0.45 * a[:, 0]], axis=1)


def eq(x: np.ndarray, low: float, *bells: tuple) -> np.ndarray:
    """Circular EQ: roll off rumble below `low` Hz, then (centre Hz, dB, width in octaves) bells."""
    db = -10 * np.log10(1 + (low / F) ** 6)
    for centre, gain, width in bells:
        db += gain * np.exp(-0.5 * (np.log2(F / centre) / width) ** 2)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * 10 ** (db / 20)[:, None], N, axis=0)


def smooth(curve: np.ndarray, seconds: float) -> np.ndarray:
    """Circular Gaussian blur of a control curve."""
    return np.fft.irfft(np.fft.rfft(curve) * np.exp(-0.5 * (2 * np.pi * FREQS * seconds) ** 2), N)


def level(x: np.ndarray, seconds: float, amount: float) -> np.ndarray:
    """Even out slow loudness changes. amount 0 leaves them, 1 removes them."""
    env = np.sqrt(np.maximum(smooth((x ** 2).mean(axis=1), seconds), 1e-12))
    return x * ((env / np.sqrt(np.mean(env ** 2))) ** -amount)[:, None]


def limit(x: np.ndarray, crest_db: float) -> np.ndarray:
    """Turn sudden peaks down smoothly, so nothing jumps out while you work."""
    top = 10 ** (crest_db / 20) * np.sqrt(np.mean(x ** 2))
    peak = maximum_filter1d(np.abs(x).max(axis=1), int(0.012 * RATE), mode="wrap")
    return x * smooth(np.minimum(1, top / np.maximum(peak, 1e-9)), 0.003)[:, None]


def rms(x: np.ndarray) -> np.ndarray:
    return x / np.sqrt(np.mean(x ** 2))


def ocean(src: Path) -> np.ndarray:
    return limit(level(eq(cut(load(src, "waves"), 8, 6), 45, (3_500, -3, 1.2)), 2.5, 0.45), 12)


def rain(src: Path) -> np.ndarray:
    return limit(level(eq(cut(load(src, "rain"), 52, 4), 60, (9_000, -4, 1.0)), 1.5, 0.5), 12)


def stream(src: Path) -> np.ndarray:
    return limit(eq(cut(load(src, "stream"), 40, 4), 170, (3_500, -4, 1.0), (450, 2, 1.0)), 12)


def thunder(src: Path) -> np.ndarray:
    bed = rms(level(eq(cut(load(src, "rain"), 52, 4), 60, (7_000, -6, 1.3)), 1.5, 0.6))
    storm = load(src, "storm")
    rolls = np.zeros((N, 2))
    span = 8 * RATE                                         # one roll of the recording
    fade = np.minimum(1, np.minimum(np.arange(span) / (1.2 * RATE), np.arange(span)[::-1] / (3 * RATE)))
    for at, begin, size in ((7, 1.8, 1.0), (28, 10.4, 0.6), (45, 1.8, 0.75)):
        rolls[(int(at * RATE) + np.arange(span)) % N] += storm[int(begin * RATE):][:span] * (size * fade ** 1.5)[:, None]
    return limit(bed + 0.85 * rms(eq(rolls, 40, (90, -3, 0.8))), 11)


def campfire(src: Path) -> np.ndarray:
    x = load(src, "fireplace", "afftdn=nr=18:nf=-58:tn=1")
    fire = widen(weave(x, 11, 9, 1.5), weave(x, 21, 9, 1.5))
    return limit(level(eq(fire, 70, (140, -9, 0.9), (12_000, -14, 0.7), (3_500, 5, 1.1)), 2, 0.4), 16)


def crickets(src: Path) -> np.ndarray:
    # The chirp is one narrow band near 4.3 kHz; brought well down, it sits in the night air.
    x = load(src, "summer-night")[RATE:]
    night = widen(weave(x, 12, 14, 3), weave(x, 22, 14, 3))
    return limit(level(eq(night, 60, (4_500, -13, 0.45), (120, -4, 0.8), (500, 4, 1.4)), 2, 0.4), 12)


def birds(src: Path) -> np.ndarray:
    song = eq(cut(load(src, "birds"), 58, 5), 150, (3_300, -4, 0.8))
    water = eq(cut(load(src, "stream"), 75, 4), 170, (3_500, -6, 1.0))
    return limit(rms(water) + 0.5 * rms(limit(level(song, 0.6, 0.55), 12)), 12)


SCENES = {"scape-ocean-tide": ocean, "scape-steady-rain": rain, "scape-mountain-stream": stream,
          "scape-distant-thunder": thunder, "scape-campfire-glow": campfire,
          "scape-cricket-night": crickets, "scape-forest-morning": birds}


def main() -> None:
    src, only = Path(sys.argv[1]), set(sys.argv[2:])
    doc = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    tracks = {t["id"]: t for t in doc["tunes"]}
    pad = int(PAD * RATE)
    with tempfile.TemporaryDirectory(prefix="pf-soundscapes-") as tmp:
        wav = Path(tmp) / "scene.wav"
        for track_id, make in SCENES.items():
            if only and track_id not in only:
                continue
            data = rms(make(src)) * 0.05
            write_wav(wav, data)
            m = measure(wav)
            data *= 10 ** (min(TARGET_LUFS - m["lufs"], PEAK_DB - m["peak"]) / 20)
            write_wav(wav, np.concatenate([data[-pad:], data, data[:pad]]))
            entry = tracks[track_id]
            out = MUSIC_DIR / entry["file"]
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", f"{BITRATE_K}k",
                            "-cutoff", "20000", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
                            "-movflags", "+faststart", str(out)], check=True)
            m, blob = measure(out), out.read_bytes()
            entry.update({
                "transcode": {"from": "field recording",
                              "cmd": f"scripts/import_soundscapes.py (loop, EQ, levelling → ffmpeg AAC-LC {BITRATE_K}k stereo)"},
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
