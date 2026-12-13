"""Turn a drawn icon into a desktop icon PNG for static/icons/.

The input is a single icon, either already transparent or on a plain light
background (white or light gray, as image generators tend to give them).
A light background is removed by flooding in from the edges, so the icon's
thick black outline must be closed. Gray shadow pixels the flood reaches
become black at partial opacity, so the drop shadow survives on the blue
desktop.

The icon is trimmed, scaled to fit SIZE - 2 * PAD pixels, centered on a
SIZE x SIZE transparent square (so every icon shows at the same scale in its
64px box) and saved as a 256-color PNG.

Usage:
  python3 scripts/make-icon.py input.png static/icons/name.png
  python3 scripts/make-icon.py sheet.png static/icons/name.png --box X0,Y0,X1,Y1

--box crops one icon out of a sheet first (leave any label below it out).
--keep-scale skips the resize, for icons cut from a sheet drawn at one scale,
so their relative sizes stay as drawn.
"""
import argparse
from collections import deque

from PIL import Image

SIZE = 160
PAD = 6


def remove_background(im):
    """Flood the light, unsaturated background in from the edges."""
    rgb = im.convert('RGB')
    w, h = rgb.size
    px = rgb.load()
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    bg = max(sum(c) / 3 for c in corners)

    def background(p):
        return max(p) - min(p) < 24 and sum(p) / 3 > 90

    seen = bytearray(w * h)
    queue = deque((x, y) for x in range(w) for y in (0, h - 1))
    queue.extend((x, y) for y in range(h) for x in (0, w - 1))
    while queue:
        x, y = queue.popleft()
        i = y * w + x
        if seen[i] or not background(px[x, y]):
            continue
        seen[i] = 1
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx]:
                queue.append((nx, ny))

    out = Image.new('RGBA', (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            p = px[x, y]
            if seen[y * w + x]:
                a = round((bg - sum(p) / 3) / bg * 255 * 1.15)
                op[x, y] = (0, 0, 0, 0 if a < 6 else min(255, a))
            else:
                op[x, y] = p + (255,)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('dest')
    ap.add_argument('--box', help='X0,Y0,X1,Y1 to crop from a sheet')
    ap.add_argument('--keep-scale', action='store_true')
    args = ap.parse_args()

    im = Image.open(args.src)
    if args.box:
        im = im.crop(tuple(int(v) for v in args.box.split(',')))
    if im.mode == 'RGBA' and im.getchannel('A').getextrema()[0] < 255:
        im = im.copy()
        im.putalpha(im.getchannel('A').point(lambda a: 0 if a < 10 else a))
    else:
        im = remove_background(im)

    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox())
    fit = SIZE - 2 * PAD
    if not args.keep_scale or max(im.size) > SIZE:
        k = fit / max(im.size)
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)

    canvas = Image.new('RGBA', (SIZE, SIZE))
    canvas.alpha_composite(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
    canvas.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE) \
        .save(args.dest, optimize=True)


if __name__ == '__main__':
    main()
