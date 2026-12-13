"""Original 120 BPM instrumental and foley for the 37-second cut."""

import numpy as np
from scipy import signal
from scipy.io.wavfile import write

rate = 48000
bus = np.zeros((37 * rate, 2))
send = np.zeros_like(bus)
rng = np.random.default_rng(91)
tau = np.pi * 2


def time(seconds):
    return np.arange(round(rate * seconds)) / rate


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def add(start, sample, level, pan=0, space=0):
    pos = int(start * rate)
    n = min(len(sample), len(bus) - pos)
    pair = np.asarray(sample[:n])[:, None] * level * np.sqrt([1 - pan, 1 + pan])
    bus[pos : pos + n] += pair
    send[pos : pos + n] += pair * space


def noise(t, lo, hi):
    filt = signal.butter(2, [lo, hi], btype="bandpass", fs=rate, output="sos")
    wave = signal.sosfilt(filt, rng.normal(size=t.size))
    return wave / np.std(wave)


def pluck(s, note, amp=0.12, pan=0, sustain=0.17, bell=False):
    t = time(sustain * 7)
    env = (1 - np.exp(-t * 620)) * np.exp(-t / sustain)
    phase = tau * hz(note) * t
    tone = np.sin(phase + 0.58 * np.sin(phase * 2.003) * np.exp(-t * 35))
    tone += 0.32 * np.sin(phase * 2.001) * np.exp(-t * 12)
    tone += (0.26 if bell else 0.10) * np.sin(phase * 4.02) * np.exp(-t * 22)
    add(s, env * tone, amp, pan, 0.4 if bell else 0.23)


def bass(s, note, duration, amp=0.22):
    t = time(duration)
    p = tau * hz(note) * (t + 0.002 * (1 - np.exp(-80 * t)))
    env = (1 - np.exp(-t * 325)) * np.exp(-t * 3.9) * np.clip((duration - t) * 22, 0, 1)
    add(
        s,
        (np.sin(p + np.exp(-t * 21) * 0.66 * np.sin(p)) + 0.19 * np.sin(2 * p)) * env,
        amp,
    )


def kick(s, amp=0.35):
    t = time(0.44)
    p = tau * (53 * t + 2.74 * (1 - np.exp(-t * 52)) + 0.23 * (1 - np.exp(-t * 450)))
    add(s, np.sin(p) * np.exp(-t * 14) * (1 - np.exp(-t * 900)), amp)


def snap(s, amp=0.11):
    for d in [0, 0.011, 0.018]:
        t = time(0.12)
        v = 0.52 * noise(t, 950, 6500) + np.sin(t * tau * (462 - 850 * t))
        add(
            s + d,
            v * np.exp(-t * (39 if d else 114)),
            amp * 0.65,
            rng.uniform(-0.25, 0.25),
            0.18,
        )


def tick(s, amp=0.038, pan=0.28):
    t = time(0.084)
    add(
        s,
        noise(t, 5500, 13200) * np.exp(-t * 69) * (1 - np.exp(-t * 1300)),
        amp,
        pan,
        0.09,
    )


def click(s, pan=0):
    t = time(0.06)
    for delta, f in [(0, 1340), (0.062, 880)]:
        sample = (
            noise(t, 1100, 6200) * 0.43
            + np.sin(t * tau * f)
            + 0.7 * np.sin(t * tau * f * 0.56)
        )
        add(s + delta, sample * np.exp(-t * 168), 0.14, pan, 0.17)


def pop(s, note, pan=0):
    t = time(0.3)
    p = tau * hz(note) * (t - 0.026 * (1 - np.exp(-t * 28)))
    add(s, np.sin(p) * (1 - np.exp(-t * 180)) * np.exp(-t * 26), 0.22, pan, 0.34)


def sweep(s, duration, direction, amp=0.045):
    t = time(duration)
    x = t / duration
    for j, freq in enumerate([355, 850, 2000, 4250]):
        env = np.sin(x * np.pi) ** 2 * np.exp(-(((x - 0.4 - j * 0.077) * 5) ** 2))
        add(
            s,
            noise(t, freq * 0.6, freq * 1.5) * env,
            amp * (1 - j * 0.17),
            direction * (j - 1.5) / 2,
            0.2,
        )


