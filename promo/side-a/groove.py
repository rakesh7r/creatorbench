"""Side A. Original funk groove, effects and frame-accurate spectral analysis."""

import itertools
import json

import numpy as np
from scipy.io.wavfile import write
from scipy.signal import butter, fftconvolve, sosfilt

R = 48000
N = R * 28
out = np.zeros((N, 2))
room = np.zeros_like(out)
rng = np.random.default_rng(123456)
tau = 2 * np.pi


def clock(length):
    return np.arange(round(length * R)) / R


def freq(n):
    return 440 * 2 ** ((n - 69) / 12)


def noise(t, lo, hi):
    raw = sosfilt(
        butter(2, [lo, hi], fs=R, btype="bandpass", output="sos"),
        rng.normal(size=len(t)),
    )
    return raw / raw.std()


def mix(s, w, v, pan=0, send=0.0):
    start = int(R * s)
    n = min(len(w), N - start)
    signal = w[:n, None] * v * np.sqrt([1 - pan, 1 + pan])
    out[start : start + n] += signal
    room[start : start + n] += signal * send


def note(s, n, d, v, kind="keys", pan=0):
    t = clock(d)
    p = tau * freq(n) * t
    gate = np.minimum(1, (d - t) * 38) * np.minimum(1, t * 260)
    if kind == "bass":
        p += 0.6 * (1 - np.exp(-t * 55))
        w = np.tanh(
            1.5 * np.sin(p + 0.6 * np.sin(p * 2) * np.exp(-t * 23))
            + 0.31 * np.sin(2 * p)
            + 0.12 * np.sin(3 * p)
        )
        mix(s, w * gate * np.exp(-t * 3.8), v)
    elif kind == "keys":
        w = (
            np.sin(p + 0.63 * np.exp(-13 * t) * np.sin(2 * p))
            + 0.15 * np.sin(p * 2.008)
            + 0.08 * np.sin(p * 3.01)
        )
        mix(s, w * gate * np.exp(-t * 3.2), v, pan, 0.32)
    elif kind == "lead":
        p += 0.7 * np.sin(34 * t) * np.minimum(1, t * 2) + 2.7 * np.exp(-55 * t)
        w = (
            np.sin(p + 0.53 * np.sin(p) * np.exp(-9 * t))
            + 0.25 * np.sin(2.006 * p)
            + 0.12 * np.sin(3 * p)
        )
        mix(s, w * gate * np.exp(-t * 3.9), v, pan, 0.45)
    elif kind == "chop":
        w = sum(
            np.sin(p * j * (1 + 0.0003 * j)) * np.exp(-t * 7 * j) / j**0.64
            for j in range(1, 11)
        )
        mix(s, w * gate * np.exp(-t * 7), v, pan, 0.25)


def drums(s):
    for off in (0, 0.5, 1, 1.5):
        t = clock(0.38)
        p = tau * (54 * t + 2.7 * (1 - np.exp(-55 * t)) + 0.23 * (1 - np.exp(-480 * t)))
        mix(
            s + off,
            (
                np.sin(p) * np.exp(-t * 11)
                + 0.14 * noise(t, 1200, 6500) * np.exp(-380 * t)
            ),
            0.47,
        )
    for off in (0.51, 1.51):
        t = clock(0.23)
        mix(
            s + off,
            (0.6 * noise(t, 1050, 9600) + np.sin(1220 * t + 2 * (1 - np.exp(-144 * t))))
            * np.exp(-26 * t),
            0.15,
            0.06,
            0.35,
        )
        for i in range(3):
            mix(
                s + off + 0.009 * i,
                noise(t, 950, 2600) * np.exp(-t * (27 if i == 2 else 175)),
                0.092,
                -0.25 + i * 0.25,
                0.35,
            )
    for i in range(16):
        t = clock(0.18)
        mix(
            s + i * 0.125 + (i % 2) * 0.016,
            noise(t, 6300, 14500) * np.exp(-t * [110, 100, 21, 73][i % 4]),
            [0.021, 0.019, 0.041, 0.023][i % 4],
            0.37 * (-1) ** i,
            0.12,
        )


def whoosh(s, d, v, pan):
    t = clock(d)
    for i, f in enumerate((370, 805, 1450, 2860, 5900)):
        w = (
            noise(t, f * 0.65, f * 1.3)
            * np.sin(t * np.pi / d) ** 2
            * np.exp(-(((t / d - 0.3 - 0.1 * i) * 6) ** 2))
        )
        mix(s, w, v * (1 - 0.12 * i), pan * (i - 2) * 0.38, 0.2)


def key(s, pan, v=0.13):
    for d, f in [(0, 740), (0.04, 1160)]:
        t = clock(0.07)
        mix(
            s + d,
            (np.sin(t * tau * f) + 0.6 * noise(t, 1200, 5900)) * np.exp(-138 * t),
            v,
            pan,
            0.19,
        )


def ping(s, n):
    t = clock(0.35)
    mix(
        s,
        np.sin(tau * freq(n) * (t - 0.016 * (1 - np.exp(-t * 48)))) * np.exp(-t * 15),
        0.18,
        0,
        0.45,
    )


# Motor, mechanical tape latch, a brief flutter and a pickup.
t = clock(2.4)
mix(
    0,
    (noise(t, 2200, 9200) * 0.011 + 0.023 * np.sin(610 * t + 5 * np.sin(8 * t)))
    * np.minimum(1, t * 5)
    * np.minimum(1, 2.4 - t),
    1,
)
for x in (0.018, 0.108, 0.17):
    key(x, -0.24, 0.21)
