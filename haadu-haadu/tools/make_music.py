"""Composes and renders every demo track in Haadu Haadu. No samples and no recordings:
each sound is synthesised here, so the music is original and free to ship.

    pip install numpy scipy
    python tools/make_music.py            # all tracks -> audio/*.mp3 and js/peaks.js
    python tools/make_music.py ghee-roast # only some

Needs ffmpeg with libmp3lame (set FFMPEG to point at another binary).
"""
import json, os, re, subprocess, sys, zlib
from functools import lru_cache
from multiprocessing import Pool
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt
from scipy.ndimage import maximum_filter1d, uniform_filter1d

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'audio')
TAU = 2 * np.pi
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def midi(name):
    m = re.fullmatch(r'([A-G])([#b]?)(-?\d)', name)
    return 12 * (int(m[3]) + 1) + NOTE[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]]


def hz(n):
    return 440 * 2 ** (((midi(n) if isinstance(n, str) else n) - 69) / 12)


def tt(d):
    return np.arange(int(d * SR)) / SR


def filt(x, kind, fc, order=2):
    return sosfilt(butter(order, np.clip(np.array(fc) / (SR / 2), 1e-4, .98), kind, output='sos'), x)


def fade(x, a=.004, r=.02):
    n, m = min(len(x), int(a * SR)), min(len(x), int(r * SR))
    x = x.copy()
    if n: x[:n] *= np.linspace(0, 1, n)
    if m: x[-m:] *= np.linspace(1, 0, m)
    return x


def adsr(d, a, dec, s, r):
    """Envelope for a note held d seconds; the release is added after it."""
    t = tt(d + r)
    env = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(dec, 1e-3)))
    k = int(d * SR)
    env[k:] = env[k - 1] * np.exp(-(t[k:] - t[k]) / (r / 4)) if k < len(env) else env[k:]
    return env


# ---------- instruments: each returns a mono array ----------
@lru_cache(4096)
def saw(f, d, a=.01, dec=.3, s=.7, r=.2, fc=2000, fe=0, fd=.2, det=7, voices=3, odd=False):
    """Band-limited saw (or square) stack through a low-pass whose cutoff decays."""
    env = adsr(d, a, dec, s, r)
    t = np.arange(len(env)) / SR
    cut = fc + fe * np.exp(-t / fd)
    out = np.zeros(len(t))
    rng = np.random.default_rng(int(f * 10))
    for v in range(voices):
        fv = f * 2 ** ((v - (voices - 1) / 2) * det / 1200)
        ph = TAU * (fv * t + rng.random())
        for h in range(1, min(48, int(15000 / fv)) + 1, 2 if odd else 1):
            if h > 1 and h * fv > (fc + fe) * 5: break
            out += np.sin(h * ph) / h / np.sqrt(1 + (h * fv / cut) ** 4)
    return fade(out * env / voices * .8, .002)


@lru_cache(4096)
def rhodes(f, d, bright=1.0):
    t = tt(d + .5)
    idx = bright * (1.5 * np.exp(-t * 3.2) + .25)
    x = np.sin(TAU * f * t + idx * np.sin(TAU * f * t))
    x += .16 * bright * np.exp(-t * 9) * np.sin(TAU * f * 7.02 * t)
    x += .22 * np.sin(TAU * f * 2 * t) * np.exp(-t * 2)
    env = np.exp(-t * (.7 + f / 900)) * np.where(t > d, np.exp(-(t - d) * 11), 1)
    return fade(x * env, .003, .05) * .6


@lru_cache(4096)
def piano(f, d, soft=.6):
    t = tt(d + 1.1)
    out = np.zeros(len(t))
    for h in range(1, min(16, int(9000 / f)) + 1):
        fh = f * h * np.sqrt(1 + .00035 * h * h)
        amp = h ** (-1.1 - soft) * (1 if h % 7 else .3)
        dec = .55 + .32 * h + f / 1400
        for c in (-.6, .5):
            out += amp * np.exp(-t * dec) * np.sin(TAU * fh * 2 ** (c / 1200) * t + h * c)
    rng = np.random.default_rng(int(f))
    knock = filt(rng.standard_normal(len(t)), 'low', 700) * np.exp(-t * 60)
    env = np.where(t > d, np.exp(-(t - d) * 6), 1)
    return fade((out + .35 * knock) * env, .003, .08) * .5


@lru_cache(4096)
def pluck(f, d, damp=.996, bright=.5):
    """Karplus-Strong string, written as one recursive filter."""
    n = int((d + .4) * SR)
    rng = np.random.default_rng(int(f * 7))
    per = SR / f - .5
    N = int(per)
    fr = per - N
    x = np.zeros(n)
    x[:N] = filt(rng.uniform(-1, 1, N * 3), 'low', 1200 + 9000 * bright)[N:N * 2]
    a = np.zeros(N + 3)
    a[0] = 1
    a[N] -= damp * .5 * (1 - fr)
    a[N + 1] -= damp * .5
    a[N + 2] -= damp * .5 * fr
    y = lfilter([1], a, x)
    t = np.arange(n) / SR
    return fade(filt(y, 'high', 60) * np.where(t > d, np.exp(-(t - d) * 14), 1), .001, .05) * .9


@lru_cache(256)
def tanpura(f, d=5.5):
    t = tt(d)
    out = np.zeros(len(t))
    for h in range(1, min(34, int(9000 / f)) + 1):
        bloom = .25 + np.exp(-((t - .10 * h) / (.35 + .05 * h)) ** 2)  # overtones open one after another
        out += h ** -.55 * bloom * np.exp(-t * (.35 + .035 * h)) * np.sin(TAU * f * h * (1 + .00002 * h * h) * t + h)
    return fade(out, .012, .9) * .16


