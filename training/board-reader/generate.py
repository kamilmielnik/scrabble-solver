"""Renders synthetic word game boards: random styles, perspective, and the flaws of photos and app screenshots.

Usage: python generate.py OUTPUT_DIRECTORY BOARDS SEED [cells]

Each board gives two views for the locator (the whole image and a nearly straightened board) and 100 cell crops.
With "cells", only the crops are saved.
"""

import glob
import math
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

cv2.setNumThreads(1)

ACCENTED = list("ĄĆĘŁŃÓŚŹŻÇĞİÖŞÜÄÑÆØÅ")
LETTERS = list("ABCDEFGHIJKLMNOPQRSTUVWXYZ") + ACCENTED + ["CH", "LL", "RR", "L·L", "NY", "QU"]
CLASSES = ["empty", "blank"] + LETTERS
C = 40  # canonical cell size in px
VIEW = 384  # locator input
CROP = 40  # classifier input
CTX = 1.3  # crop covers 1.3 cells
LOWER = set("AEGHMNRTFK")

HERE = os.path.dirname(os.path.abspath(__file__))


def has_letters(path):
    """Fonts draw the same box for every letter that they do not have."""
    f = ImageFont.truetype(path, 40)
    missing = bytes(f.getmask("\uffff"))
    return not missing or all(bytes(f.getmask(z)) != missing for z in "".join(LETTERS))


def find_fonts():
    out = []
    for p in sorted(glob.glob(HERE + "/fonts/**/*.ttf", recursive=True)):
        b = os.path.basename(p)
        if "Italic" in b or any(k in b for k in ("Thin", "ExtraLight", "Hairline")):
            continue
        if has_letters(p):
            out.append(p)
    fam = {}
    for p in out:
        fam.setdefault(os.path.dirname(p), []).append(p)
    return list(fam.values())


FAMS = find_fonts()
SERIF = [
    f
    for f in FAMS
    if os.path.basename(os.path.dirname(f[0]))
    in [
        "marcellus",
        "cinzel",
        "ebgaramond",
        "playfairdisplay",
        "librebaskerville",
        "lora",
        "crimsontext",
        "forum",
        "belleza",
        "tenorsans",
        "philosopher",
        "cormorantgaramond",
        "alegreyasans",
        "gelasio",
        "spectral",
        "arsenal",
        "cormorantsc",
        "marcellussc",
        "trirong",
        "prata",
        "oldstandardtt",
        "notoserif",
        "bitter",
        "robotoslab",
    ]
]
_fc = {}


def font(path, w, size):
    k = (path, w, size)
    if k not in _fc:
        if len(_fc) > 1500:
            _fc.clear()
        f = ImageFont.truetype(path, size)
        try:
            ax = f.get_variation_axes()
            v = []
            for a in ax:
                n = a["name"]
                n = n.decode() if isinstance(n, bytes) else n
                v.append(min(max(w, a["minimum"]), a["maximum"]) if "eight" in n else a["default"])
            f.set_variation_by_axes(v)
        except Exception:
            pass
        _fc[k] = f
    return _fc[k]