# D major, with short picked chords on the upbeats.
changes = [
    (38, [54, 57, 61, 64]),
    (35, [54, 57, 62, 66]),
    (31, [50, 54, 59, 64]),
    (33, [52, 57, 59, 62]),
]
motifs = [
    [(0, 74), (0.375, 69), (0.75, 76), (1.5, 78)],
    [(0.25, 73), (0.5, 74), (1.125, 69), (1.375, 66)],
    [(0, 71), (0.75, 74), (1, 69), (1.625, 66)],
    [(0.25, 64), (0.625, 69), (1.25, 73), (1.75, 76)],
]
for bar in range(17):
    s = bar * 2
    root, voicing = changes[bar % 4]
    if bar in (0, 1, 8):
        kick(s, 0.28)
        bass(s, root, 0.48)
        pluck(s + 0.25, voicing[0] + 12, 0.095, -0.3)
        pluck(s + 1, voicing[2] + 12, 0.11, 0.35)
        if not bar:
            snap(0.51)
            pluck(1.375, 69, 0.085, 0.12)
        continue
    if bar == 16:
        bass(s, 38, 1.1)
        pluck(s + 0.01, 74, 0.14, 0.23, 0.41, True)
        pluck(s + 0.5, 81, 0.09, -0.3, 0.35, True)
        continue
    for beat, offset, length in [
        (0, 0, 0.51),
        (0.752, 12, 0.18),
        (1.254, 7, 0.30),
        (1.754, 12, 0.21),
    ]:
        bass(s + beat, root + offset, length, 0.21 if offset == 0 else 0.134)
    kick(s)
    kick(s + 1.247, 0.235)
    if bar % 4 == 2:
        kick(s + 0.752, 0.16)
    for off in [0.502, 1.502]:
        snap(s + off, 0.097)
    for j in range(8):
        tick(
            s + 0.25 * j + (0.011 if j % 2 else 0.003),
            0.043 if j % 2 else 0.015,
            (-1) ** j * 0.35,
        )
    for off in [0.25, 1.0]:
        for j, n in enumerate(voicing):
            pluck(
                s + off + j * 0.009, n, 0.044 + (j % 2) * 0.008, (j - 1.5) * 0.31, 0.25
            )
    if bar not in (7, 11, 14):
        for j, (off, n) in enumerate(motifs[bar % 4]):
            pluck(
                s + off,
                n if bar < 10 else n - 12,
                0.103 if j % 2 == 0 else 0.085,
                (-1) ** j * 0.24,
                0.15,
                bar >= 10,
            )
    if bar in (5, 11, 14):
        for j, n in enumerate(voicing):
            pluck(s + 1.11 + j * 0.126, n + 12, 0.085, -0.54 + j * 0.32, 0.31, True)

# Editorial accents are placed in seconds, independent of the backing track.
for sec, dur, pan in [
    (1.26, 1.13, -1),
    (3.7, 0.65, -1),
    (5, 1.28, 1),
    (10.25, 1.23, -1),
    (11.51, 1, 1),
    (13.36, 1.08, -1),
    (15.02, 0.89, 1),
    (17.55, 1.1, -1),
    (21.48, 0.75, -1),
    (23.65, 1.04, 1),
    (27.53, 1.4, -1),
    (29.04, 1.22, 1),
    (33.13, 1, -1),
]:
    sweep(sec, dur, pan, 0.026 if dur > 1 else 0.018)
for sec, pan in [
    (3.48, 0.06),
    (8.21, 0.13),
    (12.85, 0.04),
    (19.24, -0.39),
    (22.16, 0.41),
]:
    click(sec, pan)
for sec, note, pan in [
    (0.26, 66, -0.22),
    (3.89, 76, -0.28),
    (4.21, 81, 0.26),
    (8.45, 76, 0.15),
    (14.86, 74, -0.31),
    (15.99, 78, 0.22),
    (18.59, 69, -0.27),
    (21.53, 74, 0.28),
    (30.22, 76, 0.26),
    (30.5, 78, -0.23),
    (30.96, 81, 0.3),
]:
    pop(sec, note, pan)
for i in range(9):
    tick(29.51 + i * 0.078, 0.031, 0.7 - i * 0.16)
kick(34.02, 0.24)
bass(34, 38, 0.94)
for j, n in enumerate([57, 62, 66, 69, 76, 81]):
    pluck(34.0 + j * 0.081, n, 0.10, j * 0.19 - 0.47, 0.43, True)
pluck(34.99, 78, 0.09, 0.1, 0.45, True)

# Stereophonic early reflections, short room tail and soft limiting.
for ch in (0, 1):
    t = time(0.98)
    room = noise(t, 300, 5900) * np.exp(-t * 6.7)
    room *= np.clip((t - 0.024) * 120, 0, 1)
    room /= np.sqrt(room @ room)
    bus[:, ch] += signal.fftconvolve(send[:, ch], room)[: len(bus)] * 0.52
    for delay, amp in [(0.192, 0.32), (0.373, 0.25), (0.565, 0.1)]:
        d = round(rate * delay)
        bus[d:, ch] += send[:-d, 1 - ch] * amp
bus = signal.sosfilt(
    signal.butter(2, 32, btype="highpass", fs=rate, output="sos"), bus, axis=0
)
bus = np.tanh(bus * 2.15) * 0.87
bus[-rate:] *= np.linspace(1, 0, rate)[:, None]
write(".work/score.wav", rate, (bus * 32767).astype(np.int16))
