"""Draws the long-bus logo into every icon / splash asset.  Run:  python3 scripts/make-icons.py
Proportions match BusGlyph in src/components/brand.tsx (units = bus width)."""
import os
from PIL import Image, ImageChops, ImageDraw

SS = 4  # supersampling
LIME, NAVY, PINK, GLASS, LAMP, HUB = '#C6F432', '#1D1640', '#FF4D8D', '#DFF7FF', '#FFF6B0', '#C8C3E6'
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'images')


def rrect(size, box, r, tr=None):
    """L mask of a rounded rect; `tr` = a different top-right radius."""
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    if tr is None:
        d.rounded_rectangle(box, r, fill=255)
        return m
    d.rounded_rectangle(box, r, fill=255, corners=(True, False, True, True))
    m2 = Image.new('L', size, 0)
    ImageDraw.Draw(m2).rounded_rectangle(box, tr, fill=255, corners=(False, True, False, False))
    return ImageChops.multiply(m, m2)


def bus(img, x, y, w, mono=False):
    """Paint the bus with its top-left at (x, y) and body width w (already in supersampled px)."""
    size = img.size
    def paint(mask, color):
        img.paste(Image.new('RGBA', size, color), (0, 0), mask)
    def box(l, t, bw, bh):
        return [x + l * w, y + t * w, x + (l + bw) * w, y + (t + bh) * w]
    body = rrect(size, box(0, 0, 1, 0.34), 0.075 * w, 0.13 * w)
    holes = Image.new('L', size, 0)
    for i in range(4):
        holes = ImageChops.lighter(holes, rrect(size, box(0.055 + i * 0.135, 0.06, 0.11, 0.105), 0.025 * w))
    shield = rrect(size, box(0.60, 0.06, 0.345, 0.125), 0.025 * w, 0.08 * w)
    wheels = Image.new('L', size, 0)
    hubs = Image.new('L', size, 0)
    for cx in (0.2, 0.78):
        for m, r in ((wheels, 0.068), (hubs, 0.026)):
            ImageDraw.Draw(m).ellipse([x + (cx - r) * w, y + (0.34 - r) * w, x + (cx + r) * w, y + (0.34 + r) * w], fill=255)
    if mono:
        cut = ImageChops.lighter(ImageChops.lighter(holes, shield), rrect(size, box(0.055, 0.205, 0.62, 0.032), 0.016 * w))
        paint(ImageChops.subtract(body, cut), '#FFFFFF')
        paint(ImageChops.subtract(wheels, hubs), '#FFFFFF')
        return
    paint(body, LIME)
    paint(holes, NAVY)
    paint(shield, GLASS)
    paint(rrect(size, box(0.055, 0.205, 0.62, 0.032), 0.016 * w), PINK)
    paint(rrect(size, box(0.915, 0.24, 0.055, 0.04), 0.015 * w), LAMP)
    paint(rrect(size, box(0.02, 0.24, 0.03, 0.04), 0.012 * w), PINK)
    paint(wheels, NAVY)
    paint(hubs, HUB)


def canvas(n=1024):
    return Image.new('RGBA', (n * SS, n * SS), (0, 0, 0, 0))


def save(img, name, n=1024, mode='RGBA'):
    img.resize((n, n), Image.LANCZOS).convert(mode).save(os.path.join(OUT, name), optimize=True)


def centered(width, mono=False, dy=0):
    img = canvas()
    w = width * SS
    bus(img, (1024 * SS - w) / 2, (1024 * SS - 0.408 * w) / 2 + dy * SS, w, mono)
    return img


def gradient(n):
    stops = [(0x6C, 0x4C, 0xF1), (0x9B, 0x4D, 0xF3), (0xFF, 0x4D, 0x8D)]
    small = Image.new('RGB', (256, 256))
    px = small.load()
    for yy in range(256):
        for xx in range(256):
            t = (xx + yy) / 510 * 2
            a, b = (stops[0], stops[1]) if t < 1 else (stops[1], stops[2])
            f = t if t < 1 else t - 1
            px[xx, yy] = tuple(round(a[i] + (b[i] - a[i]) * f) for i in range(3))
    return small.resize((n, n), Image.BICUBIC).convert('RGBA')


def app_icon():
    n = 1024 * SS
    img = gradient(n)
    over = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    d.ellipse([676 * SS, 0, 1004 * SS, 328 * SS], fill=(255, 255, 255, 34))
    d.ellipse([-60 * SS, 736 * SS, 308 * SS, 1104 * SS], fill=(198, 244, 50, 46))
    d.rounded_rectangle([132 * SS, 690 * SS, 892 * SS, 724 * SS], 17 * SS, fill=(255, 255, 255, 120))
    img = Image.alpha_composite(img, over)
    w = 740 * SS
    bus(img, (n - w) / 2, 380 * SS, w)
    return img


save(app_icon(), 'icon.png', mode='RGB')
save(centered(560), 'android-icon-foreground.png')
save(centered(560, mono=True), 'android-icon-monochrome.png')
save(centered(664), 'splash-icon.png')
fav = app_icon().resize((256, 256), Image.LANCZOS)
mask = Image.new('L', (256, 256), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, 255, 255], 56, fill=255)
fav.putalpha(mask)
fav.resize((64, 64), Image.LANCZOS).save(os.path.join(OUT, 'favicon.png'), optimize=True)
print('ok')
