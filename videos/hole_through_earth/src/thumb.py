import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
D = os.path.dirname(os.path.abspath(__file__))
ANTON = os.path.join(D, '..', 'fonts', 'Anton-Regular.ttf')
W, H = 1080, 1920
YEL = (255, 214, 31)

def text_img(txt, size, fill, stroke=14):
    f = ImageFont.truetype(ANTON, size)
    bb = f.getbbox(txt, stroke_width=stroke)
    w, h = bb[2] - bb[0] + 40, bb[3] - bb[1] + 40
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.text((20 - bb[0] + 8, 20 - bb[1] + 12), txt, font=f, fill=(0, 0, 0, 160), stroke_width=stroke, stroke_fill=(0, 0, 0, 160))
    im = im.filter(ImageFilter.GaussianBlur(6))
    d = ImageDraw.Draw(im)
    d.text((20 - bb[0], 20 - bb[1]), txt, font=f, fill=fill, stroke_width=stroke, stroke_fill=(0, 0, 0))
    return im

def paste_c(base, im, cx, cy):
    base.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))

src = Image.open(os.path.join(D, 'frames', 's3', '0270.png')).convert('RGB')
# zoom 1.2x around the falling figure
z = 1.2
cw, ch = src.width / z, src.height / z
fx, fy = 145 / 288 * src.width, 175 / 512 * src.height
x0 = min(max(fx - cw / 2, 0), src.width - cw); y0 = min(max(fy - ch * 0.40, 0), src.height - ch)
im = src.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((W, H), Image.LANCZOS)
im = im.filter(ImageFilter.UnsharpMask(2, 80, 2))
im = ImageEnhance.Contrast(im).enhance(1.08)
im = ImageEnhance.Color(im).enhance(1.15)
base = im.convert('RGBA')
# bottom gradient for text
g = Image.new('L', (1, H))
for y in range(H):
    g.putpixel((0, y), int(max(0, (y - 1150) / (H - 1150)) ** 1.2 * 200))
shade = Image.new('RGBA', (W, H), (0, 0, 0, 255)); shade.putalpha(g.resize((W, H)))
base.alpha_composite(shade)
# figure position after crop/scale -> circle + label
px = (fx - x0) * W / cw; py = (fy - y0) * H / ch
d = ImageDraw.Draw(base)
d.ellipse((px - 120, py - 150, px + 120, py + 150), outline=YEL, width=12)
paste_c(base, text_img('WOULD YOU JUMP IN?', 110, (255, 255, 255), 12), W / 2, 190)
paste_c(base, text_img('HOLE THROUGH', 150, (255, 255, 255)), W / 2, 1450)
paste_c(base, text_img('THE EARTH?', 190, YEL, 16), W / 2, 1640)
base.convert('RGB').save(os.path.join(D, 'thumb.png'))
print('ok', px, py)