def voice(notes, beat, kind='flute', glide=.07):
    """One unbroken line whose pitch slides between notes, for flute and veena leads."""
    total = sum(b for _, b in notes) * beat
    n = int((total + .6) * SR)
    t = np.arange(n) / SR
    pitch, amp, age = np.zeros(n), np.zeros(n), np.zeros(n)
    pos, last = 0, None
    for name, b in notes:
        i, j = int(pos * SR), int((pos + b * beat) * SR)
        if name != '-':
            m = midi(name)
            k = np.arange(j - i) / SR
            start = last if last is not None else m - .8
            curve = m + (start - m) * np.exp(-k / (glide * .45))
            long = np.clip((k - .32) / .3, 0, 1)
            if kind == 'flute': curve += .22 * long * np.sin(TAU * 5.1 * k)
            else: curve += .42 * long * np.sin(TAU * 4.3 * k) * np.exp(-k * .8)
            pitch[i:j] = curve
            amp[i:j] = 1
            age[i:j] = k
            last = m
        elif last is not None:
            pitch[i:j] = last
        pos += b * beat
    pitch[int(pos * SR):] = last
    ph = TAU * np.cumsum(440 * 2 ** ((pitch - 69) / 12)) / SR
    rng = np.random.default_rng(5)
    if kind == 'flute':
        env = uniform_filter1d(amp * (.75 + .25 * np.exp(-age * 2)), int(.05 * SR))
        breath = filt(rng.standard_normal(n), 'band', [900, 4200]) * .07
        x = np.sin(ph) + .32 * np.sin(2 * ph) + .10 * np.sin(3 * ph) + .03 * np.sin(4 * ph)
        return (x * .5 + breath) * env
    env = uniform_filter1d(amp * np.exp(-age * 1.7), int(.004 * SR))
    x = sum(h ** -.8 * np.exp(-age * .22 * h) * np.sin(h * ph + .6 * np.sin(ph)) for h in range(1, 13))
    return x * env * .42


@lru_cache(64)
def kick(p=48, d=.42, click=.5):
    t = tt(d)
    x = np.sin(TAU * (p * t + 95 / 32 * (1 - np.exp(-t * 32)))) * np.exp(-t * 7.5)
    return fade(np.tanh(x * 1.7) + click * np.exp(-t * 400) * np.sin(TAU * 2400 * t), .001, .06) * .9


@lru_cache(64)
def snare(tone=185, d=.26, bright=6500, seed=1):
    t = tt(d)
    nz = np.random.default_rng(seed).standard_normal(len(t))
    x = .5 * np.sin(TAU * tone * t) * np.exp(-t * 26) + .42 * filt(nz, 'band', [900, bright]) * np.exp(-t * 17)
    return fade(x, .001, .04)


@lru_cache(64)
def hat(d=.05, seed=2, fc=7500):
    t = tt(d * 3)
    return fade(filt(np.random.default_rng(seed).standard_normal(len(t)), 'high', fc, 4) * np.exp(-t / d * 1.6), .0008) * .4


@lru_cache(64)
def clap(seed=3):
    t = tt(.3)
    nz = filt(np.random.default_rng(seed).standard_normal(len(t)), 'band', [900, 5200])
    env = sum(np.where(t >= o, np.exp(-(t - o) * k), 0) for o, k in ((0, 160), (.011, 160), (.022, 160), (.031, 16)))
    return fade(nz * env, .001, .05) * .55


@lru_cache(64)
def tabla(stroke, sa=146.83):
    if stroke == 'ge':
        t = tt(.55)
        return fade(np.sin(TAU * (sa / 2 * .92 * t - 9 * np.exp(-t * 9) / 9 * 1.6)) * np.exp(-t * 6), .002, .08) * .95
    d, ks = {'na': (.32, (.4, 1, .75, .2)), 'tin': (.5, (1, .55, .3, .1)), 'te': (.09, (.3, .3, .3, .3))}[stroke]
    t = tt(d)
    x = sum(a * np.exp(-t * (7 + 5 * i)) * np.sin(TAU * sa * 2 * (i + 1) * t) for i, a in enumerate(ks))
    x += .5 * np.exp(-t * 130) * np.random.default_rng(4).standard_normal(len(t))
    return fade(x * np.exp(-t * (30 if stroke == 'te' else 1)), .001, .03) * .42


@lru_cache(4096)
def chip(f, d, duty=.5, vib=0):
    t = tt(d)
    ph = f * t + (vib * f / 200 / 6 * np.sin(TAU * 6 * t) if vib else 0)
    x = sum(np.sin(np.pi * h * duty) / h * np.cos(TAU * h * ph) for h in range(1, int(min(60, 16000 / f)) + 1))
    return fade(x * np.exp(-t * 1.6), .002, .012) * .5


@lru_cache(4096)
def tri(f, d):
    x = 4 * np.abs((f * tt(d)) % 1 - .5) - 1
    return fade(np.round(x * 7.5) / 7.5, .002, .012) * .6


