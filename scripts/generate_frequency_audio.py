#!/usr/bin/env python3
"""Render the Tune Library's binaural and isochronic presets and update music.json.

Their names, descriptions and colours live in music.json (`tunes`); this only makes the audio.

The files are original, deterministic syntheses made locally with Web-Audio-style
DSP: no third-party samples and no download licence to manage.

  python3 scripts/generate_frequency_audio.py

Requirements: numpy and macOS afconvert (part of Xcode command line tools).
"""

from __future__ import annotations

import hashlib
import json
import math
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MUSIC_DIR = ROOT / "assets" / "music"
OUT_DIR = MUSIC_DIR / "Binaural"
CATALOGUE = MUSIC_DIR / "music.json"

SAMPLE_RATE = 48_000
DURATION = 60
AAC_BITRATE = 80_000


TRACKS = [
    # Stereo binaural beats: two carriers, a small fixed difference in Hz.
    ("binaural-delta-1", "Delta Drift", "binaural", 180, 1, 1, ["night", "deep"], "Slow two-tone bed for the edge of sleep."),
    ("binaural-delta-2", "Delta Harbor", "binaural", 160, 2, 1, ["night", "deep"], "Low, wide tone with a two-beat difference."),
    ("binaural-theta-3", "Theta Shore", "binaural", 200, 3, 2, ["calm", "deep"], "A soft three-beat stereo pulse."),
    ("binaural-theta-6", "Theta Gate", "binaural", 190, 6, 2, ["calm"], "A steady six-beat rhythm for settling in."),
    ("binaural-alpha-8", "Alpha Window", "binaural", 220, 8, 3, ["bright", "calm"], "Classic eight-beat stereo tone."),
    ("binaural-alpha-10", "Alpha Current", "binaural", 240, 10, 3, ["bright"], "A clear ten-beat difference between ears."),
    ("binaural-alpha-12", "Alpha Sightline", "binaural", 250, 12, 3, ["bright"], "Twelve beats with a light upper carrier."),
    ("binaural-beta-14", "Beta Lift", "binaural", 260, 14, 4, ["uplifting"], "A brighter fourteen-beat focus bed."),
    ("binaural-beta-18", "Beta Line", "binaural", 280, 18, 4, ["uplifting", "night"], "A narrow eighteen-beat stereo pattern."),
    ("binaural-gamma-40", "Gamma Spark", "binaural", 300, 40, 4, ["bright", "uplifting"], "Forty beats for listeners who like detail."),
    # Isochronic tones: one carrier gated on and off at a fixed rate.
    ("isochronic-delta-2", "Slow Pulse", "isochronic", 180, 2, 1, ["night", "deep"], "A two-pulse tone with soft edges."),
    ("isochronic-theta-4", "Pulse Grove", "isochronic", 220, 4, 2, ["calm"], "Four smooth pulses per second."),
    ("isochronic-theta-6", "Rain Gate", "isochronic", 240, 6, 2, ["calm", "night"], "Six pulses over a rounded carrier."),
    ("isochronic-alpha-8", "Alpha Pulse", "isochronic", 256, 8, 3, ["bright"], "Eight even pulses with no sharp clicks."),
    ("isochronic-beta-12", "Steady Signal", "isochronic", 320, 12, 4, ["uplifting"], "Twelve quick pulses for active work."),
    ("isochronic-gamma-40", "Fast Lane", "isochronic", 330, 40, 4, ["bright", "uplifting"], "Forty fast pulses with a gentle envelope."),
    # The color noise beds (Soundscapes) come from generate_soundscapes.py.
]


def normalize(data: np.ndarray, peak: float = 0.72) -> np.ndarray:
    top = float(np.max(np.abs(data)))
    if top <= 0:
        return data
    return data * (peak / top)


