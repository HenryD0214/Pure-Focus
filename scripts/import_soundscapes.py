#!/usr/bin/env python3
"""The sound tools behind scripts/add_soundscapes.py, and the Café clip of Settings > Ambience.

  python3 scripts/import_soundscapes.py <folder for the recordings>      rebuild only the Café clip

Field recordings are left as natural as possible: one unbroken take, its end faded into its beginning,
a gentle treble cut and peaks turned down. No denoising and no synthesis (H, 2026-12-31: the earlier
ones sounded "computer generated").

Requirements: numpy, scipy and ffmpeg.
"""

from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.ndimage import maximum_filter1d

from generate_soundscapes import (BITRATE_K, CATALOGUE, F, FREQS, LOOP, MUSIC_DIR, N, PAD, PEAK_DB, RATE, ROOT,
                                  TARGET_LUFS, measure, write_wav)


CC0 = "CC0 1.0"
FS = "https://cdn.freesound.org/previews/"      # not BigSoundBank: its ai.txt asks scripts not to fetch audio
# name: (download, title, author, licence, page)
SOURCES = {
    "cafe": (FS + "233/233280_4056007-hq.mp3", "Ambience Coffee Shop 1", "JarredGibb", CC0, "https://freesound.org/people/JarredGibb/sounds/233280/"),
}


def load(folder: Path, name: str) -> np.ndarray:
    url = SOURCES[name][0]
    path = folder / (name + url[-4:])
    if not path.exists():
        folder.mkdir(parents=True, exist_ok=True)
        subprocess.run(["curl", "-sfL", "--retry", "3", "-o", str(path) + ".part", url], check=True)
        Path(str(path) + ".part").rename(path)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-"],
                         capture_output=True, check=True).stdout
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


def eq(x: np.ndarray, low: float, soft: float, *bells: tuple) -> np.ndarray:
    """Circular EQ: roll off rumble below `low` Hz, ease the treble by `soft` dB from about 3 kHz up,
    then (centre Hz, dB, width in octaves) bells."""
    db = -10 * np.log10(1 + (low / F) ** 6) - soft * F ** 2 / (F ** 2 + 3_500.0 ** 2)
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


# The Ambience choices in Settings and the player (js/store.js) that play one of these files.
AMBIENCE = {"rain": "scape-steady-rain", "ocean": "scape-ocean-tide", "forest": "scape-forest-morning"}


def encode(wav: Path, out: Path) -> tuple:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", f"{BITRATE_K}k",
                    "-cutoff", "20000", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
                    "-movflags", "+faststart", str(out)], check=True)
    return measure(out), out.read_bytes()


def master(wav: Path, data: np.ndarray) -> None:
    """Set the loudness and write the loop with a little of itself on each side."""
    pad = int(PAD * RATE)
    data = rms(data) * 0.05
    write_wav(wav, data)
    m = measure(wav)
    data *= 10 ** (min(TARGET_LUFS - m["lufs"], PEAK_DB - m["peak"]) / 20)
    write_wav(wav, np.concatenate([data[-pad:], data, data[:pad]]))


def ambience(doc: dict, name: str, file: str, version: str, m: dict) -> None:
    entry = next(a for a in doc["ambience"] if a["id"] == name)
    entry.update({"file": file, "durationSec": LOOP + 2 * PAD, "lufs": m["lufs"], "truePeakDb": m["truePeakDb"],
                  "gainDb": round(-20 - m["lufs"], 1)})
    store = ROOT / "js" / "store.js"
    text = store.read_text(encoding="utf-8")
    text = re.sub(rf"(id: '{name}',.*?file: )'[^']*'", rf"\1'{file}?v={version}'", text)
    store.write_text(text, encoding="utf-8")


def main() -> None:
    doc = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    out = ROOT / "assets" / "sounds" / "amb_cafe.m4a"
    with tempfile.TemporaryDirectory(prefix="pf-soundscapes-") as tmp:
        wav = Path(tmp) / "scene.wav"
        master(wav, limit(level(eq(cut(load(Path(sys.argv[1]), "cafe"), 81, 5), 80, 5), 3, 0.4), 12))
        m, blob = encode(wav, out)
    ambience(doc, "cafe", out.name, hashlib.sha256(blob).hexdigest()[:8], {**m, "truePeakDb": m["peak"]})
    CATALOGUE.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
