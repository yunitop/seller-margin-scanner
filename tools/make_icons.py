#!/usr/bin/env python3
"""Generate SellerMargin Pro icons (16, 48, 128 px) — emerald/navy tile with rising bars + arrow."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "icons")
S = 1024  # supersampled canvas


def lerp(a, b, f):
    return tuple(int(round(a[i] + (b[i] - a[i]) * f)) for i in range(3))


def make_master():
    # diagonal gradient background
    c1 = (5, 150, 105)    # emerald
    c2 = (15, 23, 42)     # slate-900
    bg = Image.new("RGB", (S, S))
    px = bg.load()
    for y in range(S):
        for x in range(0, S, 4):
            f = (x + y) / (2.0 * (S - 1))
            col = lerp(c1, c2, f)
            px[x, y] = col
            if x + 1 < S: px[x + 1, y] = col
            if x + 2 < S: px[x + 2, y] = col
            if x + 3 < S: px[x + 3, y] = col

    mask = Image.new("L", (S, S), 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.rounded_rectangle([0, 0, S - 1, S - 1], radius=232, fill=255)

    icon = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    icon.paste(bg, (0, 0), mask)

    d = ImageDraw.Draw(icon)

    # subtle inner top highlight
    hi = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hi)
    hd.rounded_rectangle([26, 26, S - 27, S - 27], radius=208, outline=(255, 255, 255, 34), width=16)
    icon = Image.alpha_composite(icon, hi)
    d = ImageDraw.Draw(icon)

    # three ascending white bars
    base_y = 800
    bars = [(168, 220), (406, 340), (644, 470)]  # (x, height)
    bw = 168
    for x, h in bars:
        d.rounded_rectangle([x, base_y - h, x + bw, base_y], radius=44, fill=(255, 255, 255, 245))
        # soft base shadow line
        d.rounded_rectangle([x + 10, base_y - 28, x + bw - 10, base_y], radius=14, fill=(226, 232, 240, 255))

    # amber rising trend arrow across the top
    pts = [(190, 560), (420, 420), (600, 470), (828, 240)]
    d.line(pts, fill=(253, 230, 138, 255), width=58, joint="curve")
    for p in pts[1:-1]:
        r = 29
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=(253, 230, 138, 255))
    # arrow head at (828, 240)
    hx, hy = 848, 220
    d.polygon([(hx + 74, hy - 74), (hx - 34, hy - 44), (hx + 20, hy + 30)], fill=(253, 230, 138, 255))
    return icon


def main():
    os.makedirs(OUT, exist_ok=True)
    master = make_master()
    for size in (128, 48, 16):
        img = master.resize((size, size), Image.LANCZOS)
        path = os.path.join(OUT, f"icon{size}.png")
        img.save(path, "PNG")
        print("wrote", path, img.size)


if __name__ == "__main__":
    main()