for i in range(20):
    key(0.185 + i * 0.074, 0.32, 0.025 - i * 0.001)
changes = [
    (34, [53, 57, 60, 62]),
    (33, [52, 55, 60, 64]),
    (38, [53, 57, 60, 64]),
    (36, [52, 55, 58, 62]),
]
for bar in range(14):
    s = bar * 2
    root, chord = changes[bar % 4]
    if bar in (0, 1, 6, 13):
        for i, n in enumerate(chord):
            note(s + 0.2 + 0.023 * i, n, 1.41, 0.07, "keys", -0.44 + 0.29 * i)
        note(s + 0.195, root, 0.82, 0.22, "bass")
        if bar == 13:
            for i, n in enumerate([69, 72, 76, 79, 84]):
                note(s + 0.4 + i * 0.098, n, 1.03, 0.069, "lead", i * 0.22 - 0.5)
        elif bar == 1:
            for i in range(4):
                note(s + 1.51 + i * 0.125, 57 + 3 * i, 0.12, 0.07, "chop", 0.35)
        continue
    drums(s)
    for off, pitch, length in [
        (0, 0, 0.30),
        (0.386, 12, 0.105),
        (0.65, 7, 0.106),
        (0.764, 12, 0.16),
        (1, 0, 0.19),
        (1.26, 0, 0.107),
        (1.401, 10, 0.081),
        (1.65, 12, 0.14),
        (1.88, 7, 0.09),
    ]:
        note(s + off, root + pitch, length, 0.22 if pitch == 0 else 0.177, "bass")
    for j, off in enumerate([0.009, 0.265, 0.893, 1.265, 1.78]):
        for i, n in enumerate(chord):
            note(
                s + off + 0.005 * i,
                n + (12 if j % 2 else 0),
                0.29 if j == 0 else 0.117,
                0.056 if j % 2 else 0.048,
                "keys" if j % 2 == 0 else "chop",
                (0.13 * i - 0.3) + (-1) ** j * 0.34,
            )
    motifs = [
        [(0.12, 77), (0.39, 76), (0.77, 72), (1.55, 69)],
        [(0.24, 67), (0.52, 69), (1.12, 72), (1.38, 76)],
        [(0.008, 69), (0.648, 72), (0.88, 74), (1.25, 77), (1.62, 76)],
        [(0.23, 72), (0.5, 67), (1.25, 64), (1.75, 67)],
    ]
    if bar not in (2, 5, 11):
        for i, (off, n) in enumerate(motifs[bar % 4]):
            note(s + off, n, 0.32, 0.084, "lead", (-1) ** i * 0.21)
for s, d, pan in [
    (0.28, 0.9, -1),
    (1.94, 0.6, 1),
    (3.53, 0.59, -1),
    (6.31, 0.79, 1),
    (9.27, 0.87, -1),
    (10.86, 0.57, 1),
    (13.43, 0.72, -1),
    (17.56, 0.78, 1),
    (20.48, 1.05, 1),
    (22.3, 1.44, -1),
    (25.32, 0.8, 1),
]:
    whoosh(s, d, 0.036, pan)
for s in [3.5, 5.18, 7.94, 8.8, 11.76, 15.7, 17.42, 19.47, 25.91]:
    key(s, 0.25)
for s, n in [
    (1.23, 74),
    (2.48, 79),
    (5.31, 77),
    (8.04, 72),
    (9, 76),
    (15.76, 77),
    (19.54, 74),
    (23.96, 76),
    (24.46, 79),
]:
    ping(s, n)
for j in range(6):
    note(
        11.84 + j * 0.115,
        [69, 72, 74, 76, 79, 81][j],
        0.34,
        0.105,
        "keys",
        j * 0.25 - 0.6,
    )
for j in range(9):
    key(22.88 + 0.071 * j, -0.65 + 0.15 * j, 0.048)
for ch in [0, 1]:
    t = clock(0.88)
    ir = noise(t, 250, 7800) * np.exp(-7 * t) * np.clip(130 * (t - 0.021), 0, 1)
    out[:, ch] += fftconvolve(room[:, ch], ir / np.linalg.norm(ir))[:N] * 0.54
    out[18000:, ch] += room[:-18000, 1 - ch] * 0.34
out = np.tanh(out * 1.65) * 0.87
out[-R:] *= np.linspace(1, 0, R)[:, None]
write(".work/groove.wav", R, np.int16(32767 * out))
# Log-frequency bands over 85 ms Hann windows with a short release.
mono = np.pad(out.mean(axis=1), 2048)
bins = np.geomspace(3, 1140, 65).round().astype(int)
frames = []
for f in range(28 * 30):
    p = f * 1600
    spectrum = abs(np.fft.rfft(mono[p : p + 4096] * np.hanning(4096)))
    values = [spectrum[i : max(i + 1, j)].max() for i, j in itertools.pairwise(bins)]
    frames.append(np.array(values))
frames = np.array(frames)
levels = np.clip(frames / np.percentile(frames, 98, axis=0), 0, 1) ** 0.63
for i in range(1, len(levels)):
    levels[i] = np.maximum(levels[i], levels[i - 1] * 0.80)
with open(".work/bands.json", "w") as f:
    json.dump((levels * 255).astype(int).tolist(), f)
