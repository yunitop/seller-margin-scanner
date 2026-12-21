#!/usr/bin/env python3
"""Compose the 1280x800 Chrome Web Store screenshot from the raw 420px popup capture."""
import sys
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1280, 800
FONT_DIR = "/workspace/.fonts"
F_BOLD = os.path.join(FONT_DIR, "Pretendard-Bold.otf")
F_SEMI = os.path.join(FONT_DIR, "Pretendard-SemiBold.otf")
F_REG = os.path.join(FONT_DIR, "Pretendard-Regular.otf")
if not os.path.exists(F_BOLD):
    # portable fallback for machines without Pretendard
    F_BOLD = "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf"
    F_SEMI = F_BOLD
    F_REG = "/usr/share/fonts/truetype/freefont/FreeSans.ttf"


def lerp(a, b, f):
    return tuple(int(round(a[i] + (b[i] - a[i]) * f)) for i in range(3))


def gradient_bg():
    c1 = (5, 122, 88)     # emerald
    c2 = (13, 20, 38)     # slate-950
    img = Image.new("RGB", (W, H))
    px = img.load()
    for y in range(H):
        for x in range(W):
            f = (x * 0.65 + y * 0.55) / (W * 0.65 + H * 0.55)
            px[x, y] = lerp(c1, c2, min(1.0, max(0.0, f)))
    return img.convert("RGBA")


def wrap(draw, text, font, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        test = (cur + " " + w).strip()
        if draw.textlength(test, font=font) <= max_w:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def main():
    raw_path, out_path = sys.argv[1], sys.argv[2]
    canvas = gradient_bg()
    d = ImageDraw.Draw(canvas)

    # soft decorative circles
    deco = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco)
    dd.ellipse([-180, 520, 420, 1120], fill=(52, 211, 153, 26))
    dd.ellipse([860, -260, 1500, 380], fill=(255, 255, 255, 16))
    dd.ellipse([690, 560, 1010, 880], fill=(52, 211, 153, 20))
    canvas = Image.alpha_composite(canvas, deco)
    d = ImageDraw.Draw(canvas)

    # logo tile
    lx, ly, ls = 64, 64, 64
    d.rounded_rectangle([lx, ly, lx + ls, ly + ls], radius=16, fill=(5, 150, 105, 255))
    f_logo = ImageFont.truetype(F_BOLD, 22)
    tw = d.textlength("SM", font=f_logo)
    d.text((lx + (ls - tw) / 2, ly + 18), "SM", font=f_logo, fill=(255, 255, 255, 255))

    f_brand = ImageFont.truetype(F_BOLD, 28)
    d.text((lx + ls + 16, ly + 16), "SellerMargin Pro", font=f_brand, fill=(255, 255, 255, 255))

    # headline
    f_h = ImageFont.truetype(F_BOLD, 52)
    headline = "See your real profit on every product page"
    y = 178
    for line in wrap(d, headline, f_h, 600):
        d.text((64, y), line, font=f_h, fill=(255, 255, 255, 255))
        y += 64

    f_sub = ImageFont.truetype(F_REG, 22)
    d.text((64, y + 10), "Shopee · Lazada · Amazon · Coupang", font=f_sub, fill=(167, 243, 208, 255))

    # feature bullets
    f_b = ImageFont.truetype(F_SEMI, 21)
    bullets = [
        "Net profit, margin, ROI & break-even ROAS in real time",
        "Fee presets: Shopee 9.5% · Lazada 8.5% · Amazon 15% · Coupang 10.8%",
        "USD · KRW · VND · TWD · SGD · JPY conversion with offline fallback",
        "1-click sourcing list, reverse search & Excel CSV export",
        "5 languages · zero server · no tracking",
    ]
    by = 398
    for b in bullets:
        d.ellipse([64, by + 5, 88, by + 29], fill=(52, 211, 153, 255))
        # check mark
        d.line([(69, by + 17), (75, by + 23), (84, by + 11)], fill=(7, 30, 26, 255), width=4, joint="curve")
        d.text((100, by), b, font=f_b, fill=(236, 253, 245, 255))
        by += 52

    # CJK languages line needs a font with Hangul + Han/Kana glyphs
    cjk_font = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
    f_small = ImageFont.truetype(cjk_font if os.path.exists(cjk_font) else F_REG, 18)
    d.text((64, 726), "English · 한국어 · Tiếng Việt · 繁體中文 · 日本語", font=f_small, fill=(148, 163, 184, 255))

    # popup image with shadow + rounded corners
    raw = Image.open(raw_path).convert("RGBA")
    target_h = 760
    scale = target_h / raw.height
    pw = int(round(raw.width * scale))
    ph = target_h
    pop = raw.resize((pw, ph), Image.LANCZOS)

    radius = 26
    mask = Image.new("L", (pw, ph), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, pw - 1, ph - 1], radius=radius, fill=255)
    pop.putalpha(mask)

    px = W - 64 - pw
    py = (H - ph) // 2

    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([px - 4, py + 14, px + pw + 4, py + ph + 18], radius=radius + 4, fill=(0, 0, 0, 140))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    canvas = Image.alpha_composite(canvas, shadow)

    # thin white border frame
    frame = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame)
    fd.rounded_rectangle([px - 2, py - 2, px + pw + 2, py + ph + 2], radius=radius + 2, outline=(255, 255, 255, 70), width=2)
    canvas = Image.alpha_composite(canvas, frame)

    canvas.alpha_composite(pop, (px, py))
    canvas.convert("RGB").save(out_path, "PNG")
    print("wrote", out_path, canvas.size)


if __name__ == "__main__":
    main()
