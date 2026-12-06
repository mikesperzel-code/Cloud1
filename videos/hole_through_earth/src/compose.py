"""Upscale rendered frames to 1080x1920 and add captions + infographics. Writes out/%04d.jpg and captions.srt"""
import json, os, re, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

D = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(D, '..', 'fonts')
ANTON = os.path.join(FONTS, 'Anton-Regular.ttf')
SYM = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
W, H = 1080, 1920
FPS = 30
TOTAL = 978
YEL = (255, 214, 31)
SHOTS = {
    's1': (0, 81), 's2': (81, 201), 's3': (201, 353), 's4': (353, 461),
    's5': (461, 590), 's6': (590, 647), 's7': (647, 797), 's8a': (797, 920), 's8b': (920, 978),
}
VO_START = {'hook': 0.10, 'freeze': 2.85, 'speed': 6.85, 'heat': 11.9, 'pop': 15.5, 'back': 19.8, 'twist': 21.7, 'real': 26.7}
HIT = 647 / 30 + float(open(os.path.join(D, 'frames', 's7_hit.txt')).read())
S7POS = {int(k): v for k, v in json.load(open(os.path.join(D, 's7_pos.json'))).items()}

_fc = {}


def font(size, path=ANTON):
    k = (size, path)
    if k not in _fc:
        _fc[k] = ImageFont.truetype(path, size)
    return _fc[k]


# ------------------------------------------------------------ word timings
meta = {m['key']: m for m in json.load(open(os.path.join(D, 'vo', 'meta.json')))}
WORDS = []  # (start, end, word, line_key)
for key, st in VO_START.items():
    m = meta[key]
    words = m['text'].split()
    wts = []
    for w in words:
        x = len(re.sub(r'[^A-Za-z0-9]', '', w)) + 2.0
        wts.append(x)
    pauses = []
    for w in words:
        p = 0
        if w.endswith('...'):
            p = 9
        elif w[-1] in '.?!':
            p = 7
        elif w[-1] in ',:':
            p = 4
        pauses.append(p)
    tot = sum(wts) + sum(pauses[:-1])
    dur = m['dur'] - 0.1
    t = st + 0.05
    for w, wt, p in zip(words, wts, pauses):
        d = dur * wt / tot
        WORDS.append((t, t + d, w, key))
        t += d + dur * p / tot


def word_time(key, word, nth=0):
    c = 0
    for s, e, w, k in WORDS:
        if k == key and re.sub(r'[^a-z\-]', '', w.lower()) == word:
            if c == nth:
                return s
            c += 1
    raise KeyError(word)


# caption chunks: up to 3 words, break after punctuation
CHUNKS = []
cur = []
for i, (s, e, w, k) in enumerate(WORDS):
    cur.append(i)
    nxt_new_line = i + 1 < len(WORDS) and WORDS[i + 1][3] != k
    if len(cur) == 3 or w[-1] in '.,?!:' or nxt_new_line or i == len(WORDS) - 1:
        CHUNKS.append(cur)
        cur = []


def chunk_at(t):
    for c in CHUNKS:
        s = WORDS[c[0]][0]
        e = WORDS[c[-1]][1] + 0.12
        if s - 0.03 <= t <= e:
            return c
    return None


# ------------------------------------------------------------ drawing helpers
def pop(t, t0, dur=0.22):
    """easeOutBack scale for pop-in animation"""
    x = (t - t0) / dur
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    c1 = 1.70158
    return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2


def text_img(txt, size, fill=(255, 255, 255), stroke=10, sfill=(0, 0, 0), path=ANTON, shadow=True):
    f = font(size, path)
    bb = f.getbbox(txt, stroke_width=stroke)
    w, h = bb[2] - bb[0] + 20, bb[3] - bb[1] + 20
    im = Image.new('RGBA', (w + 16, h + 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if shadow:
        d.text((10 - bb[0] + 8, 10 - bb[1] + 10), txt, font=f, fill=(0, 0, 0, 140), stroke_width=stroke, stroke_fill=(0, 0, 0, 140))
        im = im.filter(ImageFilter.GaussianBlur(4))
        d = ImageDraw.Draw(im)
    d.text((10 - bb[0], 10 - bb[1]), txt, font=f, fill=fill, stroke_width=stroke, stroke_fill=sfill)
    return im


def paste_c(base, im, cx, cy, scale=1.0, rot=0.0):
    if scale <= 0.01:
        return
    if scale != 1.0:
        im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.LANCZOS)
    if rot:
        im = im.rotate(rot, expand=True, resample=Image.BICUBIC)
    base.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))