def wood(r, h, w, col, amp):
    n = r.normal(size=(max(4, h // 3), max(3, w // 60))).astype(np.float32)
    a = cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC)
    n2 = r.normal(size=(h, max(3, w // 12))).astype(np.float32)
    a = a + 0.5 * cv2.resize(n2, (w, h), interpolation=cv2.INTER_LINEAR)
    if r.random() < 0.5:
        a = a.T if h == w else a
    return np.clip(
        np.asarray(col, np.float32)[None, None] + a[..., None] * amp * np.array([1, 0.95, 0.8], np.float32), 0, 255
    )


def jitter(r, c, s):
    return np.clip(np.asarray(c, float) + r.normal(0, s, 3), 0, 255)


def rand_col(r, lo=0, hi=255):
    return r.uniform(lo, hi, 3)


def lum(c):
    return float(np.dot(c, [0.299, 0.587, 0.114]))


def text_mask(s, f, h, w, cx, cy, stroke=0):
    im = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(im)
    d.text((cx, cy), s, font=f, fill=255, anchor="mm", stroke_width=stroke)
    return np.asarray(im, np.float32) / 255


def glyph_mask(s, f, h, w, cx, cy):
    im = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(im)
    l, t, rr, b = d.textbbox((0, 0), s, font=f)
    d.text((cx - (l + rr) / 2, cy - (t + b) / 2), s, font=f, fill=255)
    return np.asarray(im, np.float32) / 255


def blend(img, m, col):
    img += m[..., None] * (np.asarray(col, np.float32) - img)


def rrect(h, w, rad):
    m = np.zeros((h * 2, w * 2), np.uint8)
    R = int(rad * 2)
    if R < 1:
        m[:] = 255
    else:
        cv2.rectangle(m, (R, 0), (2 * w - R - 1, 2 * h - 1), 255, -1)
        cv2.rectangle(m, (0, R), (2 * w - 1, 2 * h - R - 1), 255, -1)
        for x in (R, 2 * w - R - 1):
            for y in (R, 2 * h - R - 1):
                cv2.circle(m, (x, y), R, 255, -1)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def layout(r, rows, cols):
    g = np.zeros((rows, cols), int)
    mode = r.random()
    if mode < 0.7:  # crossword-like runs
        n = int(r.uniform(0.03, 0.33) * rows * cols / 4)
        for i in range(n):
            L = int(r.integers(2, 9))
            h = r.random() < 0.5
            if h:
                y, x = r.integers(rows), r.integers(max(1, cols - L))
                g[y, x : x + L] = 1
            else:
                y, x = r.integers(max(1, rows - L)), r.integers(cols)
                g[y : y + L, x] = 1
    elif mode < 0.95:
        g = (r.random((rows, cols)) < r.uniform(0.08, 0.45)).astype(int)
    lab = np.zeros((rows, cols), int)
    p = np.ones(len(LETTERS))
    p[8] = 2
    p[11] = 1.5
    p[19] = 2
    p[26 : 26 + len(ACCENTED)] = 0.45
    p[26 + len(ACCENTED) :] = 0.4
    p /= p.sum()
    v = r.choice(len(LETTERS), size=(rows, cols), p=p) + 2
    v[r.random((rows, cols)) < r.choice([0.03, 0.08, 0.2])] = 1
    return np.where(g > 0, v, 0)


class TileStyle:
    def __init__(s, r, app):
        pool = SERIF if r.random() < 0.3 else FAMS
        s.fam = pool[r.integers(len(pool))]
        s.path = s.fam[r.integers(len(s.fam))]
        s.weight = int(r.choice([300, 400, 500, 600, 700, 800]))
        k = r.random()
        if app and k < 0.75 or k < 0.22:
            s.wood = False
            s.col = [
                jitter(r, (250, 240, 215), 8),
                jitter(r, (245, 215, 130), 15),
                jitter(r, (250, 250, 250), 4),
                rand_col(r, 120, 255),
                rand_col(r, 0, 90),
            ][r.choice(5, p=[0.3, 0.25, 0.2, 0.15, 0.1])]
        else:
            s.wood = True
            s.col = [
                jitter(r, (222, 184, 135), 12),
                jitter(r, (200, 160, 110), 14),
                jitter(r, (170, 115, 70), 14),
                jitter(r, (235, 210, 170), 9),
            ][r.choice(4, p=[0.45, 0.25, 0.1, 0.2])]
        dark = lum(s.col) > 110
        s.ink = r.uniform(0, 60) + r.normal(0, 8, 3) if dark else r.uniform(200, 255) + r.normal(0, 5, 3)
        if r.random() < 0.1:
            s.ink = np.array([r.uniform(0, 160), r.uniform(0, 60), r.uniform(0, 110)]) if dark else s.ink
        s.ink = np.clip(s.ink, 0, 255)
        s.amp = r.uniform(3, 16) if s.wood else r.uniform(0, 2)
        s.w = r.uniform(0.86, 1.02)
        s.h = s.w * r.uniform(0.97, 1.03)
        s.rad = r.uniform(0, 0.2)
        s.cap = r.uniform(0.42, 0.74)
        s.ox, s.oy = r.normal(0, 0.04), r.normal(-0.02, 0.04)
        if r.random() < 0.2:
            s.ox -= 0.08
        s.val = r.choice(["br", "tr", "bl", "both", "none"], p=[0.66, 0.13, 0.06, 0.05, 0.10])
        s.vs = r.uniform(0.17, 0.3)
        s.vx = r.uniform(0.68, 0.87)
        s.vy = r.uniform(0.7, 0.85)
        s.shear = r.normal(0, 0.16) if r.random() < 0.12 else 0
        s.lower = r.random() < 0.07
        s.jr, s.jp = (0, 0) if app else (r.uniform(0, 3.5), r.uniform(0, 0.05))
        s.tone = 0 if app else r.uniform(0, 14)
        s.shadow = r.uniform(0, 0.25) if app else r.uniform(0.1, 0.6)
        s.bevel = r.uniform(0, 35)
        s.app = app
        s.blank_letter = r.random() < 0.5  # apps draw the letter on a used blank, without points
        s.alt = rand_col(r, 0, 255) if r.random() < 0.15 else None  # odd-coloured tiles
        s.points = r.choice([1, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10], len(LETTERS))
        s.colors = "one"
        s.marks = set()  # how the letter of a used blank differs from other letters
        s.recent_col = s.recent_ink = None
        s.points_opacity = r.uniform(0.35, 0.9) if app and r.random() < 0.3 else 1
        if app:
            s.design(r)
        s.tex = (
            wood(r, 420, 420, s.col, s.amp)
            if s.wood
            else np.clip(
                np.zeros((420, 420, 3), np.float32) + s.col + r.normal(0, s.amp, (420, 420, 1)), 0, 255
            ).astype(np.float32)
        )


IGNORED = 2  # a letter that does not tell whether it is on a used blank
GAME_COLORS = [(255, 200, 45), (78, 187, 82), (82, 132, 255), (240, 92, 80), (240, 150, 60), (100, 205, 255), (175, 110, 220)]


def design(s, r):
    """Tiles of games on phones and computers: flat, with colors that mean something, and marked blanks."""
    s.val = r.choice(["tr", "br", "none", "bl"], p=[0.52, 0.32, 0.12, 0.04])
    if s.val == "tr":
        s.vs, s.vx, s.vy = r.uniform(0.17, 0.32), r.uniform(0.72, 0.9), r.uniform(0.7, 0.86)
        if r.random() < 0.5:
            s.ox, s.oy = r.uniform(-0.12, 0), r.uniform(0, 0.12)
    s.alt = None
    k = r.random()
    if k < 0.22:  # white letters on a strong color
        s.col = jitter(r, r.permutation(GAME_COLORS)[0] * r.uniform(0.45, 0.85), 15)
        s.ink = np.full(3, r.uniform(235, 255))
    elif k < 0.42:
        s.colors = "points"
        light = r.uniform(0, 0.65)
        s.palette = [jitter(r, c, 14) * (1 - light) + 255 * light for c in r.permutation(GAME_COLORS)[:4]]
        if r.random() < 0.6:
            s.palette[:4] = [jitter(r, c, 10) * (1 - light) + 255 * light for c in GAME_COLORS[:4]]
        s.ink = np.clip(r.uniform(0, 50) + r.normal(0, 6, 3), 0, 255)
        if r.random() < 0.6:
            s.val = r.choice(["none", "br"])
    elif k < 0.56:
        s.colors = "bonus"
        s.col = jitter(r, (252, 252, 252), 3)
        s.ink = np.full(3, r.uniform(0, 45))
        s.label = np.full(3, 250.0) if r.random() < 0.8 else s.ink
        s.multiply = int(r.integers(1, 4))
    if r.random() < 0.35:  # tiles of a word touch each other
        s.w = s.h = r.uniform(0.99, 1.04)
        s.rad = r.choice([0, r.uniform(0, 0.2)])
        s.bevel = s.shadow = 0
    s.marks = {"none": ["ink", "col", "col"]}.get(
        s.val, ["points", "points", "zero", "zero", "zero", "zero ink", "zero col", "zero dot", "points ink", "points col"]
    )
    s.marks = set(str(r.choice(s.marks)).split())
    if s.colors == "points" and "ink" in s.marks:  # no ink stands out on every color
        s.marks = s.marks - {"ink"} | {"col"}
    base = s.palette[0] if s.colors == "points" else s.col
    s.blank_ink = jitter(r, [(80, 30, 210), (60, 120, 210), (150, 150, 150), (200, 40, 40)][r.integers(4)], 25)
    if lum(base) < 130:
        s.blank_ink = jitter(r, [(255, 220, 90), (170, 215, 255), (170, 170, 170)][r.integers(3)], 15)
    s.blank_col = jitter(r, [(255, 255, 255), (215, 215, 215), (190, 195, 205)][r.integers(3)], 5)
    if np.abs(s.blank_col - base).max() < 45:
        s.blank_col = np.clip(base * r.uniform(0.6, 0.78), 0, 255)
    s.blank_col_ink = s.ink if abs(lum(s.ink) - lum(s.blank_col)) > 90 else np.full(3, 20.0)
    if r.random() < 0.6:
        k = r.random()
        if k < 0.4 and lum(base) < 235:
            s.recent_ink = np.full(3, r.uniform(238, 255))
        elif k < 0.7:
            s.recent_col = np.clip(np.asarray(base) * r.uniform(0.55, 0.85), 0, 255)
        else:
            s.recent_col = jitter(r, r.permutation(GAME_COLORS)[0], 20)
            if r.random() < 0.5:
                s.recent_ink = np.full(3, 250.0) if lum(s.recent_col) < 190 else np.full(3, 20.0)
    s.tex = np.zeros((420, 420, 3), np.float32) + np.asarray(s.col, np.float32)


TileStyle.design = design


def draw_star(img, cx, cy, radius, col):
    a = np.arange(10) * math.pi / 5 - math.pi / 2
    d = np.where(np.arange(10) % 2, 0.45, 1) * radius
    cv2.fillPoly(img, [np.int32(np.c_[cx + d * np.cos(a), cy + d * np.sin(a)])], tuple(map(float, col)), cv2.LINE_AA)


def draw_badge(r, img, cx, cy, radius, text, col):
    """A circle with a score, a check mark or a question mark, which covers a corner of a tile."""
    n = int(radius * 2) + 3
    m = np.zeros((n * 4, n * 4), np.uint8)
    cv2.circle(m, (n * 2, n * 2), int(radius * 4), 255, -1)
    m = cv2.resize(m, (n, n), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    patch = np.zeros((n, n, 3), np.float32) + np.asarray(col, np.float32)
    fam = FAMS[r.integers(len(FAMS))]
    size = max(6, int(radius * (1.3 if len(text) < 2 else 1.05 if len(text) == 2 else 0.8)))
    if text == "check":
        mark = np.int32(np.array([(0.3, 0.52), (0.44, 0.66), (0.72, 0.36)]) * n)
        cv2.polylines(patch, [mark], False, (250.0, 250, 250), max(1, n // 8), cv2.LINE_AA)
    else:
        blend(patch, glyph_mask(text, font(fam[-1], 700, size), n, n, n / 2, n / 2), np.full(3, 250.0))
    paste(img, patch, m, cx, cy, 0)


def draw_tile(r, s, cls, tw, th, played=False, recent=False, premium=0):
    """played: a blank with its letter, recent: a tile of the last move, premium: the bonus under the tile."""
    S = 2
    W, H = tw * S, th * S
    y, x = r.integers(420 - H), r.integers(420 - W)
    t = s.tex[y : y + H, x : x + W].copy()
    t += r.normal(0, s.tone)
    ink = s.ink
    points = int(s.points[cls - 2]) if cls > 1 else 0
    if s.colors != "one" and cls > 0:
        if s.colors == "points":
            t[:] = s.palette[min(points, 4) - 1 if cls > 1 else 0]
        elif premium:
            t[:] = s.premium_cols[premium - 1]
            points = min(99, points * (s.multiply if r.random() < 0.7 else 1))
    if recent and s.recent_col is not None:
        t[:] = s.recent_col
    if recent and s.recent_ink is not None:
        ink = s.recent_ink
    if played:
        points = 0
        if "col" in s.marks:
            t[:], ink = s.blank_col, s.blank_col_ink
        if "ink" in s.marks:
            ink = s.blank_ink
    if s.app and lum(ink) > 128 and lum(t.mean((0, 1))) > 205:
        ink = np.full(3, 20.0)
    if s.alt is not None and r.random() < 0.12:
        t = t * 0.1 + 0.9 * s.alt.astype(np.float32)
        ink = np.full(3, 15.0) if lum(s.alt) > 70 or r.random() < 0.3 and lum(s.alt) > 35 else np.full(3, 240.0)
    if s.bevel > 5:
        e = max(1, int(H * 0.05))
        t[:e] += s.bevel
        t[:, :e] += s.bevel * 0.5
        t[-e:] -= s.bevel
        t[:, -e:] -= s.bevel * 0.5
    if cls > 1:
        ch = LETTERS[cls - 2]
        cap = s.cap * H * r.uniform(0.96, 1.04)
        size = int(round(cap / 0.71))
        size = max(8, size // 2 * 2)
        if len(ch) > 1:
            size = int(size * (0.75 if len(ch) == 2 else 0.6))
            ch = ch if r.random() < 0.7 else ch[0] + ch[1:].lower()
        elif s.lower and ch in LOWER or r.random() < 0.006 and ch in LOWER:
            ch = ch.lower()
        f = font(s.path, s.weight, size)
        l, _, rr, _ = f.getbbox(ch)
        if rr - l > W * 0.84:
            f = font(s.path, s.weight, max(8, int(size * W * 0.84 / (rr - l)) // 2 * 2))
        if len(ch) == 1:
            m = text_mask(ch, f, H, W, 0, 0) * 0
            bb = f.getbbox("H")
            im = Image.new("L", (W, H), 0)
            d = ImageDraw.Draw(im)
            gb = f.getbbox(ch)
            d.text(
                (
                    W * (0.5 + s.ox) - (gb[0] + gb[2]) / 2 + r.normal(0, 0.012) * W,
                    H * (0.5 + s.oy) - (bb[1] + bb[3]) / 2 + r.normal(0, 0.012) * H,
                ),
                ch,
                font=f,
                fill=255,
            )
            m = np.asarray(im, np.float32) / 255
            sk = s.shear + (r.normal(0, 0.15) if r.random() < 0.03 else 0)
            if abs(sk) > 0.02:
                m = cv2.warpAffine(m, np.float32([[1, -sk, sk * H / 2], [0, 1, 0]]), (W, H))
        else:
            m = glyph_mask(ch, f, H, W, W * 0.5, H * (0.5 + s.oy))
        op = r.uniform(0.8, 1)
        if s.wood and r.random() < 0.15:
            m = m * np.clip(0.75 + 0.5 * cv2.resize(r.normal(size=(H, 5)).astype(np.float32), (W, H)), 0, 1)
        blend(t, m * op, ink)
        worn = not s.app and s.blank_letter and r.random() < 0.05
        if s.val != "none" and not worn and not (played and "points" in s.marks):
            pts = str(points)
            f2 = font(s.path, s.weight, max(8, int(s.vs * H / 0.71) // 2 * 2))
            for p in ["br", "bl"] if s.val == "both" else [s.val]:
                cx = W * (s.vx if p[1] == "r" else 1 - s.vx)
                cy = H * (s.vy if p[0] == "b" else 1 - s.vy)
                if len(pts) > 1:
                    cx += (-0.04 if p[1] == "r" else 0.04) * W
                mm = glyph_mask(pts, f2, H, W, cx, cy)
                if s.val == "both":
                    mm = np.roll(mm, int(r.integers(-3, 4)), 0)
                blend(t, mm * op * s.points_opacity, ink if s.val != "both" or r.random() < 0.5 else (150, 30, 20))
        if played and "dot" in s.marks:
            cv2.circle(t, (int(W * 0.15), int(H * 0.15)), max(2, int(W * r.uniform(0.05, 0.08))), (190, 25, 25), -1)
        if premium and s.colors == "bonus" and s.premium_text:
            f2 = font(s.path, 800, max(8, int(H * 0.3) // 2 * 2))
            blend(t, glyph_mask(s.premium_text[premium - 1], f2, H, W, W * 0.24, H * 0.18), s.label)
    return cv2.resize(np.clip(t, 0, 255), (tw, th), interpolation=cv2.INTER_AREA)


def paste(canvas, patch, mask, x, y, ang):
    """x, y: centre (float)."""
    h, w = patch.shape[:2]
    pad = 6
    x0, y0 = int(math.floor(x - w / 2)) - pad, int(math.floor(y - h / 2)) - pad
    W, H = w + 2 * pad, h + 2 * pad
    M = cv2.getRotationMatrix2D((w / 2 - 0.5, h / 2 - 0.5), ang, 1)
    M[0, 2] += x - x0 - w / 2
    M[1, 2] += y - y0 - h / 2
    p = cv2.warpAffine(patch, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    m = cv2.warpAffine(mask, M, (W, H), flags=cv2.INTER_LINEAR)
    X0, Y0 = max(0, x0), max(0, y0)
    X1, Y1 = min(canvas.shape[1], x0 + W), min(canvas.shape[0], y0 + H)
    if X1 <= X0 or Y1 <= Y0:
        return
    sl = np.s_[Y0 - y0 : Y1 - y0, X0 - x0 : X1 - x0]
    reg = canvas[Y0:Y1, X0:X1]
    reg += m[sl][..., None] * (p[sl] - reg)


PAL = [
    (226, 60, 60),
    (240, 150, 165),
    (150, 195, 225),
    (40, 120, 190),
    (90, 170, 90),
    (240, 180, 70),
    (150, 100, 180),
    (230, 120, 50),
    (60, 160, 160),
]
WORDS = [
    (("DOUBLE", "TRIPLE"), ("WORD", "LETTER"), "SCORE"),
    (("DOUBLE", "TRIPLE"), ("WORD", "LETTER"), "SCORE"),
    (("PODWÓJNA", "POTRÓJNA"), ("PREMIA", "PREMIA"), "SŁOWNA"),
    (("DOPPELTER", "DREIFACHER"), ("WORT", "BUCHSTABEN"), "WERT"),
    (("MOT", "LETTRE"), ("COMPTE", "COMPTE"), "DOUBLE"),
    (("DOBLE", "TRIPLE"), ("TANTO", "LETRA"), "PALABRA"),
    (("DOPPIO", "TRIPLO"), ("PAROLA", "LETTERA"), ""),
    (("İKİ KAT", "ÜÇ KAT"), ("KELİME", "HARF"), "PUANI"),
]


def premium_text(r):
    k = r.random()
    if k < 0.35:
        return "words"
    if k < 0.65:
        return "short"
    if k < 0.8:
        return "none"
    return "big"


def last_move(r, lab):
    """Cells of one word, which many games highlight."""
    ys, xs = np.nonzero(lab)
    if len(ys) == 0:
        return []
    k = r.integers(len(ys))
    j, i = int(ys[k]), int(xs[k])
    dj, di = (0, 1) if r.random() < 0.5 else (1, 0)
    inside = lambda a, b: 0 <= a < lab.shape[0] and 0 <= b < lab.shape[1] and lab[a, b] > 0
    while inside(j - dj, i - di):
        j, i = j - dj, i - di
    word = []
    while inside(j, i):
        word.append((j, i))
        j, i = j + dj, i + di
    return word


def mark_move(r, cv, move, x0, y0, cw, ch):
    (j, i), (b, a) = move[0], move[-1]
    X, Y, X1, Y1 = x0 + i * cw, y0 + j * ch, x0 + (a + 1) * cw, y0 + (b + 1) * ch
    col = jitter(r, r.permutation([(120, 200, 50), (60, 180, 70), (250, 200, 40), (60, 120, 240), (240, 240, 80)])[0], 15)
    if r.random() < 0.4:
        cv2.rectangle(cv, (X, Y), (X1, Y1), tuple(map(float, col)), int(r.integers(2, 6)))
        if r.random() < 0.3:
            draw_badge(r, cv, X, Y, C * r.uniform(0.2, 0.32), "check", col)
    if r.random() < 0.5:
        k = r.random()
        text, size = ("?", r.uniform(0.12, 0.18)) if k < 0.25 else (str(int(r.integers(2, 110))), r.uniform(0.2, 0.36))
        if k > 0.5:
            col = jitter(r, [(50, 60, 70), (30, 60, 200), (225, 60, 50), (70, 180, 80)][r.integers(4)], 15)
        x, y = [(X1, Y1), (X1, Y1), (X1, Y), (X, Y)][r.integers(4)]
        inset = r.uniform(-0.02, 0.16) * C
        draw_badge(r, cv, x - inset if x == X1 else x + inset, y - inset if y == Y1 else y + inset, C * size, text, col)


def render(r):
    app = r.random() < 0.5
    k = r.random()
    if k < 0.62:
        rows = cols = 15
    elif k < 0.72:
        rows = cols = 11
    elif k < 0.78:
        rows = cols = 21
    elif k < 0.81:
        rows, cols = 19, 27
    else:
        rows, cols = int(r.integers(9, 20)), int(r.integers(9, 20))
    cw = C
    ch = C if r.random() < 0.8 else int(round(C * r.uniform(0.86, 1.16)))
    mg = int(3.2 * C)
    H, W = rows * ch + 2 * mg, cols * cw + 2 * mg
    lab = layout(r, rows, cols)
    played = np.zeros((rows, cols), bool)
    if app and r.random() < 0.9:  # games show the letter that a blank stands for
        played = lab == 1
        lab = np.where(played, r.integers(2, len(CLASSES), lab.shape), lab)
    # board surface
    bk = r.random()
    if app:
        base = [
            jitter(r, (245, 243, 238), 5),
            jitter(r, (40, 45, 55), 14),
            jitter(r, (25, 105, 85), 20),
            rand_col(r, 60, 240),
        ][r.choice(4, p=[0.35, 0.25, 0.2, 0.2])]
    else:
        base = [
            jitter(r, (165, 152, 128), 14),
            jitter(r, (205, 200, 185), 12),
            jitter(r, (70, 130, 110), 20),
            jitter(r, (244, 243, 240), 5),
            jitter(r, (190, 60, 60), 20),
            rand_col(r, 60, 230),
        ][r.choice(6, p=[0.33, 0.16, 0.17, 0.18, 0.04, 0.12])]
    fr = 0 if r.random() < 0.12 else r.uniform(0.1, 2.6)  # frame width in cells
    fcol = (
        base
        if r.random() < 0.4
        else [jitter(r, (150, 40, 45), 20), jitter(r, (140, 85, 45), 20), rand_col(r)][r.integers(3)]
    )
    cv = np.zeros((H, W, 3), np.float32)
    al = np.zeros((H, W), np.float32)
    f = int(fr * C)
    x0, y0, x1, y1 = mg, mg, mg + cols * cw, mg + rows * ch
    surf = (
        wood(r, H, W, fcol, r.uniform(4, 22))
        if r.random() < 0.35
        else np.zeros((H, W, 3), np.float32) + fcol.astype(np.float32)
    )
    cv[:] = surf
    al[y0 - f : y1 + f, x0 - f : x1 + f] = 1
    if f > 14 and r.random() < 0.5:
        cv2.rectangle(
            cv,
            (x0 - f, y0 - f),
            (x1 + f - 1, y1 + f - 1),
            tuple(map(float, rand_col(r, 0, 200))),
            int(r.integers(2, max(3, f // 3))),
        )
    fam = FAMS[r.integers(len(FAMS))]
    fp = fam[r.integers(len(fam))]
    if f > 22 and r.random() < 0.6:  # name / coordinates on the frame
        inkf = (20, 20, 20) if lum(fcol) > 100 else (235, 235, 235)
        ft = font(fp, 700, int(f * r.uniform(0.35, 0.75)) // 2 * 2)
        if r.random() < 0.45:
            for i in range(cols):
                blend(cv, 0 * al, inkf)
                d = glyph_mask(chr(65 + i % 26), ft, f, cw, cw / 2, f / 2)
                blend(cv[y0 - f : y0, x0 + i * cw : x0 + (i + 1) * cw], d, inkf)
            for j in range(rows):
                d = glyph_mask(str(j + 1), ft, ch, f, f / 2, ch / 2)
                blend(cv[y0 + j * ch : y0 + (j + 1) * ch, x0 - f : x0], d, inkf)
        else:
            word = "".join(chr(65 + c) for c in r.integers(0, 26, int(r.integers(5, 9))))
            st = r.uniform(1, 1.8)
            for side in range(4):
                if r.random() < 0.3:
                    continue
                for i, c in enumerate(word):
                    pos = int((cols * cw if side < 2 else rows * ch) / 2 + (i - len(word) / 2) * st * C)
                    d = np.rot90(glyph_mask(c, ft, f, f, f / 2, f / 2), [2, 0, 1, 3][side])
                    if side == 0:
                        Y, X = y0 - f, x0 + pos
                    elif side == 1:
                        Y, X = y1, x0 + pos
                    elif side == 2:
                        Y, X = y0 + pos, x1
                    else:
                        Y, X = y0 + pos, x0 - f
                    if Y >= 0 and X >= 0 and Y + f <= H and X + f <= W:
                        blend(cv[Y : Y + f, X : X + f], d, inkf)
    # cells
    bs = (
        wood(r, y1 - y0, x1 - x0, base, r.uniform(2, 12))
        if not app and r.random() < 0.25
        else np.zeros((y1 - y0, x1 - x0, 3), np.float32) + base.astype(np.float32)
    )
    if not app:
        bs += r.normal(0, r.uniform(0, 5), (y1 - y0, x1 - x0, 1)).astype(np.float32)
    gap = r.random() < (0.6 if app else 0.15)
    lw = int(r.choice([1, 2, 3, 4], p=[0.25, 0.35, 0.25, 0.15]))
    lc = np.clip(base + r.choice([-1, 1]) * r.uniform(25, 130), 0, 255)
    if r.random() < 0.4:
        lc = np.array([245.0, 243, 235]) if lum(base) < 215 else np.array([40.0, 40, 45])
    grid = bs.copy()
    if gap:
        grid[:] = lc
    pm = np.zeros((rows, cols), int)
    dens = r.uniform(0, 0.3)
    if r.random() < 0.88:
        q = (r.random(((rows + 1) // 2, (cols + 1) // 2)) < dens) * r.integers(1, 5, ((rows + 1) // 2, (cols + 1) // 2))
        pm[: q.shape[0], : q.shape[1]] = q
        pm[rows - q.shape[0] :, : q.shape[1]] = q[::-1]
        pm[:, cols - q.shape[1] :] = pm[:, : q.shape[1]][:, ::-1]
    pc = [jitter(r, PAL[i], 22) for i in r.permutation(len(PAL))[:4]]
    pt = premium_text(r)
    ptc = np.full(3, 20.0) if r.random() < 0.5 else np.full(3, 245.0)
    star = app and r.random() < 0.5
    if app:
        if r.random() < 0.4:
            pt = str(r.choice(["none", "power", "dots"], p=[0.35, 0.55, 0.1]))
        light = r.choice([0, r.uniform(0.2, 0.75 if pt != "power" else 0.4)])
        strong, pc = pc, [c * (1 - light) + 255 * light for c in pc]
    ps = [
        [("DOUBLE", "WORD"), ("TRIPLE", "WORD"), ("DOUBLE", "LETTER"), ("TRIPLE", "LETTER")],
        [("DW",), ("TW",), ("DL",), ("TL",)],
        [("2W",), ("3W",), ("2L",), ("3L",)],
        [("x2",), ("x3",), ("2x",), ("3x",)],
        [("2",), ("3",), ("2",), ("3",)],
        [("×2",), ("×3",), ("×2",), ("×3",)],
        [("2X",), ("3X",), ("2X",), ("3X",)],
    ]
    pset = ps[0] if pt == "words" else ps[r.integers(1, 7)]
    if pt == "power":  # a letter with a small digit, e.g. K³ for a triple word: like a tile, but it is a bonus
        pc = [
            c * (1 - light) + 255 * light
            for c in ([jitter(r, z, 20) for z in [(120, 180, 190), (205, 165, 205), (130, 185, 130), (190, 155, 130)]])
        ]
        ptc = np.full(3, 248.0)
        a, b = r.permutation(list("HKWLPSMDT"))[:2] if r.random() < 0.6 else r.permutation(["H", "K"])
        pset = [(a + "2",), (a + "3",), (b + "2",), (b + "3",)]
    f3 = font(fp, 600, 9 if pt == "words" else 14 if pt == "short" else 24)
    rad = r.uniform(0, 0.25) * C if gap else 0
    cm = rrect(ch - lw, cw - lw, rad)
    if app and not gap and r.random() < 0.4:  # bonuses smaller than their cells
        z = int(C * r.uniform(0.06, 0.16))
        cm = np.pad(rrect(ch - lw - 2 * z, cw - lw - 2 * z, r.uniform(0, 0.2) * C), z)
    cache = {}
    wl = r.integers(len(WORDS))
    nl = r.choice([1, 2, 3], p=[0.08, 0.42, 0.5])
    trot = int(r.choice([0, 1, 2, 3], p=[0.76, 0.08, 0.08, 0.08]))
    if pt == "words":
        f3 = font(fp, 600, int(r.integers(6, 13)))
    elif r.random() < 0.5:
        f3 = font(fp, int(r.choice([400, 600, 800])), int(r.integers(10, 28)))
    power = int(r.integers(18, 27))
    teeth = r.random() < 0.35 and not app
    tcol = r.random() < 0.6
    spikes = []
    for j in range(rows):
        for i in range(cols):
            p = pm[j, i]
            if not p and not gap:
                continue
            reg = grid[j * ch + lw // 2 : j * ch + lw // 2 + ch - lw, i * cw + lw // 2 : i * cw + lw // 2 + cw - lw]
            col = pc[p - 1] if p else base
            blend(reg, cm, col)
            if p and teeth:
                for a in (-6, 0, 6):
                    X, Y = i * cw + cw // 2 + a, j * ch + ch // 2 + a
                    z = tuple(map(float, col if tcol else (20, 20, 20)))
                    for tri in (
                        [(X - 3, j * ch + 1), (X + 3, j * ch + 1), (X, j * ch - 3)],
                        [(X - 3, (j + 1) * ch - 1), (X + 3, (j + 1) * ch - 1), (X, (j + 1) * ch + 3)],
                        [(i * cw + 1, Y - 3), (i * cw + 1, Y + 3), (i * cw - 3, Y)],
                        [((i + 1) * cw - 1, Y - 3), ((i + 1) * cw - 1, Y + 3), ((i + 1) * cw + 3, Y)],
                    ):
                        spikes.append((tri, z))
            if p and pt == "dots":
                for a in (-6, 0, 6):
                    for b in (-6, 0, 6):
                        cv2.circle(reg, (reg.shape[1] // 2 + a, reg.shape[0] // 2 + b), 1, (250.0, 250, 250), -1)
            elif p and pt == "power":
                if p not in cache:
                    f4 = font(fp, 700, power)
                    cache[p] = np.maximum(
                        glyph_mask(pset[p - 1][0][0], f4, *reg.shape[:2], cw * 0.42, ch * 0.54),
                        glyph_mask(pset[p - 1][0][1], font(fp, 700, int(power * 0.6)), *reg.shape[:2], cw * 0.73, ch * 0.3),
                    )
                blend(reg, cache[p], ptc)
            elif p and pt != "none":
                if p not in cache:
                    if pt == "words":
                        d2, l2 = WORDS[wl][0][(p - 1) % 2], WORDS[wl][1][(p - 1) // 2]
                        t = (d2, l2, WORDS[wl][2]) if nl == 3 else (d2, l2) if nl == 2 else (d2,)
                        t = [x for x in t if x]
                    else:
                        t = pset[p - 1]
                    n0 = max(ch, cw)
                    m = np.zeros((n0, n0), np.float32)
                    for a, z in enumerate(t):
                        f4 = f3
                        wd = f4.getlength(z)
                        if wd > cw * 0.94:
                            f4 = font(fp, 600, max(5, int(f3.size * cw * 0.94 / wd)))
                        m = np.maximum(
                            m, text_mask(z, f4, n0, n0, n0 / 2, n0 / 2 + (a - (len(t) - 1) / 2) * f3.size * 1.12)
                        )
                    m = np.rot90(m, trot)
                    oy, ox = (n0 - ch + lw) // 2, (n0 - cw + lw) // 2
                    cache[p] = m[oy : oy + ch - lw, ox : ox + cw - lw].copy()
                blend(reg, cache[p] * 0.9, ptc)
    if not gap:
        for i in range(cols + 1):
            X = i * cw
            grid[:, max(0, X - lw // 2) : X + (lw + 1) // 2] = lc
        for j in range(rows + 1):
            Y = j * ch
            grid[max(0, Y - lw // 2) : Y + (lw + 1) // 2] = lc
        for tri, z in spikes:
            cv2.fillPoly(grid, [np.int32(tri)], z)
        if f > C and r.random() < 0.1:  # grid lines run on through the frame
            for i in range(-1, cols + 2):
                X = x0 + i * cw
                cv[y0 - ch : y1 + ch, X : X + lw] = lc
            for j in range(-1, rows + 2):
                Y = y0 + j * ch
                cv[Y : Y + lw, x0 - cw : x1 + cw] = lc
    if star:
        ring = r.random() < 0.25  # a circle with a dot marks the start in some games
        scol = jitter(r, (250, 160, 40), 25) if r.random() < 0.6 else ptc
        for a in range(1 + int(r.integers(0, 3))):
            j, i = (rows // 2, cols // 2) if a == 0 else (r.integers(rows), r.integers(cols))
            if a and r.random() < 0.6:
                cell = grid[j * ch + lw : (j + 1) * ch - lw, i * cw + lw : (i + 1) * cw - lw]
                blend(cell, rrect(*cell.shape[:2], rad), jitter(r, (245, 220, 140), 20))
            x, y, z = (i + 0.5) * cw, (j + 0.5) * ch, C * r.uniform(0.2, 0.36)
            if ring:
                center = (int(x), int(y))
                cv2.circle(grid, center, int(z), tuple(map(float, scol)), int(r.integers(1, 4)), cv2.LINE_AA)
                cv2.circle(grid, center, int(z * r.uniform(0.15, 0.4)), tuple(map(float, scol)), -1, cv2.LINE_AA)
            else:
                draw_star(grid, x, y, z, scol)
    cv[y0:y1, x0:x1] = grid
    if r.random() < 0.5:
        cv2.rectangle(
            cv,
            (x0 - 2, y0 - 2),
            (x1 + 1, y1 + 1),
            tuple(map(float, lc if r.random() < 0.5 else rand_col(r))),
            int(r.integers(1, 6)),
        )
    # tiles
    s = TileStyle(r, app)
    for _ in range(20):
        if np.abs(s.col - base).max() > 38 and not (pt == "power" and lum(s.ink) > 128):
            break
        s = TileStyle(r, app)
    if app:
        s.premium_cols = strong
        s.premium_text = [z[0] for z in pset] if pt in ("short", "big") else None
    tw, th = int(round(s.w * cw)), int(round(s.h * ch))
    tm = rrect(th, tw, s.rad * C)
    par0 = np.zeros(2) if app else r.normal(0, 0.045, 2)
    par1 = 0 if app else r.uniform(0, 0.07)
    sd = r.normal(0, 0.06, 2) + [0, 0.04]
    shm = cv2.GaussianBlur(np.pad(tm, 6), (0, 0), r.uniform(0.8, 3.5)) * s.shadow
    zero = np.zeros((th + 12, tw + 12, 3), np.float32)
    side = np.zeros((th, tw, 3), np.float32) + (s.col * r.uniform(0.45, 0.8)).astype(np.float32)
    ys, xs = np.nonzero(lab)

    move = last_move(r, lab) if app else []

    def put(cx, cy, cls, par, **look):
        an = r.normal(0, s.jr)
        jx, jy = r.normal(0, s.jp, 2) * C
        paste(cv, zero, shm, cx + jx + sd[0] * C, cy + jy + sd[1] * C, an)
        if abs(par).sum() > 0.02:
            paste(cv, side, tm, cx + jx, cy + jy, an)
            paste(cv, side, tm, cx + jx + par[0] * C / 2, cy + jy + par[1] * C / 2, an)
        paste(cv, draw_tile(r, s, cls, tw, th, **look), tm, cx + jx + par[0] * C, cy + jy + par[1] * C, an)

    for j, i in zip(ys, xs):
        put(
            x0 + (i + 0.5) * cw,
            y0 + (j + 0.5) * ch,
            lab[j, i],
            par0 + par1 * np.array([(i + 0.5) / cols - 0.5, (j + 0.5) / rows - 0.5]) * 2,
            played=bool(played[j, i]),
            recent=(j, i) in move,
            premium=int(pm[j, i] or (s.colors == "bonus" and r.random() < 0.25) * r.integers(1, 5)),
        )
    if move:
        mark_move(r, cv, move, x0, y0, cw, ch)
    if f > 1.3 * C and r.random() < 0.35:  # stray tiles / letter strip next to the board
        hz = r.random() < 0.5
        st = r.integers(0, 4)
        n = int(r.integers(3, 9))
        for i in range(n):
            if hz:
                cx, cy = x0 + (st + i + 0.5) * cw, y1 + 0.75 * C
            else:
                cx, cy = x0 - 0.75 * C, y0 + (st + i + 0.5) * ch * 1.05
            put(cx, cy, int(r.integers(2, 28)), par0)
    played = played.astype(np.uint8)
    if s.val == "none":  # a letter without points can be a used blank only in games that show points
        played[(lab > 1) & (played == 0)] = IGNORED
    return np.clip(cv, 0, 255), al, lab, (x0, y0, cw, ch), app, s, played


def background(r, h, w, app, s):
    k = r.random()
    if app or k < 0.3:
        bg = np.zeros((h, w, 3), np.float32) + rand_col(r).astype(np.float32)
    elif k < 0.65:
        bg = wood(
            r, h, w, jitter(r, [(120, 80, 50), (60, 45, 35), (190, 150, 105)][r.integers(3)], 15), r.uniform(5, 25)
        )
    else:
        bg = cv2.resize(
            r.uniform(0, 255, (int(r.integers(2, 9)), int(r.integers(2, 9)), 3)).astype(np.float32),
            (w, h),
            interpolation=cv2.INTER_CUBIC,
        )
    for _ in range(int(r.integers(0, 7))):
        a, b = r.integers(0, w), r.integers(0, h)
        c = tuple(map(float, rand_col(r)))
        if r.random() < 0.6:
            cv2.rectangle(
                bg,
                (int(a), int(b)),
                (int(a + r.integers(10, w // 2)), int(b + r.integers(6, h // 3))),
                c,
                -1 if r.random() < 0.7 else 2,
            )
        else:
            m = np.zeros((h, w), np.uint8)
            cv2.putText(m, "Score 123", (int(a), int(b)), 0, r.uniform(0.4, 1.6), 255, 2, cv2.LINE_AA)
            blend(bg, m.astype(np.float32) / 255, c)
    return np.clip(bg, 0, 255)


def hom(H, p):
    q = np.c_[p, np.ones(len(p))] @ H.T
    return q[:, :2] / q[:, 2:]


def scene(r):
    cv, al, lab, (x0, y0, cw, ch), app, s, played = render(r)
    rows, cols = lab.shape
    if app and r.random() < 0.4:
        zoomed = zoomed_scene(r, cv, lab, (x0, y0, cw, ch), s, played)
        if zoomed:
            return zoomed
    bw, bh = cols * cw, rows * ch
    long = int(r.uniform(600, 1300))
    asp = r.choice([1, 0.75, 1.33, 0.5625, 1.5]) * r.uniform(0.95, 1.05)
    h, w = (long, int(long * asp)) if asp <= 1 else (int(long / asp), long)
    fill = r.uniform(0.5, 0.99) if r.random() < 0.8 else r.uniform(0.36, 0.6)
    if app and r.random() < 0.4:
        fill = 1
    sc = fill * min(w / bw, h / bh)
    least = 13.5 if app and r.random() < 0.3 else 19
    if sc * C < least:
        k = r.uniform(least, least + 7) / (sc * C)
        h, w, sc = int(h * k), int(w * k), sc * k
    q = np.array([[-bw, -bh], [bw, -bh], [bw, bh], [-bw, bh]], float) / 2
    if not app:
        a = math.radians(np.clip(r.normal(0, 9), -34, 34))
        ax, ay = np.radians(np.clip(r.normal(0, 11, 2), -32, 32))
        d = r.uniform(1.3, 4) * max(bw, bh)
        R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
        Rx = np.array([[1, 0, 0], [0, math.cos(ax), -math.sin(ax)], [0, math.sin(ax), math.cos(ax)]])
        Ry = np.array([[math.cos(ay), 0, math.sin(ay)], [0, 1, 0], [-math.sin(ay), 0, math.cos(ay)]])
        p3 = np.c_[q, np.zeros(4)] @ (Rx @ Ry @ R).T
        q = p3[:, :2] * (d / (d + p3[:, 2:]))
    q *= sc
    ext = np.abs(q).max(0) * 2
    most = 1 if app else 0.99
    q *= min(1, most * w / ext[0], most * h / ext[1])
    ext = q.max(0) - q.min(0)
    q -= (q.max(0) + q.min(0)) / 2
    free = np.maximum(0, np.array([w, h]) - ext) / 2
    q += np.array([w, h]) / 2 + free * r.uniform(-1, 1, 2) * 0.95
    src = np.array([[x0, y0], [x0 + bw, y0], [x0 + bw, y0 + bh], [x0, y0 + bh]], np.float32)
    H0 = cv2.getPerspectiveTransform(src, q.astype(np.float32))
    shrink = sc < 0.7
    if shrink:
        cv = cv2.GaussianBlur(cv, (0, 0), 0.45 / sc)
    im = cv2.warpPerspective(cv, H0, (w, h), flags=cv2.INTER_LINEAR)
    am = cv2.warpPerspective(al, H0, (w, h))[..., None]
    if not app and r.random() < 0.6:
        sh = cv2.GaussianBlur(
            np.roll(am[..., 0], (int(r.integers(0, 14)), int(r.integers(-9, 9))), (0, 1)), (0, 0), 7
        ) * r.uniform(0.2, 0.6)
    else:
        sh = 0 * am[..., 0]
    bg = background(r, h, w, app, s) * (1 - sh[..., None])
    im = im * am + bg * (1 - am)
    if app and r.random() < 0.5:  # rack
        n = 7
        t = int(w / n * r.uniform(0.5, 0.95))
        yb = int(q[:, 1].max()) + int(r.uniform(0.55, 1) * t)
        for i in range(n):
            if t < 200 and yb + t // 2 < h:
                paste(
                    im,
                    cv2.resize(draw_tile(r, s, int(r.integers(1, 28)), C, C), (t, t)),
                    rrect(t, t, s.rad * t),
                    (i + 0.5) * w / n,
                    yb,
                    0,
                )
    # photo effects
    if not app:
        g = cv2.resize(r.uniform(0.72, 1.18, (3, 3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        im *= g[..., None]
        im *= r.uniform(0.86, 1.12, 3).astype(np.float32)
        im = 128 + (im - 128) * r.uniform(0.75, 1.15) + r.uniform(-25, 15)
        for _ in range(int(r.choice([0, 1, 2, 3], p=[0.5, 0.25, 0.15, 0.1]))):
            m = np.zeros((h, w), np.float32)
            p1, p2 = r.uniform(0, 1, 2) * [w, h], r.uniform(0, 1, 2) * [w, h]
            if r.random() < 0.6:
                cv2.line(m, tuple(map(int, p1)), tuple(map(int, p2)), 1, int(r.integers(4, 60)))
            else:
                cv2.ellipse(
                    m, tuple(map(int, p1)), (int(r.integers(15, 120)), int(r.integers(15, 90))), 30, 0, 360, 1, -1
                )
            m = cv2.GaussianBlur(m, (0, 0), r.uniform(2, 25)) * r.uniform(0.1, 0.5)
            im += m[..., None] * (255 - im)
    im = finish(r, im, app, sc)
    return im, q, lab, played  # q: grid corners TL TR BR BL in image px


def finish(r, im, app, sc):
    """Watermarks, blur, noise and JPEG."""
    h, w = im.shape[:2]
    if r.random() < (0.08 if app else 0.25):  # watermark
        fam = FAMS[r.integers(len(FAMS))]
        wm = Image.new("L", (w, h), 0)
        d = ImageDraw.Draw(wm)
        st = int(r.integers(90, 260))
        fw = font(fam[0], 700, int(r.integers(12, 60)))
        t = str(r.choice(["a", "alamy", "FREEPIK", "stock", "photo", "©"]))
        for yy in range(int(r.integers(0, st)), h, st):
            for xx in range(int(r.integers(0, st)), w, st):
                d.text((xx, yy), t, font=fw, fill=255)
        im += (np.asarray(wm, np.float32) / 255 * r.uniform(0.12, 0.65))[..., None] * (
            (255 if r.random() < 0.8 else 0) - im
        )
    if r.random() < (0.2 if app else 0.6):
        im = cv2.GaussianBlur(im, (0, 0), min(r.uniform(0.4, 1.7), sc * C * 0.045))
    if not app:
        im += r.normal(0, r.uniform(0, 7), im.shape).astype(np.float32)
    im = np.clip(im, 0, 255).astype(np.uint8)
    if r.random() < 0.75:
        im = cv2.imdecode(cv2.imencode(".jpg", im[..., ::-1], [1, int(r.integers(45, 96))])[1], 1)[..., ::-1]
    return im


def zoomed_scene(r, cv, lab, geometry, s, played):
    """A part of a board in the window of a game, with its panels around and over the board. Cells cut by the edge of
    the window count as a part of the board only if most of them is visible."""
    x0, y0, cw, ch = geometry
    rows, cols = lab.shape
    k = r.random()
    if k < 0.55:  # phone
        w = int(r.uniform(320, 900))
        h = int(w * r.uniform(1.5, 2.2))
        left, right, top, bottom = 0, w, int(h * r.uniform(0.05, 0.3)), int(h * r.uniform(0.6, 0.9))
    else:
        w = int(r.uniform(600, 1400))
        h = int(w * r.uniform(0.5, 1))
        left, top = (int(z * r.choice([0, r.uniform(0, 0.12)])) for z in (w, h))
        right, bottom = (int(z * (1 - r.choice([0, r.uniform(0, 0.15)]))) for z in (w, h))
    vw, vh = right - left, bottom - top
    lo = max(17 * cw / C, vw / min(cols * r.uniform(0.6, 1.0), 26))
    size = min(lo * r.uniform(1, 1.5), vw / 7.3)
    sc = size / cw
    nx, ny = vw / size, vh / (ch * sc)
    if ny > rows:
        ny, bottom = rows, top + int(rows * ch * sc)
    if nx > cols or min(nx, ny) < 7.2 or size < 14:
        return None
    ox, oy = r.uniform(0, cols - nx), r.uniform(0, rows - ny)
    if r.random() < 0.3:
        ox = r.choice([0, cols - nx])
    if r.random() < 0.3:
        oy = r.choice([0, rows - ny])
    i0, i1 = max(0, math.ceil(ox - 0.4)), min(cols, math.floor(ox + nx + 0.4))
    j0, j1 = max(0, math.ceil(oy - 0.4)), min(rows, math.floor(oy + ny + 0.4))
    if min(i1 - i0, j1 - j0) < 7:
        return None
    X, Y = left - ox * size, top - oy * ch * sc
    H = np.array([[sc, 0, X - x0 * sc], [0, sc, Y - y0 * sc], [0, 0, 1]])
    if sc < 0.7:
        cv = cv2.GaussianBlur(cv, (0, 0), 0.45 / sc)
    board = cv2.warpPerspective(cv, H, (w, h), flags=cv2.INTER_LINEAR)
    im = background(r, h, w, True, s)
    im[top:bottom, left:right] = board[top:bottom, left:right]
    cover = np.zeros((h, w), np.float32)
    if r.random() < 0.5:  # the rack is right below the board, and its tiles can be as big as those on the board
        z = int(min(size * r.choice([r.uniform(0.85, 1.15), r.uniform(1.15, 1.9)]), w / 7.2))
        y = bottom + z * r.uniform(0.5, 0.9)
        if r.random() < 0.7:
            cv2.rectangle(im, (0, bottom), (w, int(y + z)), tuple(map(float, rand_col(r))), -1)
        for a in range(7):
            if r.random() < 0.85 and y + z / 2 < h:
                tile = cv2.resize(draw_tile(r, s, int(r.integers(1, 28)), C, C), (z, z), interpolation=cv2.INTER_AREA)
                paste(im, tile, rrect(z, z, s.rad * z), left + z * (a + 0.6) * r.uniform(1, 1.01), y, 0)
    for _ in range(int(r.choice([0, 1, 2, 3, 5], p=[0.35, 0.2, 0.2, 0.15, 0.1]))):
        pw, ph = int(vw * r.uniform(0.08, 0.45)), int(vh * r.uniform(0.05, 0.22))
        px = [left, right - pw, left + (vw - pw) // 2, left + int(r.uniform(0, vw - pw))][r.integers(4)]
        py = [top, bottom - ph, top + int(r.uniform(0, vh - ph))][r.choice(3, p=[0.45, 0.45, 0.1])]
        m = rrect(ph, pw, r.choice([0, r.uniform(0, 0.3)]) * min(ph, pw))
        blend(im[py : py + ph, px : px + pw], m, rand_col(r))
        if r.random() < 0.6:
            text = str(r.choice(["PLAY", "SHUFFLE", "50", "PLAYERS", "Your turn", "Score 123", "+8", "Anna 120"]))
            f = font(FAMS[r.integers(len(FAMS))][0], 700, int(max(8, ph * r.uniform(0.25, 0.6))))
            blend(im[py : py + ph, px : px + pw], glyph_mask(text, f, ph, pw, pw / 2, ph / 2), rand_col(r))
        elif r.random() < 0.6:
            z = int(min(ph * 0.85, pw / 5, 80))
            for a in range(int(pw / z / 1.1) if z > 12 else 0):
                tile = cv2.resize(draw_tile(r, s, int(r.integers(2, 28)), C, C), (z, z), interpolation=cv2.INTER_AREA)
                paste(im, tile, rrect(z, z, s.rad * z), px + (a + 0.6) * z * 1.08, py + ph / 2, 0)
        cover[py : py + ph, px : px + pw] = 1
    sub = lambda a: a[j0:j1, i0:i1].copy()
    lab, played = sub(lab), sub(played)
    q = np.array([[i0, j0], [i1, j0], [i1, j1], [i0, j1]], float) * [size, ch * sc] + [X, Y]
    G = cv2.getPerspectiveTransform(np.float32([[0, 0], [i1 - i0, 0], [i1 - i0, j1 - j0], [0, j1 - j0]]) * 8, np.float32(q))
    hidden = cv2.warpPerspective(
        cover, G, ((i1 - i0) * 8, (j1 - j0) * 8), flags=cv2.INTER_NEAREST | cv2.WARP_INVERSE_MAP
    )
    hidden = hidden.reshape(j1 - j0, 8, i1 - i0, 8).mean((1, 3))
    lab[hidden > 0.6] = 0
    lab[(hidden > 0.12) & (hidden <= 0.6)] = -1
    return finish(r, im, True, sc), q, lab, np.where(lab > 1, played, 0)


def warp(im, H, size):
    """H maps output px -> image px. Downscaling is anti-aliased with a pre-blur."""
    s = np.sqrt(
        abs(
            np.linalg.det(
                cv2.getPerspectiveTransform(
                    np.float32([[0, 0], [size, 0], [size, size], [0, size]]),
                    hom(H, np.array([[0, 0], [size, 0], [size, size], [0, size]], float)).astype(np.float32),
                )[:2, :2]
            )
        )
    )
    if s > 1.3:
        k = 1 / min(s, 8)
        sm = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        S = np.diag([sm.shape[1] / im.shape[1], sm.shape[0] / im.shape[0], 1])
        return cv2.warpPerspective(
            sm,
            S @ H,
            (size, size),
            flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=(114, 114, 114),
        )
    return cv2.warpPerspective(
        im,
        H,
        (size, size),
        flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(114, 114, 114),
    )


def full_view(im):
    h, w = im.shape[:2]
    k = max(h, w) / VIEW
    return np.array([[k, 0, (w - k * VIEW) / 2], [0, k, (h - k * VIEW) / 2], [0, 0, 1]])


def rect_view(quad, m=0.1):
    a, b = m * VIEW, (1 - m) * VIEW
    return cv2.getPerspectiveTransform(np.float32([[a, a], [b, a], [b, b], [a, b]]), np.float32(quad))


def sample(r, ncell, full=True):
    im, q, lab, played = scene(r)
    rows, cols = lab.shape
    views, quads = [], []
    if full:
        H = full_view(im)
        views.append(warp(im, H, VIEW))
        quads.append(hom(np.linalg.inv(H), q))
        e = np.linalg.norm(q[0] - q[2]) * r.choice([0.006, 0.02, 0.045])
        H = rect_view(q + r.normal(0, e, (4, 2)), r.uniform(0.08, 0.13))
        views.append(warp(im, H, VIEW))
        quads.append(hom(np.linalg.inv(H), q))
    G = cv2.getPerspectiveTransform(np.float32([[0, 0], [cols, 0], [cols, rows], [0, rows]]), np.float32(q))
    f = lab.ravel()
    t = np.flatnonzero(f > 0)
    e = np.flatnonzero(f == 0)
    nt = min(len(t), int(ncell * 0.7))
    ne = min(len(e), ncell - nt)
    idx = np.r_[r.permutation(t)[:nt], r.permutation(e)[:ne]]
    idx = np.resize(idx, ncell)
    crops = np.empty((ncell, CROP, CROP, 3), np.uint8)
    A0 = G @ np.array([[CTX / CROP, 0, cols / 2 - CTX / 2], [0, CTX / CROP, rows / 2 - CTX / 2], [0, 0, 1]])
    t = hom(A0, np.array([[0, 0], [CROP, 0], [0, CROP]], float))
    s0 = math.sqrt(abs((t[1] - t[0])[0] * (t[2] - t[0])[1] - (t[1] - t[0])[1] * (t[2] - t[0])[0])) / CROP
    S = np.eye(3)
    if s0 > 1.3:
        k = 1 / min(s0, 8)
        sm = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        S = np.diag([sm.shape[1] / im.shape[1], sm.shape[0] / im.shape[0], 1])
        im = sm
    for n, i in enumerate(idx):
        y, x = divmod(int(i), cols)
        sc = CTX * r.uniform(0.94, 1.06)
        dx, dy = r.normal(0, 0.045, 2)
        A = np.array([[sc / CROP, 0, x + 0.5 - sc / 2 + dx], [0, sc / CROP, y + 0.5 - sc / 2 + dy], [0, 0, 1]])
        crops[n] = cv2.warpPerspective(
            im,
            S @ G @ A,
            (CROP, CROP),
            flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=(114, 114, 114),
        )
    return views, quads, (rows, cols), crops, f[idx], played.ravel()[idx]


if __name__ == "__main__":
    from multiprocessing import Pool

    out, N, seed = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    NC = 100
    full = len(sys.argv) < 5
    os.makedirs(out, exist_ok=True)
    mk = lambda n, s, d: np.lib.format.open_memmap(f"{out}/{n}.npy", "w+", dtype=d, shape=s)
    V, Q, D, X, Y = (
        mk("views", (N if full else 1, 2, VIEW, VIEW, 3), np.uint8),
        mk("quads", (N, 2, 4, 2), np.float32),
        mk("dims", (N, 2), np.int16),
        mk("crops", (N * NC, CROP, CROP, 3), np.uint8),
        mk("labels", (N * NC,), np.uint8),
    )
    P = mk("played", (N * NC,), np.uint8)

    def job(a):
        lo, hi = a
        for i in range(lo, hi):
            k = 0
            while True:
                try:
                    v, q, d, c, l, u = sample(np.random.default_rng([seed, i, k]), NC, full)
                    break
                except Exception as e:
                    k += 1
                    if k > 5:
                        raise
                    if i < 50:
                        print("retry", repr(e), flush=True)

            if full:
                V[i] = v
                Q[i] = q
            D[i] = d
            X[i * NC : (i + 1) * NC] = c
            Y[i * NC : (i + 1) * NC] = l
            P[i * NC : (i + 1) * NC] = u
        return hi - lo

    with Pool(24) as pool:
        n = 0
        for c in pool.imap_unordered(job, [(i, min(N, i + 20)) for i in range(0, N, 20)]):
            n += c
            if n % 2000 < 20:
                print(n, flush=True)
