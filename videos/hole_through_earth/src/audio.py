"""Builds music bed + SFX + voice mix (48 kHz stereo) -> mix.wav"""
import json, os, numpy as np, soundfile as sf
from scipy import signal

D = os.path.dirname(os.path.abspath(__file__))
SR = 48000
TOTAL = 978 / 30
N = int(TOTAL * SR) + SR
rng = np.random.default_rng(4)

VO_START = {'hook': 0.10, 'freeze': 2.85, 'speed': 6.85, 'heat': 11.9, 'pop': 15.5, 'back': 19.8, 'twist': 21.7, 'real': 26.7}
HIT = 647 / 30 + float(open(os.path.join(D, 'frames', 's7_hit.txt')).read())


def T(s):
    return int(s * SR)


def env(n, a=0.01, r=0.2):
    e = np.ones(n)
    na, nr = min(n, T(a)), min(n, T(r))
    e[:na] = np.linspace(0, 1, na)
    if nr:
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], 'bandpass', fs=SR, output='sos')
    return signal.sosfilt(sos, x)


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'lowpass', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'highpass', fs=SR, output='sos'), x)


def sweep_noise(dur, f0, f1, q=0.5):
    """noise through a band-pass whose centre sweeps f0->f1 (block-wise)."""
    n = T(dur)
    x = rng.standard_normal(n)
    out = np.zeros(n)
    blk = 1024
    for i in range(0, n, blk):
        k = i / n
        fc = f0 * (f1 / f0) ** k
        lo, hi = max(30, fc * (1 - q)), min(SR / 2 - 100, fc * (1 + q))
        seg = x[max(0, i - 2048):i + blk]
        y = bp(seg, lo, hi)
        out[i:i + blk] = y[-len(out[i:i + blk]):]
    return out / (np.abs(out).max() + 1e-9)


def tone(dur, f0, f1=None, kind='sine'):
    n = T(dur)
    f1 = f1 or f0
    f = np.geomspace(f0, f1, n)
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == 'sine':
        return np.sin(ph)
    if kind == 'saw':
        return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == 'tri':
        return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1


mixL = np.zeros(N)
mixR = np.zeros(N)


def add(x, at, gain=1.0, pan=0.0):
    i = T(at)
    x = x[:max(0, N - i)]
    l, r = np.sqrt(0.5 * (1 - pan)), np.sqrt(0.5 * (1 + pan))
    mixL[i:i + len(x)] += x * gain * l * 1.414
    mixR[i:i + len(x)] += x * gain * r * 1.414