def card(lines, cx, cy, scale, bg=(15, 15, 25, 210), pad=28, accent=YEL):
    """lines: list of (text, size, color)"""
    ims = [text_img(t, s, c, stroke=6, shadow=False) for t, s, c in lines]
    w = max(i.width for i in ims) + pad * 2
    h = sum(i.height for i in ims) + pad * 2 - 10 * (len(ims) - 1)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), 28, fill=bg, outline=accent + (255,), width=6)
    y = pad
    for i in ims:
        im.alpha_composite(i, ((w - i.width) // 2, y))
        y += i.height - 10
    paste_c(BASE[0], im, cx, cy, scale)


BASE = [None]


def gauge(base, cx, cy, r, val, vmax, label, unit, scale=1.0):
    if scale <= 0.01:
        return
    s = int(r * 2 + 80)
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = s / 2
    d.ellipse((c - r - 18, c - r - 18, c + r + 18, c + r + 18), fill=(12, 12, 22, 215), outline=(255, 255, 255, 255), width=6)
    a0, a1 = 135, 405
    d.arc((c - r, c - r, c + r, c + r), a0, a1, fill=(70, 70, 90, 255), width=26)
    frac = max(0, min(1, val / vmax))
    if frac > 0.002:
        # coloured arc green->yellow->red
        steps = 60
        for i in range(int(steps * frac)):
            aa = a0 + (a1 - a0) * i / steps
            k = i / steps
            col = (int(80 + 175 * min(1, k * 2)), int(220 - 200 * max(0, k * 2 - 1)), 40, 255)
            d.arc((c - r, c - r, c + r, c + r), aa, aa + (a1 - a0) / steps + 0.8, fill=col, width=26)
    ang = math.radians(a0 + (a1 - a0) * frac)
    d.line((c, c, c + math.cos(ang) * (r - 30), c + math.sin(ang) * (r - 30)), fill=(255, 60, 40, 255), width=10)
    d.ellipse((c - 18, c - 18, c + 18, c + 18), fill=(255, 255, 255, 255))
    v = text_img(f'{int(val):,}', 92, (255, 255, 255), 5, shadow=False)
    im.alpha_composite(v, (int(c - v.width / 2), int(c + r * 0.12)))
    u = text_img(unit, 44, YEL, 4, shadow=False)
    im.alpha_composite(u, (int(c - u.width / 2), int(c + r * 0.12 + v.height - 18)))
    l = text_img(label, 40, (200, 220, 255), 4, shadow=False)
    im.alpha_composite(l, (int(c - l.width / 2), int(c - r * 0.62)))
    paste_c(base, im, cx, cy, scale)


def burst(base, cx, cy, scale, txt='BONK!'):
    if scale <= 0.01:
        return
    s = 520
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pts = []
    for i in range(28):
        a = i / 28 * math.tau
        rr = (230 if i % 2 == 0 else 150) + (i * 37 % 23)
        pts.append((s / 2 + math.cos(a) * rr, s / 2 + math.sin(a) * rr * 0.75))
    d.polygon(pts, fill=(255, 230, 40, 255), outline=(0, 0, 0, 255), width=10)
    t = text_img(txt, 130, (255, 60, 30), 9, shadow=False)
    im.alpha_composite(t, (int(s / 2 - t.width / 2), int(s / 2 - t.height / 2)))
    paste_c(base, im, cx, cy, scale, rot=-8)


def thermo(base, x, y, frac, scale):
    if scale <= 0.01:
        return
    w, h = 120, 560
    im = Image.new('RGBA', (w + 40, h + 80), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((40, 10, 40 + 60, h), 30, fill=(20, 20, 30, 220), outline=(255, 255, 255, 255), width=6)
    d.ellipse((20, h - 50, 120, h + 50), fill=(255, 70, 20, 255), outline=(255, 255, 255, 255), width=6)
    top = h - 30 - (h - 60) * frac
    for yy in range(int(top), h - 20):
        k = (h - yy) / h
        d.line((52, yy, 88, yy), fill=(255, int(60 + 180 * k), 20, 255))
    paste_c(base, im, x, y, scale)


def arrow(d, p0, p1, col=(255, 255, 255, 255), w=10):
    d.line((p0, p1), fill=col, width=w)
    a = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
    L = 34
    pts = [p1, (p1[0] - L * math.cos(a - 0.45), p1[1] - L * math.sin(a - 0.45)), (p1[0] - L * math.cos(a + 0.45), p1[1] - L * math.sin(a + 0.45))]
    d.polygon(pts, fill=col)


# ------------------------------------------------------------ per frame
def shot_of(f):
    for k, (a, b) in SHOTS.items():
        if a <= f < b:
            return k, (f - a) / FPS
    return None, 0


def frame_path(f):
    k, _ = shot_of(f)
    return os.path.join(D, 'frames', k, '%04d.png' % f)


def compose(f):
    t = f / FPS
    shot, lt = shot_of(f)
    src = Image.open(frame_path(f)).convert('RGB')
    im = src.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 60, 2))
    # --- shot-specific grading / fx
    if shot == 's2':
        g = ImageEnhance.Color(im).enhance(0.35)
        arr = np.asarray(g).astype(np.float32)
        arr = arr * np.array([0.72, 0.9, 1.18]) + np.array([5, 15, 35])
        fl = max(0.0, 1 - lt / 0.25)
        arr = arr * (1 - fl) + 255 * fl
        im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    if shot == 's4':  # heat shimmer
        arr = np.asarray(im)
        out = np.empty_like(arr)
        for y in range(0, H, 2):
            sh = int(5 * math.sin(y * 0.035 + t * 22))
            out[y:y + 2] = np.roll(arr[y:y + 2], sh, axis=1)
        im = Image.fromarray(out)
    if shot == 's7' and t >= HIT:  # impact shake
        k = math.exp(-(t - HIT) * 7)
        dx, dy = int(26 * k * math.sin(t * 90)), int(18 * k * math.cos(t * 77))
        im = im.transform(im.size, Image.AFFINE, (1, 0, dx, 0, 1, dy), resample=Image.BILINEAR)
    # vignette
    base = im.convert('RGBA')
    base.alpha_composite(VIGN)
    BASE[0] = base
    d = ImageDraw.Draw(base)

    # --- infographics
    if shot == 's1':
        sc = pop(t, 0.0, 0.18) if t > 0 else 1.0
        paste_c(base, text_img('HOLE THROUGH', 118, (255, 255, 255), 11), W / 2, 250, 1.0)
        paste_c(base, text_img('THE EARTH', 150, YEL, 12), W / 2, 395, 1.0)
    elif shot == 's2':
        paste_c(base, text_img('TIME FROZEN', 104, (190, 230, 255), 10), W / 2, 230, pop(lt, 0.05))
        tn = word_time('freeze', 'nineteen')
        if t >= tn - 0.1:
            card([('FREE FALL TO THE CENTER', 50, (255, 255, 255)), ('19 MINUTES', 120, YEL)], W / 2, 520, pop(t, tn - 0.1))
    elif shot == 's3':
        k = min(1.0, lt / 3.4)
        val = 30000 * k
        gauge(base, W / 2, 400, 230, val, 30000, 'SPEED', 'KM/H', pop(lt, 0.05))
        depth = 6371 * min(1.0, k * k) if lt < 3.4 else 6371
        paste_c(base, text_img(f'DEPTH  {int(depth):,} KM', 64, (255, 255, 255), 7), W / 2, 715, pop(lt, 0.15))
        tw = word_time('speed', 'weightless')
        if t >= tw - 0.05:
            card([('WEIGHTLESS', 96, (120, 230, 255))], W / 2, 1610, pop(t, tw - 0.05))
    elif shot == 's4':
        k = min(1.0, lt / 1.4)
        temp = int(5500 * (1 - (1 - k) ** 3))
        thermo(base, 150, 520, k * 0.95, pop(lt, 0.0))
        paste_c(base, text_img(f'≈{temp:,}°C', 150, (255, 120, 40), 12), W / 2 + 80, 330, pop(lt, 0.05))
        ts = word_time('heat', 'sun')
        if t >= ts - 0.25:
            card([('= SURFACE OF THE SUN', 66, YEL)], W / 2 + 80, 520, pop(t, ts - 0.25))
    elif shot == 's5':
        paste_c(base, text_img('OTHER SIDE', 118, (255, 255, 255), 11), W / 2, 230, pop(lt, 0.05))
        paste_c(base, text_img('OF THE EARTH', 92, YEL, 9), W / 2, 350, pop(lt, 0.12))
        t38 = word_time('pop', 'thirty-eight')
        if t >= t38:
            card([('TRIP TIME', 50, (255, 255, 255)), ('38 MIN', 110, YEL)], W / 2, 590, pop(t, t38))
        t1 = word_time('pop', 'one')
        if t >= t1 - 0.1 and lt < 4.25:
            card([('1 SECOND', 90, (255, 90, 70))], W / 2, 1600, pop(t, t1 - 0.1), accent=(255, 90, 70))
    elif shot == 's6':
        tf = word_time('back', 'forever')
        paste_c(base, text_img('↕', 200, (120, 230, 255), 10, path=SYM), W / 2 + 330, 560, pop(lt, 0.0))
        if t >= tf - 0.1:
            paste_c(base, text_img('FOREVER', 170, YEL, 13), W / 2, 300, pop(t, tf - 0.1))
            paste_c(base, text_img('∞', 140, (255, 255, 255), 9, path=SYM), W / 2, 470, pop(t, tf))
    elif shot == 's7':
        tp = word_time('twist', 'pole')
        if t >= tp - 0.1:
            card([('ONLY POLE-TO-POLE WORKS', 58, (120, 255, 140))], W / 2, 250, pop(t, tp - 0.1), accent=(120, 255, 140))
        tsp = word_time('twist', 'spin')
        if t >= tsp - 0.1:
            paste_c(base, text_img("EARTH'S SPIN ↻", 76, (255, 255, 255), 8, path=SYM), W / 2, 400, pop(t, tsp - 0.1))
        if t >= HIT:
            x, y = S7POS.get(f, (0.5, 0.6))
            burst(base, x * W + 40, y * H - 170, pop(t, HIT, 0.15) * (1.0 if t - HIT < 1.0 else max(0, 1 - (t - HIT - 1.0) * 3)))
    elif shot == 's8a':
        sc = pop(lt, 0.0)
        card([('DEEPEST HOLE EVER DUG', 54, (255, 255, 255)), ('12 KM', 120, (255, 80, 60))], W / 2, 300, sc, accent=(255, 80, 60))
        if lt < 0.9:
            arrow(d, (W / 2 - 60, 470), (W / 2 - 18, H / 2 - 120), (255, 255, 255, 255))
        tc = word_time('real', 'not')
        if t >= tc - 0.15:
            card([('DISTANCE TO THE CENTER', 50, (255, 255, 255)), ('6,371 KM', 110, YEL)], W / 2, 1560, pop(t, tc - 0.15))
        tp = word_time('real', 'percent')
        if t >= tp - 0.2:
            paste_c(base, text_img('= 0.2 %', 150, (255, 80, 60), 12), W / 2, 560, pop(t, tp - 0.2))
    elif shot == 's8b':
        tj = word_time('real', 'would')
        if t >= tj - 0.1:
            paste_c(base, text_img('WOULD YOU', 130, (255, 255, 255), 12), W / 2, 260, pop(t, tj - 0.1))
            paste_c(base, text_img('JUMP?', 190, YEL, 14), W / 2, 420, pop(t, tj + 0.05))

    # --- captions
    c = chunk_at(t)
    if c:
        words = [WORDS[i] for i in c]
        f_ = font(92)
        parts = []
        for (s, e, w, k) in words:
            active = s - 0.03 <= t <= e + 0.05
            parts.append((w.upper(), YEL if active else (255, 255, 255)))
        # layout in one line, wrap to 2 if too wide
        imgs = [text_img(p, 92, col, 9) for p, col in parts]
        total_w = sum(i.width for i in imgs) - 30 * (len(imgs) - 1)
        st = WORDS[c[0]][0]
        scl = pop(t, st - 0.03, 0.12)
        cap = Image.new('RGBA', (max(10, total_w + 20), max(i.height for i in imgs)), (0, 0, 0, 0))
        x = 0
        for i in imgs:
            cap.alpha_composite(i, (x, 0))
            x += i.width - 30
        if cap.width > W - 80:
            cap = cap.resize((W - 80, int(cap.height * (W - 80) / cap.width)), Image.LANCZOS)
        paste_c(base, cap, W / 2, 1310, scl)
    return base.convert('RGB')


# vignette overlay
_v = np.zeros((H, W), np.float32)
yy, xx = np.mgrid[0:H, 0:W]
r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
a = np.clip((r - 0.75) / 0.6, 0, 1) ** 1.6 * 80
VIGN = Image.fromarray(np.dstack([np.zeros_like(a), np.zeros_like(a), np.zeros_like(a), a]).astype(np.uint8), 'RGBA')


def srt():
    def ts(x):
        ms = int(round(x * 1000))
        return '%02d:%02d:%02d,%03d' % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)
    out = []
    n = 1
    for key in VO_START:
        idx = [i for i, w in enumerate(WORDS) if w[3] == key]
        # split each line into subtitle cues at sentence ends
        cue = []
        for i in idx:
            cue.append(i)
            if WORDS[i][2][-1] in '.?!' or i == idx[-1]:
                s, e = WORDS[cue[0]][0], WORDS[cue[-1]][1] + 0.1
                out.append(f"{n}\n{ts(s)} --> {ts(e)}\n{' '.join(WORDS[j][2] for j in cue)}\n")
                n += 1
                cue = []
    open(os.path.join(D, 'captions.en.srt'), 'w').write('\n'.join(out))


if __name__ == '__main__':
    os.makedirs(os.path.join(D, 'out'), exist_ok=True)
    srt()
    frames = range(TOTAL)
    if len(sys.argv) > 1:
        frames = [int(x) for x in sys.argv[1].split(',')]
    for f in frames:
        if not os.path.exists(frame_path(f)):
            print('missing', f)
            continue
        compose(f).save(os.path.join(D, 'out', '%04d.jpg' % f), quality=94)
    print('done')
