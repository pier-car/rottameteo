"""Breve tema strumentale originale. 8 battute, 120 bpm, nessun campione esterno."""

import wave

import numpy as np


def write_music(filename):
    rate = 48000
    t = np.arange(16 * rate) / rate
    audio = np.zeros_like(t)
    rng = np.random.default_rng(42)
    for bar, chord in enumerate(
        [
            [38, 57, 61, 64, 66],
            [33, 57, 61, 64, 71],
            [40, 56, 59, 64, 66],
            [42, 57, 61, 64, 68],
            [38, 57, 61, 64, 66],
            [33, 57, 61, 64, 71],
            [40, 56, 59, 64, 66],
            [33, 57, 61, 64, 69],
        ]
    ):
        for j, midi in enumerate(chord):
            start = bar * 2 + j * 0.024
            u = np.maximum(0, t - start)
            phase = np.pi * 880 * 2 ** ((midi - 69) / 12) * u
            audio += (1.7 if not j else 0.5) * np.sin(phase) * np.exp(-1.35 * u) * (1 - np.exp(-12 * u))
            if j:
                beat = bar * 2 + [0, 0, 0.75, 0.5, 1.25][j]
                s = np.maximum(0, t - beat)
                z = np.pi * 880 * 2 ** ((midi + 12 - 69) / 12) * s
                audio += (
                    (np.sin(z) + 0.13 * np.sin(2.006 * z))
                    * np.exp(-5.3 * s)
                    * (1 - np.exp(-160 * s))
                    * 0.45
                )
        for offset in [0, 1]:
            u = np.maximum(0, t - bar * 2 - offset)
            audio += 0.7 * np.sin(2 * np.pi * (56 * u + 1.6 * (1 - np.exp(-48 * u)))) * np.exp(-16 * u)
    wind = np.convolve(rng.standard_normal(len(t)), np.ones(24) / 24, mode="same")
    audio += wind * (0.09 + 0.055 * np.sin(t * np.pi / 2))
    audio *= np.clip(t * 16, 0, 1) * np.clip((16 - t) * 1.25, 0, 1)
    with wave.open(str(filename), "wb") as stream:
        stream.setparams((1, 2, rate, 0, "NONE", "NONE"))
        stream.writeframes((audio * (23800 / np.max(abs(audio)))).astype("<i2").tobytes())