# ------------------------------------------------------------- music bed (110 bpm)
bpm = 110
beat = 60 / bpm
mus = np.zeros(N)
musR = np.zeros(N)
roots = [55.0, 55.0, 43.65, 49.0]  # A A F G (bass)
arp_notes = [[220, 261.6, 329.6, 440], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 349.2], [196, 246.9, 293.7, 392]]
nbeats = int(TOTAL / beat) + 2
for b in range(nbeats):
    t0 = b * beat
    bar = (b // 4) % 4
    # kick on every beat (soft)
    k = tone(0.25, 120, 42) * np.exp(-np.linspace(0, 12, T(0.25)))
    i = T(t0)
    seg = mus[i:i + len(k)]
    seg += k[:len(seg)] * 0.55
    # bass 8ths
    for h in range(2):
        bs = tone(beat / 2 * 0.9, roots[bar], kind='saw')
        bs = lp(bs, 380) * env(len(bs), 0.005, 0.05)
        j = T(t0 + h * beat / 2)
        sg = mus[j:j + len(bs)]
        sg += bs[:len(sg)] * 0.22
    # hat on offbeat
    hh = hp(rng.standard_normal(T(0.05)), 7000) * np.exp(-np.linspace(0, 8, T(0.05)))
    j = T(t0 + beat / 2)
    sg = musR[j:j + len(hh)]
    sg += hh[:len(sg)] * 0.08
    # arp 16ths
    for q in range(4):
        fq = arp_notes[bar][(b * 4 + q) % 4] * 2
        a = tone(beat / 4 * 0.8, fq, kind='tri') * env(T(beat / 4 * 0.8), 0.003, 0.08)
        j = T(t0 + q * beat / 4)
        tgt = mus if (q % 2) else musR
        sg = tgt[j:j + len(a)]
        sg += a[:len(sg)] * 0.05
musL = mus.copy()
musR = musR + mus
# ducking: music low-passed + quieter during the freeze (2.75-6.6s)
tt = np.arange(N) / SR
fz = ((tt > 2.75) & (tt < 6.6)).astype(float)
fz = np.convolve(fz, np.ones(T(0.08)) / T(0.08), 'same')
for ch in (musL, musR):
    low = lp(ch, 500)
    ch[:] = ch * (1 - fz) + low * fz * 0.8
mgain = 0.33
mixL += musL * mgain
mixR += musR * mgain

# ------------------------------------------------------------- SFX
# hook: jump "hup" whoosh + falling wind
add(sweep_noise(0.45, 300, 2500) * env(T(0.45), 0.05, 0.3), 0.32, 0.35)
fall = sweep_noise(2.2, 200, 1400, 0.6) * np.linspace(0.1, 1, T(2.2)) ** 1.5
add(fall * env(len(fall), 0.3, 0.15), 0.6, 0.5)
# FREEZE: impact + shimmer
imp = tone(0.9, 90, 35) * np.exp(-np.linspace(0, 6, T(0.9)))
imp += lp(rng.standard_normal(T(0.9)), 2000) * np.exp(-np.linspace(0, 14, T(0.9))) * 0.6
add(imp, 2.72, 0.9)
sh = sum(tone(1.6, f) for f in (1318, 1760, 2637)) * np.exp(-np.linspace(0, 4, T(1.6))) / 3
add(sh, 2.74, 0.18, -0.3)
add(sh, 2.76, 0.18, 0.3)
# unfreeze whoosh into s3
add(sweep_noise(0.7, 2500, 200) * env(T(0.7), 0.3, 0.2), 6.45, 0.4)
# s3 rush
rush = lp(rng.standard_normal(T(5.0)), 900) * np.linspace(0.2, 1.0, T(5.0)) ** 2
rush *= env(len(rush), 0.3, 1.4)
add(rush / np.abs(rush).max(), 6.75, 0.25)
# s4 heat roar + crackle
roar = lp(rng.standard_normal(T(3.7)), 300)
roar = roar / np.abs(roar).max() * env(T(3.7), 0.3, 0.5)
add(roar, 11.7, 0.45)
cr = np.zeros(T(3.6))
for _ in range(120):
    i = rng.integers(0, len(cr) - 400)
    cr[i:i + 300] += hp(rng.standard_normal(300), 2500) * np.exp(-np.linspace(0, 8, 300)) * rng.uniform(0.3, 1)
add(cr, 11.75, 0.12, 0.2)
# s5 rise whoosh + pop
add(sweep_noise(1.6, 150, 1800) * env(T(1.6), 0.1, 0.25), 15.3, 0.45)
pop = tone(0.18, 300, 900) * np.exp(-np.linspace(0, 10, T(0.18)))
add(pop, 16.85, 0.5)
# little "ding" at "for one second"
ding = (tone(0.8, 1567) + 0.5 * tone(0.8, 3135)) * np.exp(-np.linspace(0, 6, T(0.8)))
add(ding, 18.6, 0.18)
# s6 fall back whoosh (oscillating)
osc = sweep_noise(1.9, 200, 1200, 0.5)
osc *= 0.5 + 0.5 * np.abs(np.sin(np.linspace(0, np.pi * 3.2, len(osc))))
add(osc * env(len(osc), 0.05, 0.2), 19.45, 0.45)
# s7 rumble spin + bonk
rum = lp(rng.standard_normal(T(5)), 120)
add(rum / np.abs(rum).max() * env(T(5), 0.5, 0.5), 21.55, 0.3)
add(sweep_noise(1.1, 300, 1500) * env(T(1.1), 0.1, 0.1), HIT - 1.0, 0.35)
bonk = tone(0.45, 520, 180) * np.exp(-np.linspace(0, 7, T(0.45)))
bonk += 0.5 * tone(0.45, 780, 270) * np.exp(-np.linspace(0, 9, T(0.45)))
bonk[:T(0.01)] += rng.standard_normal(T(0.01)) * 0.8
add(bonk, HIT, 0.75)
tw = tone(0.9, 2000, 2400) * (0.5 + 0.5 * np.sin(np.linspace(0, 60, T(0.9)))) * env(T(0.9), 0.05, 0.4)
add(tw, HIT + 0.25, 0.08)  # dizzy tweet
# s8a zoom-out whoosh
add(sweep_noise(3.0, 2500, 120, 0.6) * env(T(3.0), 0.8, 0.8), 27.3, 0.35)
# s8b: birds-ish chirps for the surface + question sting
for k in range(4):
    add(tone(0.12, 3200, 4200) * env(T(0.12), 0.01, 0.05), 30.8 + k * 0.33, 0.05, 0.4)
add(sweep_noise(0.5, 400, 2500) * env(T(0.5), 0.05, 0.2), 32.2, 0.2)  # leads into the jump whoosh at loop

# ------------------------------------------------------------- voice
vo = np.zeros(N)
for key, st in VO_START.items():
    a, sr = sf.read(os.path.join(D, 'vo', key + '.wav'))
    a = signal.resample_poly(a, SR, sr)
    i = T(st)
    vo[i:i + len(a)] += a[:N - i]
# light voice EQ: presence + gentle compression
vo = vo + 0.25 * bp(vo, 2500, 6000)
thr = 0.25
mag = np.abs(vo)
gainc = np.where(mag > thr, (thr + (mag - thr) * 0.4) / np.maximum(mag, 1e-9), 1.0)
gainc = np.convolve(gainc, np.ones(240) / 240, 'same')
vo = vo * gainc
vo = vo / np.abs(vo).max() * 0.9
# duck music+sfx under voice a little
voe = np.convolve(np.abs(vo), np.ones(T(0.15)) / T(0.15), 'same')
duck = 1 - 0.35 * np.clip(voe / 0.08, 0, 1)
mixL *= duck
mixR *= duck
mixL += vo
mixR += vo

out = np.stack([mixL, mixR], 1)[:T(TOTAL)]
# short fade in/out for clean looping
f = T(0.03)
out[:f] *= np.linspace(0, 1, f)[:, None]
out[-f:] *= np.linspace(1, 0, f)[:, None]
out = out / np.abs(out).max() * 0.8
sf.write(os.path.join(D, 'mix.wav'), out, SR)
print('ok', out.shape[0] / SR, 'hit', HIT)