def render(track: tuple) -> np.ndarray:
    track_id, _title, kind, carrier, beat, _energy, _moods, _subtitle = track
    n = SAMPLE_RATE * DURATION
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE

    if kind == "binaural":
        # A 60 s integer-cycle bed: the last sample runs straight into the first.
        drift = 0.9 + 0.1 * np.sin(2 * np.pi * t / DURATION)
        left = np.sin(2 * np.pi * carrier * t)
        right = np.sin(2 * np.pi * (carrier + beat) * t)
        out = np.stack([left * drift, right * drift], axis=1)
        return normalize(out)

    if kind == "isochronic":
        # Raised-cosine gate: 0 → 1 → 0, integer cycles over the whole loop.
        gate = 0.5 - 0.5 * np.cos(2 * np.pi * beat * t)
        carrier_wave = np.sin(2 * np.pi * carrier * t)
        harmonic = 0.18 * np.sin(2 * np.pi * carrier * 2 * t)
        mono = (carrier_wave + harmonic) * gate
        return normalize(np.stack([mono, mono], axis=1))

    raise ValueError(f"unknown audio kind: {kind}")


def write_m4a(data: np.ndarray, wav_path: Path, out_path: Path) -> dict:
    pcm = np.clip(data * 32767, -32768, 32767).astype("<i2")
    # interleaved 16-bit stereo WAV header, then afconvert to AAC-LC.
    header = bytearray()
    header += b"RIFF" + (36 + pcm.nbytes).to_bytes(4, "little") + b"WAVE"
    header += b"fmt " + (16).to_bytes(4, "little")
    header += (1).to_bytes(2, "little") + (2).to_bytes(2, "little")
    header += SAMPLE_RATE.to_bytes(4, "little")
    header += (SAMPLE_RATE * 4).to_bytes(4, "little") + (4).to_bytes(2, "little") + (16).to_bytes(2, "little")
    header += b"data" + pcm.nbytes.to_bytes(4, "little")
    wav_path.write_bytes(bytes(header) + pcm.tobytes())

    subprocess.run(
        ["afconvert", "-f", "m4af", "-d", "aac", "-b", str(AAC_BITRATE), "-s", "2", "-q", "127",
         str(wav_path), str(out_path)],
        check=True,
        capture_output=True,
    )
    blob = out_path.read_bytes()
    return {
        "bytes": len(blob),
        "sha256": hashlib.sha256(blob).hexdigest(),
    }


def main() -> None:
    if not shutil.which("afconvert"):
        raise SystemExit("afconvert is required (install Xcode command line tools)")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = json.loads(CATALOGUE.read_text(encoding="utf-8"))

    tunes = {t["id"]: t for t in doc["tunes"]}
    with tempfile.TemporaryDirectory(prefix="pf-frequency-") as tmp:
        wav_path = Path(tmp) / "bed.wav"
        for track in TRACKS:
            out_path = OUT_DIR / f"{track[0]}.m4a"
            data = render(track)
            info = write_m4a(data, wav_path, out_path)
            wav_path.unlink(missing_ok=True)  # keep the temp directory small
            tunes[track[0]].update({
                "bytes": info["bytes"], "sha256": info["sha256"], "durationSec": DURATION, "outSec": DURATION,
                "carrierHz": track[3], "beatHz": track[4],
                # Integer cycles, so any whole number of seconds loops without a seam.
                "loopStartSec": 1, "loopSec": DURATION - 2,
            })
            print(f"{track[0]:24s} {info['bytes'] / 1024:7.1f} KB  {out_path.name}")

    total = sum(int(t.get("bytes") or 0) for t in doc["tracks"] + doc["tunes"])
    doc.setdefault("budget", {})["estimatedBytes"] = doc["budget"]["actualBytes"] = total
    CATALOGUE.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\nUpdated {CATALOGUE.relative_to(ROOT)}: {len(doc['tunes'])} tunes, {total / 1_000_000:.1f} MB total")


if __name__ == "__main__":
    main()