# ---------- a song: buses, effects and mastering ----------
class Song:
    def __init__(self, bpm, bars, sig=4, tail=3.5, seed=0):
        self.beat, self.bars, self.sig = 60 / bpm, bars, sig
        self.n = int((bars * sig * self.beat + tail) * SR)
        self.music, self.drums, self.rev, self.dly = (np.zeros((2, self.n)) for _ in range(4))
        self.pump, self.rng = np.ones(self.n), np.random.default_rng(seed)

    def at(self, bar, beat=0.0):
        return (bar * self.sig + beat) * self.beat

    def add(self, t, x, g=.5, pan=0.0, rev=0.0, dly=0.0, drum=False):
        i = int(max(t, 0) * SR)
        x = x[:max(0, self.n - i)] * g
        for c, k in ((0, np.cos((pan + 1) * np.pi / 4)), (1, np.sin((pan + 1) * np.pi / 4))):
            s = slice(i, i + len(x))
            (self.drums if drum else self.music)[c, s] += x * k * 1.2
            if rev: self.rev[c, s] += x * k * rev
            if dly: self.dly[c, s] += x * k * dly

    def human(self, amt=.008):
        return self.rng.normal(0, amt)

    def duck(self, t, depth=.6, rel=.22):
        i = int(t * SR)
        k = np.arange(min(int(rel * 3 * SR), self.n - i)) / SR
        self.pump[i:i + len(k)] = np.minimum(self.pump[i:i + len(k)], 1 - depth * np.exp(-k / rel * 1.8))

    def chord(self, t, names, inst, d, g=.2, spread=.5, strum=0.0, **fx):
        for i, nm in enumerate(names):
            p = spread * (2 * i / max(1, len(names) - 1) - 1)
            self.add(t + i * strum, inst(hz(nm), d), g, p, **fx)

    def line(self, t, text, inst, g=.3, legato=.95, pan=0.0, swing=0.0, **fx):
        """'E4:1 -:.5 G4:.5' plays notes with lengths in beats; '-' rests."""
        pos = 0.0
        for nm, b in parse(text):
            if nm != '-':
                off = swing if abs(pos % 1 - .5) < .01 else 0
                self.add(t + (pos + off) * self.beat, inst(hz(nm), round(b * self.beat * legato, 4)),
                         g * (1 + self.human(.06)), pan, **fx)
            pos += b

    def master(self, room=1.8, damp=5200, wet=.5, delay=.75, fb=.42, wobble=0.0, tone=16000, lufs=-15, fade_out=3.0):
        rng = np.random.default_rng(99)
        t = tt(room * 1.3)
        wetbus = np.stack([fftconvolve(self.rev[c], filt(rng.standard_normal(len(t)), 'low', damp)
                                       * np.exp(-t * 6.9 / room) * np.minimum(1, t / .012))[:self.n] for c in (0, 1)]) * .045 * wet
        step, d, echo = int(delay * self.beat * SR), filt(self.dly, 'band', [250, 4200]), np.zeros_like(self.dly)
        for k in range(1, 7):
            if step * k < self.n:
                echo[:, step * k:] += (d[::-1] if k % 2 else d)[:, :self.n - step * k] * fb ** k
        mix = (self.music + wetbus * 2 + echo) * self.pump
        if wobble:
            idx = np.arange(self.n) + wobble * SR * (.6 * np.sin(TAU * .53 * np.arange(self.n) / SR) + .25 * np.sin(TAU * 5.7 * np.arange(self.n) / SR) / 6)
            mix = np.stack([np.interp(idx, np.arange(self.n), c) for c in mix])
        mix = filt(filt(mix + self.drums, 'high', 32), 'low', tone)
        k = int(fade_out * SR)
        mix[:, -k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 1.5
        for _ in range(2):  # loudness, then a look-ahead limiter
            w = filt(filt(mix, 'high', 90), 'high', 60)
            blocks = np.mean(w[:, :self.n // 17640 * 17640].reshape(2, -1, 17640) ** 2, axis=(0, 2)) * 2
            loud = blocks[blocks > blocks.max() * .03].mean()
            mix = mix * 10 ** ((lufs - (-.691 + 10 * np.log10(loud))) / 20)
            pk = maximum_filter1d(np.abs(mix).max(0), 441)
            mix = mix * uniform_filter1d(np.minimum(1, .84 / np.maximum(pk, 1e-6)), 441)
        return np.clip(mix, -.89, .89)


def parse(text):
    return [(a, float(b)) for a, b in (x.split(':') for x in text.split())]


def crackle(s, amt=.02, rain=0.0):
    nz = s.rng.standard_normal(s.n)
    pops = np.where(s.rng.random(s.n) < 7 / SR, s.rng.normal(0, 1, s.n), 0)
    bed = filt(nz, 'band', [1200, 7000]) * amt * .16 + filt(pops, 'band', [900, 6000]) * amt * 13
    s.drums += np.stack([bed, np.roll(bed, 300)])
    if rain:
        for c in (0, 1):
            r = s.rng.standard_normal(s.n)
            swell = 1 + .3 * np.sin(TAU * .07 * np.arange(s.n) / SR + c)
            drops = filt(np.where(s.rng.random(s.n) < 45 / SR, s.rng.exponential(1, s.n), 0), 'band', [1800, 5200])
            s.drums[c] += (filt(r, 'band', [500, 6500]) * .05 * swell + drops * .7) * rain


def lofi_beat(s, b, sw, fill=False, hats=True):
    for bt, v in ((0, .8), (1.75, .4), (2.5, .7)) if b % 2 else ((0, .8), (2.5, .72)):
        t = s.at(b, bt + (sw if bt % 1 == .5 else 0))
        s.add(t, kick(46, .4, .15), v * .72, drum=True)
        s.duck(t, .3, .16)
    for bt in (1, 3): s.add(s.at(b, bt) + .012, snare(172, .24, 4200), .52, .05, rev=.4, drum=True)
    if hats:
        for i in range(8):
            s.add(s.at(b, i / 2 + (sw if i % 2 else 0)) + s.human(.004), hat(.035 if i % 4 else .05, 2 + i % 3, 6500), (.34 if i % 2 else .5) * .6, .25, drum=True)
    if fill:
        for i in range(3): s.add(s.at(b, 3.25 + i / 4), snare(200, .18, 3800, i), .22 + .08 * i, -.1, drum=True)


# ---------- the songs ----------
def rain_on_the_balcony():
    s = Song(76, 28, seed=1); sw = .12
    prog = [('F2', 'A3 C4 E4 G4'), ('E2', 'G3 B3 D4 E4'), ('D2', 'F3 A3 C4 E4'), ('C2', 'E3 G3 B3 D4')]
    mel = ['-:1 E5:.5 G5:.5 A5:1 G5:.5 E5:.5', 'D5:1.5 E5:.5 B4:2', '-:1 C5:.5 D5:.5 E5:1 D5:.5 A4:.5', 'B4:1 G4:3',
           '-:.5 A5:.5 G5:.5 E5:.5 G5:1 C6:1', 'B5:1.5 G5:.5 E5:2', '-:.5 A5:.5 G5:.5 E5:.5 D5:1 C5:1', 'D5:.5 E5:.5 G4:3']
    crackle(s, .02, 1.0)
    for b in range(28):
        root, ch = prog[b % 4]
        s.chord(s.at(b), ch.split(), rhodes, 2.6 * s.beat, .17, .5, .014, rev=.5)
        s.chord(s.at(b, 2.5 + sw), ch.split()[1:], rhodes, 1.1 * s.beat, .10, .5, .01, rev=.5)
        if 4 <= b < 26 and b not in (15,): lofi_beat(s, b, sw, b % 8 == 7)
        if b >= 4:
            s.add(s.at(b), saw(hz(root), 1.3 * s.beat, .01, .5, .6, .1, 260, voices=1), .55)
            s.add(s.at(b, 2.5 + sw), saw(hz(root) * (1.5 if b % 2 else 1), 1.1 * s.beat, .01, .5, .6, .1, 260, voices=1), .45)
        if 8 <= b < 16 or 18 <= b < 26: s.line(s.at(b), mel[(b - 8 if b < 16 else b - 18) % 8], piano, .27, .95, -.12, sw, rev=.8, dly=.25)
    return s.master(2.0, 4200, .9, wobble=.0011, tone=9500, lufs=-16)


def filter_coffee():
    s = Song(86, 32, seed=2); sw = .14
    prog = [('D2', 'F3 A3 C4 E4'), ('G2', 'F3 A3 B3 E4'), ('C2', 'E3 G3 B3 D4'), ('A1', 'G3 C#4 E4 F4')]
    mel = ['A4:.5 C5:.5 D5:.5 E5:1 C5:.5 A4:1', 'B4:.5 D5:.5 E5:1 -:.5 D5:.5 B4:1', 'G4:.5 B4:.5 D5:1 E5:.5 D5:.5 B4:1', 'C#5:1 E5:.5 F5:.5 E5:2',
           'F5:.5 E5:.5 D5:.5 C5:1 A4:.5 C5:1', 'B4:1 A4:.5 G4:.5 F4:1 A4:1', 'G4:1.5 E4:.5 G4:.5 B4:.5 D5:1', 'C#5:.5 A4:.5 G4:3']
    walk = ['D2 F2 A2 F2', 'G2 F2 D2 B1', 'C2 E2 G2 B2', 'A2 G2 E2 C#2']
    guitar = lambda f, d: pluck(f, d, .989, .25)
    crackle(s, .018)
    for b in range(32):
        _, ch = prog[b % 4]
        for bt, g in ((0, .16), (1.5 + sw, .11), (3, .09)): s.chord(s.at(b, bt), ch.split(), rhodes, .9 * s.beat, g, .6, .006, rev=.35)
        if b >= 2:
            for i, nm in enumerate(walk[b % 4].split()): s.add(s.at(b, i) + s.human(.004), pluck(hz(nm), .85 * s.beat, .994, .08), .6)
        if 4 <= b < 30 and b != 19: lofi_beat(s, b, sw, b % 8 == 3)
        if 8 <= b < 16 or 20 <= b < 28: s.line(s.at(b), mel[b % 8 if b < 16 else (b - 20) % 8], guitar, 1.05, 1, .18, sw, rev=.5, dly=.2)
        if 16 <= b < 20: s.line(s.at(b), 'E5:.5 -:.5 D5:.5 -:.5 C5:.5 A4:.5 -:1', lambda f, d: rhodes(f, d, 1.6), .16, 1, -.3, sw, rev=.8, dly=.4)
    return s.master(1.4, 4600, .8, wobble=.0008, tone=10500, lufs=-15.5)


def last_metro_home():
    s = Song(70, 26, seed=3); sw = .1
    prog = [('A1', 'G3 B3 C4 E4'), ('F1', 'A3 C4 E4 G4'), ('C2', 'G3 B3 D4 E4'), ('G1', 'B3 D4 E4 A4')]
    mel = [('E5', 1.5), ('D5', .5), ('C5', 1), ('A4', 1), ('C5', 3), ('-', 1), ('B4', 1.5), ('C5', .5), ('D5', 1), ('G5', 1), ('E5', 3), ('-', 1),
           ('A5', 1.5), ('G5', .5), ('E5', 1), ('C5', 1), ('D5', 1), ('E5', 2), ('-', 1), ('G5', 1), ('E5', 1), ('D5', 1), ('B4', 1), ('A4', 3), ('-', 1)]
    crackle(s, .016, .15)
    for b in range(26):
        root, ch = prog[b % 4]
        for i, nm in enumerate(ch.split()):
            s.add(s.at(b), saw(hz(nm), 3.8 * s.beat, .5, 1, .8, .9, 700, voices=3, det=10), .13, i * .4 - .6, rev=.7)
        for i, k in enumerate((0, 1, 2, 3, 2, 1, 2, 3)): s.add(s.at(b, i / 2 + (sw if i % 2 else 0)), rhodes(hz(ch.split()[k]) * 2, .6 * s.beat, .7), .085, .5 * np.sin(i), rev=.7, dly=.3)
        if b >= 2: s.add(s.at(b), saw(hz(root) * 2, 2.2 * s.beat, .01, .8, .6, .2, 230, voices=1), .55); s.add(s.at(b, 2.5 + sw), saw(hz(root) * 2, 1.2 * s.beat, .01, .8, .6, .2, 230, voices=1), .45)
        if 4 <= b < 24: lofi_beat(s, b, sw, b % 8 == 3, b >= 6)
    for b in (8, 16): s.add(s.at(b), voice(mel, s.beat, 'flute'), .22, .1, rev=1.0, dly=.3)
    return s.master(2.8, 4000, 1.0, wobble=.0009, tone=9500, lufs=-16)


def drone(s, sa, bars=None, g=.5):
    step, k = 1.15, 0
    while k * step < s.n / SR - 5:
        nm = (sa - 5, sa, sa, sa - 12)[k % 4]
        s.add(k * step, tanpura(round(hz(nm), 3)), g, (-.35, .1, .3, -.05)[k % 4], rev=.35)
        k += 1


def hamsadhwani_at_dawn():  # D: Sa Ri Ga Pa Ni = D E F# A C#
    s = Song(84, 32, tail=5, seed=4); sa = midi('D3')
    drone(s, sa, g=.55)
    alap = [('A4', 2), ('C#5', 1), ('D5', 4), ('-', 1), ('D5', 1), ('E5', 1), ('F#5', 3), ('E5', .5), ('D5', .5), ('C#5', 1), ('D5', 3), ('-', 1),
            ('F#5', 1), ('A5', 3), ('F#5', .5), ('E5', .5), ('F#5', 2), ('E5', .5), ('D5', .5), ('C#5', 1), ('A4', 1), ('D5', 4), ('-', 1)]
    s.add(s.at(1), voice(alap, s.beat, 'flute', .16), .34, -.1, rev=1.1, dly=.2)
    gat = ['D4:.5 E4:.5 F#4:1 E4:.5 D4:.5 C#4:.5 D4:.5', 'A3:.5 C#4:.5 D4:1 E4:1 F#4:1', 'A4:1 F#4:.5 E4:.5 F#4:.5 E4:.5 D4:.5 C#4:.5', 'D4:2 A3:1 -:1',
           'F#4:.5 A4:.5 C#5:1 D5:1 C#5:.5 A4:.5', 'F#4:.5 A4:.5 F#4:.5 E4:.5 D4:1 E4:1', 'F#4:.5 E4:.5 D4:.5 C#4:.5 A3:.5 C#4:.5 E4:.5 C#4:.5', 'D4:3 -:1']
    for b0 in (10, 18): s.add(s.at(b0), voice([n for l in gat for n in parse(l)], s.beat, 'veena', .05), .68, .12, rev=.5, dly=.15)
    s.add(s.at(26), voice([n for l in gat[4:6] + [gat[2], 'D4:4'] for n in parse(l)], s.beat, 'veena', .05), .64, .12, rev=.6, dly=.15)
    s.add(s.at(18), voice([('D5', 6), ('-', 2), ('F#5', 4), ('E5', 3), ('-', 1), ('A5', 4), ('F#5', 3), ('-', 1), ('E5', 3), ('C#5', 1), ('D5', 4)], s.beat, 'flute', .14), .2, -.3, rev=1.2)
    theka = [(0, 'ge'), (0, 'na'), (.5, 'te'), (1, 'na'), (1.5, 'tin'), (2, 'na'), (2.5, 'ge'), (2.75, 'te'), (3, 'na'), (3.5, 'te')]
    for b in range(10, 30):
        for bt, st in theka: s.add(s.at(b, bt) + s.human(.004), tabla(st), {'ge': .62, 'na': .5, 'tin': .45, 'te': .3}[st], .12 if st == 'ge' else -.12, rev=.25, drum=True)
        if b % 4 == 1:
            for i in range(4): s.add(s.at(b, 3 + i / 4), tabla(('na', 'te', 'na', 'ge')[i]), .4, -.1, rev=.2, drum=True)
    return s.master(3.0, 5200, .8, tone=14000, lufs=-16.5, fade_out=5)


def kalyani_circuit():  # C: S R G M# P D N
    s = Song(110, 42, seed=5); sa = midi('C3')
    drone(s, sa, g=.36)
    arp = ['C4 E4 F#4 G4 B4 G4 F#4 E4', 'D4 F#4 A4 B4 D5 B4 A4 F#4', 'E4 G4 B4 C5 E5 C5 B4 G4', 'F#4 A4 B4 D5 F#5 D5 B4 A4']
    lead = ['B4:1 C5:.5 D5:.5 E5:2', 'F#5:.5 E5:.5 D5:1 C5:.5 B4:.5 A4:1', 'G4:.5 A4:.5 B4:1 D5:.5 C5:.5 B4:1', 'C5:3 -:1',
            'E5:1 F#5:.5 G5:.5 A5:1 G5:1', 'B5:1 A5:.5 G5:.5 F#5:1 E5:1', 'D5:.5 E5:.5 F#5:.5 E5:.5 D5:.5 C5:.5 B4:1', 'C5:4']
    for b in range(42):
        lvl = min(1, b / 8) if b < 26 else (.5 if b < 30 else 1)
        notes = arp[(b // 2) % 4].split()
        for i in range(16):
            s.add(s.at(b, i / 4), saw(hz(notes[i % 8]), .14, .003, .09, .2, .12, 500 + 1700 * lvl, 1800 * lvl, .06, voices=2), .15 * (1 if i % 4 else 1.35), .5 * np.sin(i * 1.3), rev=.35, dly=.35)
        if 4 <= b < 26 or 30 <= b < 40:
            for i in range(4): s.add(s.at(b, i), kick(47, .36, .3), .72, drum=True); s.duck(s.at(b, i), .5, .16)
            for i in range(8): s.add(s.at(b, i / 2 + .25), saw(hz(('C2', 'C2', 'G2', 'C2')[(b // 2) % 4] if i % 4 != 3 else 'C3'), .16, .004, .1, .5, .06, 330, 500, .05, voices=1), .5)
        if 8 <= b < 26 or 30 <= b < 40:
            for i in range(4): s.add(s.at(b, i + .5), hat(.09, 5), .32, .2, drum=True)
            for bt, st in ((.75, 'na'), (1.5, 'tin'), (2.25, 'na'), (2.75, 'ge'), (3.5, 'na')): s.add(s.at(b, bt), tabla(st, hz('C3')), .34, -.3, rev=.3, drum=True)
            for bt in (1, 3): s.add(s.at(b, bt), clap(), .26, rev=.3, drum=True)
    for b0 in (10, 18, 32):
        s.add(s.at(b0), voice([n for l in lead for n in parse(l)], s.beat, 'veena' if b0 != 18 else 'flute', .06), .5 if b0 != 18 else .28, .05, rev=.7, dly=.3)
    s.add(s.at(26), voice([('G4', 3), ('B4', 1), ('C5', 5), ('-', 1), ('D5', 1), ('E5', 5)], s.beat, 'flute', .16), .26, 0, rev=1.2, dly=.3)
    return s.master(2.2, 5600, .8, lufs=-14.5)


def outer_ring_road():
    s = Song(104, 40, seed=6)
    prog = [('A1', 'A3 C4 E4'), ('F1', 'A3 C4 F4'), ('C2', 'G3 C4 E4'), ('G1', 'G3 B3 D4')]
    mel = ['E5:1.5 D5:.5 C5:1 D5:1', 'E5:1 A5:2 G5:1', 'G5:1.5 E5:.5 C5:1 D5:1', 'D5:2 B4:2', 'C5:1.5 D5:.5 E5:1 A5:1', 'C6:1.5 B5:.5 A5:1 G5:1', 'E5:1 G5:1 C6:1 B5:1', 'D6:2 B5:1 G5:1']
    for b in range(40):
        root, ch = prog[b % 4]; ch = ch.split(); full = 8 <= b < 24 or 28 <= b < 38
        for i, nm in enumerate(ch): s.add(s.at(b), saw(hz(nm), 3.9 * s.beat, .08, 1, .85, .5, 900 if not full else 1700, voices=5, det=9), .17, i * .6 - .6, rev=.5)
        if b >= 2 and not 24 <= b < 26:
            for i in range(8): s.add(s.at(b, i / 2), saw(hz(root) * (2 if i % 4 != 3 else 4), .4 * s.beat, .004, .2, .5, .05, 420, 900, .07, voices=2, det=5), .42)
        if b >= 4:
            up = ch + [ch[1]]
            for i in range(16): s.add(s.at(b, i / 4), saw(hz(up[i % 4]) * (4 if i % 8 > 3 else 2), .1, .002, .07, .1, .08, 1300, 1500, .05, voices=1, odd=True), .075, .7 * (-1) ** i, rev=.3, dly=.4)
        if full or 4 <= b < 8:
            for bt in (0, 2) if b < 8 else (0, 1.5, 2): s.add(s.at(b, bt), kick(50, .4, .4), .75, drum=True); s.duck(s.at(b, bt), .35, .14)
        if full:
            for bt in (1, 3): s.add(s.at(b, bt), snare(190, .4, 7500), .78, rev=1.3, drum=True)
            for i in range(8): s.add(s.at(b, i / 2), hat(.04, 3), .32 if i % 2 else .22, .2, drum=True)
            if b % 8 == 7:
                for i, p in enumerate((110, 95, 80, 65)): s.add(s.at(b, 3 + i / 4), kick(p, .3, .2), .5, .5 - i * .3, rev=.7, drum=True)
        if 8 <= b < 24 or 30 <= b < 38: s.line(s.at(b), mel[b % 8 if b < 24 else (b - 30) % 8], lambda f, d: saw(f, d, .02, .3, .8, .2, 2600, 1200, .15, 12, 3), .34, .95, 0, rev=.6, dly=.5)
    return s.master(2.0, 6500, .9, lufs=-14)


def toll_plaza_2am():
    s = Song(90, 32, seed=7)
    prog = [('D2', 'F3 A3 D4 E4'), ('Bb1', 'F3 A3 Bb3 D4'), ('F2', 'F3 A3 C4 G4'), ('C2', 'E3 G3 C4 D4')]
    mel = ['A5:2 F5:1 E5:1', 'D5:3 -:1', 'C5:1 D5:1 F5:1 A5:1', 'G5:3 -:1', 'A5:1.5 Bb5:.5 A5:1 F5:1', 'D5:2 F5:2', 'E5:1 F5:1 G5:1 C6:1', 'A5:3 -:1']
    for b in range(32):
        root, ch = prog[b % 4]; ch = ch.split()
        for i, nm in enumerate(ch): s.add(s.at(b), saw(hz(nm), 3.9 * s.beat, .35, 1, .9, .9, 620 + 25 * min(b, 24), voices=5, det=12), .15, i * .45 - .7, rev=.8)
        if b >= 2:
            for bt, d in ((0, .7), (.75, .2), (1.5, .4), (2.5, .4), (3.25, .3)): s.add(s.at(b, bt), saw(hz(root), d * s.beat, .005, .3, .6, .08, 300, 500, .08, voices=2, det=6), .55)
        if 4 <= b < 30:
            for bt in (0, 2.5): s.add(s.at(b, bt), kick(46, .45, .3), .75, drum=True); s.duck(s.at(b, bt), .3, .18)
            for bt in (1, 3): s.add(s.at(b, bt), snare(165, .45, 6500), .72, rev=1.6, drum=True)
            for i in range(16): s.add(s.at(b, i / 4), hat(.025, 4, 8500), .2 if i % 4 == 2 else .11, .35, drum=True)
        if b >= 6:
            for i in range(6): s.add(s.at(b, i * .75 % 4 if i * .75 < 4 else 0), chip(hz(ch[i % 4]) * 2, .16, .25), .05, .6 * (-1) ** i, rev=.6, dly=.6)
        if 8 <= b < 16 or 20 <= b < 28: s.line(s.at(b), mel[b % 8 if b < 16 else (b - 20) % 8], lambda f, d: saw(f, d, .05, .4, .85, .3, 1700, 700, .2, 14, 3, True), .36, .95, 0, rev=.9, dly=.5)
    return s.master(2.8, 5200, 1.0, lufs=-14.5)


def paper_boats():
    s = Song(92, 36, sig=3, tail=5, seed=8)
    prog = ['G2 D3 B3 D4', 'E2 B2 G3 D4', 'C2 G2 E3 B3', 'D2 A2 F#3 C4', 'G2 D3 B3 E4', 'B1 F#2 D3 A3', 'C2 G2 E3 D4', 'D2 A2 G3 F#3']
    mel = ['D5:2 B4:1', 'G5:2 F#5:1', 'E5:2 G4:1', 'A4:1 B4:1 C5:1', 'B4:3', 'D5:1 C5:1 A4:1', 'G4:2 E5:1', 'D5:3', 'G5:2 A5:1', 'B5:2 G5:1', 'E5:1 F#5:1 G5:1', 'F#5:2 D5:1', 'E5:3', 'D5:1 C5:1 B4:1', 'C5:1.5 B4:.5 A4:1', 'G4:3']
    for b in range(36):
        n = (prog[b % 8] if b < 34 else 'G2 D3 B3 D4').split(); swell = .75 + .25 * np.sin(np.pi * (b % 8) / 8)
        for i, k in enumerate((0, 1, 2, 3, 2, 1)):
            if b == 35 and i: break
            s.add(s.at(b, i / 2) + s.human(.007), piano(hz(n[k]), 1.6 * s.beat), .34 * swell * (1.15 if i == 0 else .75), -.25 + k * .1, rev=.7)
        if 4 <= b < 34: s.line(s.at(b) + .008, mel[(b - 4) % 16], piano, .52 * swell, 1.1, .15, rev=.9)
        if b >= 20: s.add(s.at(b), saw(hz(n[2]), 2.9 * s.beat, .9, 1, .9, 1.2, 520, voices=5, det=9), .13, -.4, rev=1); s.add(s.at(b), saw(hz(n[3]), 2.9 * s.beat, .9, 1, .9, 1.2, 520, voices=5, det=9), .13, .4, rev=1)
    return s.master(3.2, 4200, 1.0, tone=11000, lufs=-17.5, fade_out=4.5)


def slow_tide():
    s = Song(60, 22, tail=8, seed=9)
    prog = ['D2 A2 F#3 C#4 E4', 'B1 F#2 D3 A3 C#4', 'G1 D2 B2 F#3 A3', 'A1 E2 C#3 G3 B3', 'G1 D2 B2 F#3 D4', 'A1 E2 B2 E3 C#4']
    for k in range(11):
        n = prog[k % 6].split(); b = k * 2
        for i, nm in enumerate(n): s.add(s.at(b) + i * .35, saw(hz(nm), 8.2, 2.6, 2, .9, 3.4, 420 + 90 * i, voices=5, det=11), .22 if i else .20, (-1) ** i * i * .2, rev=.9)
        for i in range(5):
            t = s.at(b) + 1 + i * 1.45 + s.human(.12)
            s.add(t, rhodes(hz(n[2 + int(s.rng.integers(0, 3))]) * 4, 1.8, .5), .075, s.rng.uniform(-.8, .8), rev=1.6, dly=.7)
    t = np.arange(s.n) / SR
    for c in (0, 1):
        wave = filt(s.rng.standard_normal(s.n), 'band', [180, 2600]) * (.5 + .5 * np.sin(TAU * t / 11 + c * .5 - 1.6)) ** 2.4
        s.drums[c] += wave * .13
    return s.master(5.5, 3600, 1.3, delay=1.5, fb=.55, tone=9000, lufs=-19, fade_out=7)


def lamp_left_on():
    s = Song(66, 24, tail=5, seed=10)
    prog = ['E2 B2 G3 D4 F#4', 'C2 G2 E3 B3 D4', 'G2 D3 B3 D4 A4', 'D2 A2 F#3 C#4 E4', 'A1 E2 C4 E4 B4', 'B1 F#2 D4 F#4 A4', 'C2 G2 E4 G4 B4', 'D2 A2 D4 F#4 A4']
    mel = [('B4', 2), ('A4', 1), ('G4', 1), ('E4', 3), ('F#4', 1), ('G4', 2), ('B4', 2), ('A4', 3), ('-', 1), ('C5', 2), ('B4', 1), ('A4', 1), ('F#4', 2), ('B4', 2), ('G4', 2), ('E5', 2), ('D5', 3), ('-', 1)]
    for b in range(24):
        n = prog[b % 8].split()
        s.add(s.at(b), piano(hz(n[0]), 3.8 * s.beat), .55, -.2, rev=.7)
        for i, k in enumerate((1, 2, 3, 4, 3, 2)): s.add(s.at(b, .5 + i / 2) + s.human(.01), piano(hz(n[k]), 1.8 * s.beat), .27, -.2 + k * .1, rev=.8)
        if b >= 8:
            for i, nm in enumerate(n[1:4]): s.add(s.at(b), saw(hz(nm) * (2 if i == 0 else 1), 3.9 * s.beat, 1.1, 1, .9, 1.4, 640, voices=5, det=8), .15, i * .5 - .5, rev=1)
    for rep in (4, 12): s.line(s.at(rep), ' '.join(f'{a}:{d}' for a, d in mel), piano, .50, 1.05, .15, rev=1)
    s.add(s.at(12), voice([(nm if nm == '-' else nm[:-1] + str(int(nm[-1]) + 1), d) for nm, d in mel], s.beat, 'flute', .15), .11, -.2, rev=1.5)
    return s.master(3.6, 4400, 1.0, tone=11000, lufs=-17.5, fade_out=5)


def four_floor(s, b, k=52, open_hat=.36):
    for i in range(4):
        s.add(s.at(b, i), kick(k, .34, .5), .82, drum=True); s.duck(s.at(b, i), .62, .15)
        s.add(s.at(b, i + .5), hat(.11, 5, 7000), open_hat, .15, drum=True)
    for i in range(16): s.add(s.at(b, i / 4), hat(.022, 6, 9000), .16 if i % 2 else .1, -.3, drum=True)
    for bt in (1, 3): s.add(s.at(b, bt), clap(), .52, rev=.45, drum=True)


def dosa_disco():
    s = Song(119, 48, seed=11)
    prog = [('B1', 'A3 D4 F#4'), ('E2', 'G#3 B3 D4'), ('A1', 'G#3 C#4 E4'), ('F#1', 'A#3 C#4 E4')]
    hook = ['F#5:.5 -:.25 F#5:.25 E5:.5 D5:.5 F#5:1 A5:1', 'G#5:.75 F#5:.25 E5:.5 D5:.5 B4:2', 'C#5:.5 -:.25 C#5:.25 E5:.5 G#5:.5 A5:1 G#5:1', 'F#5:.75 E5:.25 C#5:.5 A#4:.5 F#5:2']
    for b in range(48):
        root, ch = prog[b % 4]; ch = ch.split(); f = hz(root) * 2
        groove = 4 <= b < 24 or 28 <= b < 46
        if b < 46 and not 24 <= b < 26: four_floor(s, b) if groove else [s.add(s.at(b, i), kick(52, .34, .5), .7, drum=True) for i in range(4)]
        if groove or b >= 2:
            for i in range(8): s.add(s.at(b, i / 2), saw(f * (2 if i % 2 else 1) * (1.5 if i == 6 else 1), .3 * s.beat, .003, .15, .5, .04, 480, 1300, .05, voices=1), .52)
        for bt in (.5, 1.25, 2.5, 3.25): s.chord(s.at(b, bt), ch, lambda x, d: pluck(x * 2, d, .975, .7), .16, .34, .6, .004, rev=.3)
        if groove:
            for i, nm in enumerate(ch): s.add(s.at(b), saw(hz(nm) * 2, 3.9 * s.beat, .12, 1, .8, .3, 2100, voices=5, det=11), .085, i * .8 - .8, rev=.7)
        if 8 <= b < 24 or 32 <= b < 46: s.line(s.at(b), hook[b % 4], lambda x, d: saw(x, d, .012, .15, .6, .12, 2400, 2200, .1, 10, 4), .36, .85, 0, rev=.5, dly=.35)
        if 24 <= b < 28: s.line(s.at(b), hook[b % 4], lambda x, d: rhodes(x / 2, d, 1.6), .3, .9, 0, rev=.8, dly=.5)
        if b in (7, 23, 27, 31):
            for i in range(8): s.add(s.at(b, 2 + i / 4), snare(200 + 12 * i, .14, 7000), .18 + .05 * i, drum=True)
    return s.master(1.5, 7000, .8, lufs=-13.5)


def ghee_roast():
    s = Song(123, 50, seed=12)
    prog = [('C2', 'Eb3 G3 Bb3 D4'), ('C2', 'Eb3 G3 Bb3 D4'), ('Ab1', 'Eb3 G3 C4 D4'), ('Bb1', 'F3 A3 C4 D4')]
    organ = lambda f, d: fade(sum(a * np.sin(TAU * f * h * tt(d)) for h, a in ((1, 1), (2, .6), (3, .35), (4, .12))) * np.exp(-tt(d) * 6), .003, .04) * .5
    bassl = ((0, 1), (.75, 1), (1.5, 1.5), (2.25, 1), (2.75, 2), (3.5, 1.2))
    vox = [('G4', .5), ('-', .5), ('Bb4', .5), ('C5', 1), ('-', 1.5), ('Eb5', .5), ('D5', .5), ('C5', .5), ('Bb4', 1), ('G4', 1), ('-', .5)]
    for b in range(50):
        root, ch = prog[(b // 1) % 4]; ch = ch.split()
        on = 2 <= b < 24 or 28 <= b < 48
        if on: four_floor(s, b, 49, .34 if b >= 8 else .12)
        op = .4 + .6 * min(1, (b % 24) / 12)
        for bt in (.75, 1.5, 2.75, 3.5) if b % 2 else (0, .75, 2.25, 3): s.chord(s.at(b, bt), ch, organ, .26, .22 * op + .05, .7, rev=.5, dly=.3)
        if b >= 4 and not 24 <= b < 28:
            for bt, m in bassl: s.add(s.at(b, bt), saw(hz(root) * (m if m in (1, 2) else 1.5 if m == 1.5 else 1.189), .22, .004, .12, .6, .05, 260, 500, .05, voices=1), .62)
        if 24 <= b < 30 or b >= 40:
            for i, nm in enumerate(ch): s.add(s.at(b), saw(hz(nm) * 2, 3.9 * s.beat, .4, 1, .9, .5, 900 + 160 * (b % 8), voices=5, det=12), .09, i * .5 - .75, rev=.9)
        if on:
            for bt in (.25, 1.75, 2.5): s.add(s.at(b, bt), tabla('tin', hz('C3')), .2, .45, rev=.4, dly=.2, drum=True)
    for b0 in (12, 16, 20, 32, 36, 40, 44): s.add(s.at(b0), voice(vox, s.beat, 'flute', .04), .38, 0, rev=.8, dly=.55)
    return s.master(1.8, 6000, .9, lufs=-13.5)


def chip_song(bpm, bars, prog, mel, seed, lead_duty=.25, drive=False):
    s = Song(bpm, bars, tail=1.5, seed=seed)
    for b in range(bars):
        root, ch = prog[b % len(prog)]; ch = ch.split(); br = bars // 2 - 2 <= b < bars // 2 + 2
        for i in range(8): s.add(s.at(b, i / 2), tri(hz(root) * (2 if i % 2 else 1), .42 * s.beat), .42)
        for i in range(16): s.add(s.at(b, i / 4), chip(hz(ch[i % 3]) * (2 if i % 6 > 2 else 1), .22 * s.beat, .125), .16, .45, dly=.12)
        if b >= 4 and not br:
            for i in range(4):
                s.add(s.at(b, i), kick(60, .16, .4) if i % 2 == 0 else snare(210, .13, 9000), .55, drum=True)
                s.add(s.at(b, i + .5), hat(.03, 7, 6000), .4, drum=True)
                if drive: s.add(s.at(b, i + .75), hat(.02, 8, 6000), .3, drum=True)
        if b >= 2: s.line(s.at(b), mel[(b - 2) % len(mel)], lambda f, d: chip(f, d, lead_duty, 1), .42, .9, -.2, dly=.35)
        if b >= bars // 2 + 2: s.line(s.at(b), mel[(b - 2) % len(mel)], lambda f, d: chip(f / 2, d, .5), .15, .9, .3)
    s.line(s.at(bars), f'{prog[0][1].split()[0][:-1]}5:1', lambda f, d: chip(f, d * 2, .5), .4)
    s.add(s.at(bars), tri(hz(prog[0][0]), .7), .6)
    return s.master(.5, 7000, .25, delay=.75, fb=.35, lufs=-15, fade_out=.8)


def bazaar_run():
    return chip_song(148, 48, [('C2', 'E4 G4 C5'), ('A1', 'E4 A4 C5'), ('F1', 'F4 A4 C5'), ('G1', 'D4 G4 B4')],
        ['G5:.5 E5:.5 C5:.5 E5:.5 G5:1 C6:1', 'B5:.5 A5:.5 E5:1 -:.5 E5:.5 A5:1', 'A5:.5 C6:.5 A5:.5 F5:.5 G5:.5 A5:.5 F5:1', 'G5:1 D5:.5 E5:.5 G5:2',
         'E5:.5 G5:.5 C6:.5 G5:.5 E6:1 D6:1', 'C6:.5 B5:.5 A5:1 E5:.5 A5:.5 C6:1', 'D6:.5 C6:.5 A5:.5 F5:.5 A5:1 C6:1', 'B5:.5 G5:.5 A5:.5 B5:.5 C6:2'], 13)


def boss_at_the_barber():
    return chip_song(166, 52, [('E2', 'E4 G4 B4'), ('E2', 'E4 G4 C5'), ('D2', 'D4 F#4 A4'), ('B1', 'D#4 F#4 B4')],
        ['E5:.5 E5:.5 G5:.5 E5:.5 B5:.5 A5:.5 G5:.5 F#5:.5', 'G5:.5 E5:.5 -:.5 C6:.5 B5:1 G5:1', 'F#5:.5 F#5:.5 A5:.5 F#5:.5 D6:.5 C6:.5 A5:.5 F#5:.5', 'D#5:.5 F#5:.5 A5:.5 B5:.5 D#6:2',
         'E6:1 B5:.5 G5:.5 E5:.5 G5:.5 B5:1', 'C6:.5 B5:.5 A5:.5 G5:.5 E5:2', 'D5:.5 F#5:.5 A5:.5 D6:.5 C6:.5 A5:.5 F#5:1', 'B5:.5 A5:.5 F#5:.5 D#5:.5 E5:2'], 14, .5, True)


SONGS = [rain_on_the_balcony, filter_coffee, last_metro_home, hamsadhwani_at_dawn, kalyani_circuit, outer_ring_road, toll_plaza_2am,
         paper_boats, slow_tide, lamp_left_on, dosa_disco, ghee_roast, bazaar_run, boss_at_the_barber]


def render(fn):
    slug = fn.__name__.replace('_', '-')
    x = fn()
    path = os.path.join(OUT, slug + '.mp3')
    pcm = (x.T * 32767).astype('<i2').tobytes()
    subprocess.run([os.environ.get('FFMPEG', 'ffmpeg'), '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '112k', '-map_metadata', '-1', path], input=pcm, check=True)
    if os.environ.get('WAV_DIR'): np.save(os.path.join(os.environ['WAV_DIR'], slug), x.astype('f4'))
    mono = np.abs(x).max(0)
    rms = np.array([np.sqrt((c ** 2).mean()) for c in np.array_split(mono, 140)])
    peaks = np.clip(np.round((rms / rms.max()) ** 1.3 * 35), 2, 35).astype(int)
    return slug, round(x.shape[1] / SR, 1), ''.join('0123456789abcdefghijklmnopqrstuvwxyz'[p] for p in peaks)


if __name__ == '__main__':
    want = set(sys.argv[1:])
    dest = os.path.join(HERE, '..', 'js', 'peaks.js')
    data = json.loads(open(dest).read().split('=', 1)[1].rstrip(';\n')) if os.path.exists(dest) else {}
    with Pool(4) as pool:
        for slug, dur, peaks in pool.imap(render, [f for f in SONGS if not want or f.__name__.replace('_', '-') in want]):
            data[slug] = [dur, peaks]
            print(f'{slug:24}{dur:7.1f}s')
    order = [f.__name__.replace('_', '-') for f in SONGS]
    with open(dest, 'w') as f:
        f.write('/* Length and loudness outline of each bundled track. Written by tools/make_music.py. */\nwindow.HAADU_PEAKS = {\n')
        f.write(',\n'.join(f'  {json.dumps(k)}: {json.dumps(data[k])}' for k in order if k in data) + '\n};\n')
