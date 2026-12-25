#!/usr/bin/env python3
"""Draws every tile, sprite, glyph and tune for Lamplight Ladder and writes them
as C arrays. All art and music is original and defined in this file.
Usage: assets.py OUT.h [PREVIEW_DIR]"""
import sys, random, math
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

random.seed(7)
out = []
def rgb(h): return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def c15(h):
    r, g, b = rgb(h); return (r >> 3) | (g >> 3) << 5 | (b >> 3) << 10
def dusk(h):
    r, g, b = rgb(h); return '%02x%02x%02x' % (int(r*.38), int(g*.42), int(b*.66+14))
def dim(h):
    r, g, b = rgb(h); return '%02x%02x%02x' % (int(r*.72), int(g*.74), int(b*.9))
def emit(name, vals, t='u16'):
    vals = list(vals)
    out.append(f'static const {t} {name}[{len(vals)}] __attribute__((aligned(4)))={{')
    for i in range(0, len(vals), 16): out.append(','.join(str(int(v)) for v in vals[i:i+16]) + ',')
    out.append('};')
def tile4(a):  # 8x8 index array -> 8 u32
    return [sum(int(a[y, x]) << (4*x) for x in range(8)) for y in range(8)]

# ---------------------------------------------------------------- background
# palette entry: day colour, or (day, night) when it should glow after dark
GLOW = 'ffd879'
PAL = {
 0: ['000000', '3a3444', 'b9ad9c', 'a99c8d', '94877c', ('b9ad9c', 'c79a58'), ('a99c8d', 'b38548'), ('94877c', '94693c'),
     '2c3a44', '4c6470', ('f2ead0', 'fff3b8'), ('d8d0b0', GLOW), '7a4f35', '9c6a44'],
 1: ['000000', '35202c', 'b8604a', 'a04e40', '7f3b36', '4a4a68', '5f6286', '7a80a4', 'e6d3b0', ('8fc0cc', GLOW), ('b8dce0', 'fff0b0'), '5b3524', '7c4a30'],
 2: ['000000', '26263a', 'c9bfa4', 'b4a88e', '93876f', '2f6a6a', '3f8680', '5aa79a', 'f0e6cc', ('8fc0cc', GLOW), ('b8dce0', 'fff0b0'), '5b3524', '7c4a30'],
 3: ['000000', '2e2338', '8a7fa0', '776c8e', '5f5574', '8c3f4c', 'a95460', 'c4717a', 'e9dff0', ('8fc0cc', GLOW), ('b8dce0', 'fff0b0'), '5b3524', '7c4a30'],
 4: ['000000', '1f3b34', '7fae62', '6f9e58', '92bf6e', '2f6a48', '418553', '5ca35f', '86c274', '6a4630', 'e88a9a', 'f4d06a', 'f7f0e4'],
 5: ['000000', '25455c', '4189a4', '3a7c98', '6fb4c4', 'a8dce0', '6e5a4c', '8d7560', 'a88e72', '564438', 'c4ab88'],
 6: ['000000', '2a2030', 'd0a050', 'b08040', '8a6034', '4c5a58', '63736c', '7f9084', ('f6ecd0', 'fff3b8'), ('d8c79c', GLOW), '3a2a28', 'e8c878'],
 7: ['000000', '2b2a40', '57608a', '4e567e', '465074', '6d78a2', ('ffd879', 'ffd879'), 'c89048', '34365a', '8791b8'],
}
W = H = 32
img = Image.new('L', (512, 512), 0); d = ImageDraw.Draw(img)
cpal = np.zeros((H, W), int); solid = np.zeros((H, W), int); kind = [[0]*W for _ in range(H)]

def cell(x, y, p, s, k): cpal[y, x] = p; solid[y, x] = s; kind[y][x] = k
def cobble(x, y):
    X, Y = x*16, y*16
    d.rectangle((X, Y, X+15, Y+15), fill=3)
    for r in range(4):
        o = 4 if r & 1 else 0
        for c in range(-1, 3):
            a = X+c*8+o
            l, rr = max(a, X), min(a+6, X+15)
            if l <= rr:
                d.rectangle((l, Y+r*4, rr, Y+r*4+2), fill=2 if (c*3+r*5) % 4 else 3)
        d.line((X, Y+r*4+3, X+15, Y+r*4+3), fill=4)
        for c in range(3):
            a = X+c*8+o-1
            if X <= a <= X+15: d.point([(a, Y+r*4+q) for q in range(3)], fill=4)
    cell(x, y, 0, 0, '.')
def grass(x, y, flower=False):
    X, Y = x*16, y*16
    d.rectangle((X, Y, X+15, Y+15), fill=2)
    for (a, b) in ((2, 3), (10, 1), (6, 9), (13, 11), (1, 13)):
        d.point([(X+a, Y+b), (X+a+1, Y+b-1), (X+a+2, Y+b)], fill=3)
    for (a, b) in ((8, 5), (4, 12)): d.point([(X+a, Y+b)], fill=4)
    if flower:
        for (a, b, c) in ((4, 4, 10), (11, 8, 11), (5, 12, 12)):
            d.point([(X+a-1, Y+b), (X+a+1, Y+b), (X+a, Y+b-1), (X+a, Y+b+1)], fill=c); d.point((X+a, Y+b), fill=11 if c != 11 else 12)
    cell(x, y, 4, 0, 'f' if flower else ',')
def tree(x, y):
    grass(x, y); X, Y = x*16, y*16
    d.rectangle((X+6, Y+11, X+9, Y+15), fill=9)
    d.ellipse((X, Y, X+15, Y+12), fill=1); d.ellipse((X+1, Y+1, X+14, Y+11), fill=5)
    d.ellipse((X+1, Y+1, X+12, Y+8), fill=6); d.ellipse((X+3, Y+2, X+9, Y+6), fill=7); d.point([(X+4, Y+3), (X+6, Y+3), (X+5, Y+4)], fill=8)
    cell(x, y, 4, 1, 'T')
def water(x, y):
    X, Y = x*16, y*16; top = y > 0 and kind[y-1][x] != '='
    d.rectangle((X, Y, X+15, Y+15), fill=2)
    for r in (2, 7, 12): d.line((X+(r*3) % 9, Y+r, X+(r*3) % 9+5, Y+r), fill=3)
    d.line((X+9, Y+5, X+12, Y+5), fill=4); d.line((X+2, Y+10, X+4, Y+10), fill=5)
    if top: d.rectangle((X, Y, X+15, Y+3), fill=7); d.line((X, Y+4, X+15, Y+4), fill=1); d.line((X, Y, X+15, Y), fill=8)
    cell(x, y, 5, 1, '=')
def bridge(x, y):
    X, Y = x*16, y*16
    for r in range(4):
        d.rectangle((X, Y+r*4, X+15, Y+r*4+3), fill=7 if r & 1 else 8); d.line((X, Y+r*4+3, X+15, Y+r*4+3), fill=6)
    cell(x, y, 5, 0, 'B')
def building(x, y, w, h, p, roof=2, door=None):
    X, Y = x*16, y*16; X2 = X+w*16-1; ry = Y+roof*16; Y2 = Y+h*16-1
    d.rectangle((X, Y, X2, ry-1), fill=6)
    for r in range(roof*4):
        yy = Y+r*4; d.line((X, yy+3, X2, yy+3), fill=5)
        for q in range(X+(4 if r & 1 else 0), X2, 8): d.line((q, yy, q, yy+2), fill=5); d.point([(q+2, yy), (q+3, yy)], fill=7)
    d.rectangle((X, Y, X2, Y+1), fill=7); d.rectangle((X, Y, X2, Y), fill=1)
    d.rectangle((X, ry, X2, Y2), fill=2)
    for r in range((h-roof)*4):
        yy = ry+r*4
        for q in range(X+(4 if r & 1 else 0), X2, 8): d.line((q, yy+3, q+5, yy+3), fill=3)
    d.rectangle((X, ry-2, X2, ry-1), fill=8); d.line((X, ry, X2, ry), fill=4); d.line((X, ry+1, X2, ry+1), fill=4)
    d.rectangle((X, Y2-1, X2, Y2), fill=4)
    d.line((X, Y, X, Y2), fill=1); d.line((X2, Y, X2, Y2), fill=1)
    for cy in range(roof, h):
        for cx in range(w):
            a, b = X+cx*16, Y+cy*16
            if door == cx and cy == h-1:
                d.rectangle((a+3, b+1, a+12, b+15), fill=1); d.rectangle((a+4, b+2, a+11, b+15), fill=12)
                d.line((a+7, b+3, a+7, b+15), fill=11); d.rectangle((a+5, b+4, a+10, b+6), fill=9); d.point((a+10, b+10), fill=10)
            else:
                d.rectangle((a+3, b+3, a+12, b+12), fill=1); d.rectangle((a+4, b+4, a+11, b+11), fill=9)
                d.rectangle((a+4, b+4, a+7, b+6), fill=10); d.line((a+8, b+4, a+8, b+11), fill=8); d.line((a+4, b+8, a+11, b+8), fill=8); d.line((a+2, b+13, a+13, b+13), fill=8)
    for cy in range(h):
        for cx in range(w): cell(x+cx, y+cy, p, 1, '#')
def lamp(x, y):
    cobble(x, y); X, Y = x*16, y*16
    d.rectangle((X+7, Y+7, X+8, Y+14), fill=8); d.line((X+7, Y+7, X+7, Y+13), fill=9); d.rectangle((X+5, Y+14, X+10, Y+15), fill=8)
    d.rectangle((X+4, Y, X+11, Y+7), fill=8); d.rectangle((X+5, Y+1, X+10, Y+6), fill=11); d.rectangle((X+6, Y+2, X+9, Y+4), fill=10)
    cell(x, y, 0, 1, 'L')
def bench(x, y):
    cobble(x, y); X, Y = x*16, y*16
    d.rectangle((X, Y+4, X+15, Y+6), fill=13); d.rectangle((X, Y+8, X+15, Y+11), fill=12); d.line((X, Y+8, X+15, Y+8), fill=13)
    for q in (1, 13): d.rectangle((X+q, Y+4, X+q+1, Y+14), fill=1)
    cell(x, y, 0, 1, 'S')
def tower(x, y):
    X, Y = x*16, y*16
    d.rectangle((X, Y, X+63, Y+95), fill=2)
    for r in range(24):
        for q in range(X+(4 if r & 1 else 0), X+63, 8): d.line((q, Y+r*4+3, min(q+5, X+63), Y+r*4+3), fill=3)
    d.rectangle((X, Y, X+63, Y+15), fill=6)
    for q in range(0, 64, 8): d.rectangle((X+q, Y, X+q+3, Y+15), fill=5); d.line((X+q+5, Y+2, X+q+5, Y+13), fill=7)
    d.rectangle((X, Y+14, X+63, Y+17), fill=11); d.line((X, Y+18, X+63, Y+18), fill=4)
    d.ellipse((X+12, Y+22, X+51, Y+61), fill=1); d.ellipse((X+14, Y+24, X+49, Y+59), fill=9); d.ellipse((X+18, Y+28, X+45, Y+55), fill=8)
    for k in range(12):
        a = k*math.pi/6; d.rectangle((X+31+int(14*math.sin(a)), Y+41-int(14*math.cos(a)), X+32+int(14*math.sin(a)), Y+42-int(14*math.cos(a))), fill=10)
    d.line((X+32, Y+42, X+32, Y+31), fill=1, width=2); d.line((X+32, Y+42, X+40, Y+45), fill=1, width=2)
    d.rectangle((X+20, Y+70, X+43, Y+95), fill=1); d.pieslice((X+20, Y+60, X+43, Y+84), 180, 360, fill=1)
    d.rectangle((X+22, Y+72, X+41, Y+95), fill=10); d.line((X+32, Y+66, X+32, Y+95), fill=4)
    for q in (4, 52): d.rectangle((X+q, Y+68, X+q+7, Y+84), fill=1); d.rectangle((X+q+1, Y+69, X+q+6, Y+83), fill=9)
    d.line((X, Y, X, Y+95), fill=1); d.line((X+63, Y, X+63, Y+95), fill=1); d.rectangle((X, Y+94, X+19, Y+95), fill=4); d.rectangle((X+44, Y+94, X+63, Y+95), fill=4)
    for cy in range(6):
        for cx in range(4): cell(x+cx, y+cy, 6, 1, 'C')

for y in range(H):
    for x in range(W): cobble(x, y)
def park(x0, y0, x1, y1):
    for y in range(y0, y1):
        for x in range(x0, x1): grass(x, y, (x*7+y*11) % 9 == 0)
park(1, 9, 8, 14); park(22, 2, 31, 9); park(2, 24, 11, 31); park(21, 21, 31, 27)
for x in range(W):
    for y in (15, 16): (bridge if x in (6, 7, 15, 16, 25, 26) else water)(x, y)
building(2, 2, 5, 4, 1, door=2); building(8, 2, 4, 4, 2, door=1); building(8, 9, 4, 4, 3, door=2)
tower(14, 3)
building(20, 11, 5, 3, 1, roof=1, door=3); building(27, 11, 4, 3, 3, roof=1, door=1)
building(2, 19, 4, 4, 2, door=1); building(8, 18, 5, 4, 1, door=2); building(18, 18, 4, 3, 3, roof=1, door=1); building(24, 18, 5, 3, 2, roof=1, door=2)
building(13, 26, 5, 4, 3, door=2); building(20, 28, 4, 3, 1, roof=1, door=1)
for x in range(W):
    for y in (0, H-1): tree(x, y)
for y in range(H):
    if y not in (15, 16):
        for x in (0, W-1): tree(x, y)
for x, y in ((2, 10), (6, 12), (3, 13), (23, 3), (28, 4), (25, 7), (30, 7), (3, 25), (8, 26), (5, 29), (10, 30), (22, 22), (28, 23), (25, 25), (30, 26)): tree(x, y)
LAMPS = [(7, 7), (12, 7), (13, 10), (18, 10), (20, 8), (5, 17), (13, 17), (17, 17), (23, 17), (14, 23), (19, 24), (12, 24), (26, 29)]
for x, y in LAMPS: lamp(x, y)
bench(4, 7); bench(16, 21)
arr = np.array(img)
for lx, ly in LAMPS:   # pool of light: same colour by day, warm at night
    cx, cy = lx*16+8, ly*16+14
    for y in range(max(0, cy-26), min(512, cy+26)):
        for x in range(max(0, cx-38), min(512, cx+38)):
            if cpal[y//16, x//16] == 0 and arr[y, x] in (2, 3, 4) and ((x-cx)/36)**2+((y-cy)/24)**2 < 1 - (.12 if (x+y) & 1 else 0): arr[y, x] += 3

SPOTS = {'home': (4, 6), 'guide': (6, 7), 'bench': (4, 8), 'boss': (16, 10),
         'rivals': [(10, 7), (21, 5), (10, 14), (19, 22), (6, 27), (27, 28)], 'wild': [(4, 11), (26, 5), (6, 26), (27, 24)]}
seen = {SPOTS['home']}; q = deque(seen)
while q:
    x, y = q.popleft()
    for a, b in ((x+1, y), (x-1, y), (x, y+1), (x, y-1)):
        if 0 <= a < W and 0 <= b < H and not solid[b, a] and (a, b) not in seen: seen.add((a, b)); q.append((a, b))
for v in [SPOTS['guide'], SPOTS['bench'], SPOTS['boss']]+SPOTS['rivals']+SPOTS['wild']: assert v in seen, v

# battle arena, 32x20 cells of 8px: a rooftop ringed with lanterns
ar = Image.new('L', (256, 160), 8); a = ImageDraw.Draw(ar)
for y in range(0, 160, 4):
    for x in range(-8 if (y//4) & 1 else 0, 256, 16): a.rectangle((x, y, x+14, y+2), fill=4 if y < 32 else 3)
a.rectangle((4, 30, 235, 139), fill=1); a.rectangle((6, 32, 233, 137), fill=3)
for y in range(32, 138, 16):
    for x in range(6, 234, 16):
        a.rectangle((x, y, min(x+14, 233), min(y+14, 137)), fill=2 if (x//16+y//16) & 1 else 3); a.line((x, y, min(x+14, 233), y), fill=5)
a.ellipse((72, 50, 168, 120), outline=5, width=2); a.ellipse((82, 58, 158, 112), outline=5)
for x in range(12, 236, 36):
    for y in (26, 136): a.rectangle((x, y, x+7, y+7), fill=1); a.rectangle((x+1, y+1, x+6, y+6), fill=7); a.rectangle((x+2, y+2, x+5, y+4), fill=6)
arena = np.array(ar)

tiles = {}; tl = []
def tid(t):
    k = t.tobytes()
    if k not in tiles: tiles[k] = len(tl); tl.append(t)
    return tiles[k]
tid(np.zeros((8, 8), np.uint8))
m = np.zeros((64, 64), int)
for y in range(64):
    for x in range(64): m[y, x] = tid(arr[y*8:y*8+8, x*8:x*8+8]) | cpal[y//2, x//2] << 12
sb = []
for by in (0, 32):
    for bx in (0, 32): sb += list(m[by:by+32, bx:bx+32].flatten())
am = [tid(arena[y*8:y*8+8, x*8:x*8+8]) | 7 << 12 if y < 20 else 0 for y in range(32) for x in range(32)]
print('bg tiles', len(tl)); assert len(tl) <= 1024
emit('bg_tiles', [w for t in tl for w in tile4(t)], 'u32'); emit('city_map', sb); emit('arena_map', am)
emit('solid', solid.flatten(), 'u8')
day, night = [], []
for p in range(16):
    e = PAL.get(p, [])
    for i in range(16):
        v = e[i] if i < len(e) else '000000'
        dd, nn = v if isinstance(v, tuple) else (v, v if p == 7 else dusk(v))
        day.append(c15(dd)); night.append(c15(nn))
for pal in (day, night):  # UI: 14 = plain, 15 = boxes
    for i, h in enumerate(['000000', 'fff8e6', '20203a', 'd8a050', '101020', '58c878', 'f0b840', 'e85a50', '78b8f0', '3c3c5c']): pal[15*16+i] = c15(h); pal[14*16+i] = c15(h)
    pal[14*16+1] = c15('ffd879')
    pal[0] = c15('101020')
emit('pal_day', day); emit('pal_night', night)

def outline(im, c=1):
    a = np.array(im); b = a.copy(); h, w = a.shape
    for y in range(h):
        for x in range(w):
            if a[y, x] == 0 and any(0 <= y+j < h and 0 <= x+i < w and a[y+j, x+i] not in (0, c) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))): b[y, x] = c
    return Image.fromarray(b)
# ---------------------------------------------------------------- font 5x7
F = {}
def g(ch, rows): F[ch] = rows.split('/')
for ch, rows in {
 'A': '.###./#...#/#...#/#####/#...#/#...#/#...#', 'B': '####./#...#/#...#/####./#...#/#...#/####.', 'C': '.###./#...#/#..../#..../#..../#...#/.###.',
 'D': '####./#...#/#...#/#...#/#...#/#...#/####.', 'E': '#####/#..../#..../####./#..../#..../#####', 'F': '#####/#..../#..../####./#..../#..../#....',
 'G': '.###./#...#/#..../#.###/#...#/#...#/.####', 'H': '#...#/#...#/#...#/#####/#...#/#...#/#...#', 'I': '.###./..#../..#../..#../..#../..#../.###.',
 'J': '..###/...#./...#./...#./...#./#..#./.##..', 'K': '#...#/#..#./#.#../##.../#.#../#..#./#...#', 'L': '#..../#..../#..../#..../#..../#..../#####',
 'M': '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#', 'N': '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#', 'O': '.###./#...#/#...#/#...#/#...#/#...#/.###.',
 'P': '####./#...#/#...#/####./#..../#..../#....', 'Q': '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#', 'R': '####./#...#/#...#/####./#.#../#..#./#...#',
 'S': '.####/#..../#..../.###./....#/....#/####.', 'T': '#####/..#../..#../..#../..#../..#../..#..', 'U': '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
 'V': '#...#/#...#/#...#/#...#/#...#/.#.#./..#..', 'W': '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#', 'X': '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
 'Y': '#...#/#...#/.#.#./..#../..#../..#../..#..', 'Z': '#####/....#/...#./..#../.#.../#..../#####',
 '0': '.###./#...#/#..##/#.#.#/##..#/#...#/.###.', '1': '..#../.##../..#../..#../..#../..#../.###.', '2': '.###./#...#/....#/..##./.#.../#..../#####',
 '3': '.###./#...#/....#/..##./....#/#...#/.###.', '4': '...#./..##./.#.#./#..#./#####/...#./...#.', '5': '#####/#..../####./....#/....#/#...#/.###.',
 '6': '.###./#..../#..../####./#...#/#...#/.###.', '7': '#####/....#/...#./..#../..#../..#../..#..', '8': '.###./#...#/#...#/.###./#...#/#...#/.###.', '9': '.###./#...#/#...#/.####/....#/....#/.###.',
 '.': '...../...../...../...../...../.##../.##..', ',': '...../...../...../...../.##../..#../.#...', '!': '..#../..#../..#../..#../..#../...../..#..', '?': '.###./#...#/....#/..##./..#../...../..#..',
 "'": '..#../..#../.#.../...../...../...../.....', '-': '...../...../...../.###./...../...../.....', ':': '...../.##../.##../...../.##../.##../.....', '/': '....#/....#/...#./..#../.#.../#..../#....',
 '+': '...../..#../..#../#####/..#../..#../.....', '>': '.#.../..#../...#./....#/...#./..#../.#...', '(': '...#./..#../.#.../.#.../.#.../..#../...#.', ')': '.#.../..#../...#./...#./...#./..#../.#...',
 '*': '..#../..#../#####/.###./.###./#...#/.....', '%': '##..#/##..#/...#./..#../.#.../#..##/#..##', '"': '.#.#./.#.#./...../...../...../...../.....'}.items(): g(ch, rows)
ui = []
for bg in (0, 2):
    for c in range(32, 96):
        t = np.full((8, 8), bg, np.uint8); r = F.get(chr(c))
        if r:
            on = [(x+1, y) for y in range(7) for x in range(5) if r[y][x] == '#']
            if bg == 0:
                for x, y in on: t[y+1, x+1] = 4; t[y, x+1] = 4; t[y+1, x] = 4
            for x, y in on: t[y, x] = 1
        ui += tile4(t)
for col in (5, 6, 7, 8):          # bars: 4 colours x 9 fill levels from tile 128
    for f in range(9):
        t = np.zeros((8, 8), np.uint8); t[1:7, :] = 4; t[2:6, :] = 9; t[2:6, :f] = col; ui += tile4(t)
def box(l, r, u, b):               # tiles 164..172 : 3x3 frame
    t = np.full((8, 8), 2, np.uint8)
    if u: t[0:2] = 3; t[2] = 4
    if b: t[6:8] = 3; t[5] = 4
    if l: t[:, 0:2] = 3
    if r: t[:, 6:8] = 3
    return t
for u, b in ((1, 0), (0, 0), (0, 1)):
    for l, r in ((1, 0), (0, 0), (0, 1)): ui += tile4(box(l, r, u, b))
logo = np.zeros((56, 144), np.uint8)   # title lettering: the font doubled, with a lit top half and an ink edge
for word, oy in (('LAMPLIGHT', 4), ('LADDER', 28)):
    ox = (144-len(word)*14+2)//2
    for n, ch in enumerate(word):
        for y in range(7):
            for x in range(5):
                if F[ch][y][x] == '#': logo[oy+y*3:oy+y*3+3, ox+n*14+x*2+1:ox+n*14+x*2+3] = 1 if y < 3 else 6 if y < 5 else 3
for _ in range(2): logo = np.array(outline(Image.fromarray(logo), 4)) if _ == 0 else np.where((logo == 0) & (np.roll(logo, 1, 0) == 4), 4, logo).astype(np.uint8)
out.append('#define LOGO_TILE %d' % (len(ui)//8))
for y in range(7):
    for x in range(18): ui += tile4(logo[y*8:y*8+8, x*8:x*8+8])
emit('ui_tiles', ui, 'u32')

# ---------------------------------------------------------------- sprites
obj = []; names = {}; prev = []
def add(name, im, pal):
    a = np.array(im); names.setdefault(name, len(obj)//8); prev.append((name, a, pal))
    for y in range(0, a.shape[0], 8):
        for x in range(0, a.shape[1], 8): obj.extend(tile4(a[y:y+8, x:x+8]))
def new(w, h): i = Image.new('L', (w, h), 0); return i, ImageDraw.Draw(i)
def ball(D, x0, y0, x1, y1, k=2):  # shaded ellipse from ramp k,k+1,k+2
    w, h = x1-x0, y1-y0
    D.ellipse((x0, y0, x1, y1), fill=k); D.ellipse((x0, y0, x1-w*.14, y1-h*.18), fill=k+1); D.ellipse((x0+w*.16, y0+h*.1, x0+w*.55, y0+h*.42), fill=k+2)

# lamplighter: 1 outline 2 skin 3 skin-dark 4 hair 5 coat 6 coat-dark 7 scarf 8 trousers 9 boots 10 white
def person(face, step):
    i, D = new(16, 32); b = 1 if step else 0
    lx, rx = (5, 9)
    for n, x in enumerate((lx, rx)):
        up = 2 if step == n+1 else 0
        if face == 2 and step: x += (2 if step == n+1 else -1)
        D.rectangle((x, 24, x+2, 28-up), fill=8); D.rectangle((x, 28-up, x+2, 30-up), fill=9)
    D.rectangle((4, 17+b, 11, 25), fill=5); D.rectangle((3, 22+b, 12, 25), fill=5); D.rectangle((10, 18+b, 11, 25), fill=6); D.line((3, 25, 12, 25), fill=6)
    if face != 2:
        D.rectangle((2, 18+b, 3, 22+b), fill=6); D.rectangle((12, 18+b, 13, 22+b), fill=6); D.point([(2, 23+b), (3, 23+b), (12, 23+b), (13, 23+b)], fill=2)
    else: D.rectangle((7, 18+b, 9, 22+b), fill=6); D.point([(8, 23+b), (9, 23+b)], fill=2)
    D.ellipse((2, 5+b, 13, 16+b), fill=2 if face != 1 else 4)
    if face == 0:
        D.rectangle((3, 6+b, 12, 9+b), fill=4); D.point([(2, 10+b), (2, 11+b), (13, 10+b), (13, 11+b)], fill=4)
        for x in (5, 10): D.line((x, 11+b, x, 13+b), fill=1)
        D.line((6, 15+b, 9, 15+b), fill=3)
    elif face == 2:
        D.rectangle((2, 6+b, 11, 9+b), fill=4); D.rectangle((2, 9+b, 6, 14+b), fill=4); D.line((10, 11+b, 10, 13+b), fill=1); D.point((13, 12+b), fill=2)
    D.rectangle((4, 16+b, 11, 18+b), fill=7)
    D.rectangle((1, 6+b, 14, 7+b), fill=6); D.rectangle((4, 1+b, 11, 5+b), fill=5); D.line((4, 5+b, 11, 5+b), fill=7); D.line((10, 1+b, 10, 4+b), fill=6)
    return outline(i)
for f in range(3):
    for s in range(3): add('person', person(f, s), 0)
def coat(c, cd, sc, hair, skin='f0c8a0', sd='c89070'): return ['000000', '241c30', skin, sd, hair, c, cd, sc, '4a4a68', '3a2a28', 'ffffff']
opal = [coat('3f6fb0', '2c4f88', 'ffd05a', '5a3a28'), coat('b0564a', '843c3a', 'f0e6cc', '2c2430', 'b07850', '8a5a3c'), coat('4f8a5a', '386844', 'e88a9a', 'c8a050'),
        coat('8a60a8', '644680', '8fe0d0', '302840', '7c5238', '5c3a28'), coat('d09040', '9c6830', '5060a0', '7a3a2c'), coat('4a9aa0', '347078', 'f6f0e0', '8a8494', 'd8a078', 'b07c58'), coat('383850', '242438', 'e85a50', 'e0dcd0')]

# creature ramp: 2-4 body, 5-7 accent, 8 white, 9 ink, 10-11 glow
def eyes(D, x, y, gap, h=3):
    for q in (x, x+gap): D.rectangle((q, y, q+1, y+h-1), fill=9); D.point((q, y), fill=8)
def kettik(f):      # a kettle that grew beetle legs
    i, D = new(32, 32); b = f
    for n, x in enumerate((7, 13, 19)): D.rectangle((x, 24, x+2, 28+((n+f) & 1)), fill=5)
    D.arc((8, 2+b, 22, 16+b), 180, 360, fill=5, width=2)
    D.polygon([(22, 17+b), (29, 10+b), (30, 13+b), (23, 23+b)], fill=3); D.line((28, 10+b, 30, 13+b), fill=4)
    ball(D, 4, 10+b, 25, 26); D.rectangle((8, 10+b, 21, 11+b), fill=6); D.ellipse((13, 6+b, 16, 9+b), fill=7)
    eyes(D, 15, 15+b, 6); D.rectangle((5, 22, 23, 23), fill=5)
    if f: D.point([(30, 7), (29, 5)], fill=8)
    else: D.point([(30, 8), (31, 6), (29, 4)], fill=8)
    return outline(i)
def vialet(f):      # corked bottle with wings
    i, D = new(32, 32); b = -f; w = -5 if f else 3
    D.polygon([(10, 16+b), (1, 12+w), (3, 19+w//2), (10, 21+b)], fill=6); D.polygon([(21, 16+b), (30, 12+w), (28, 19+w//2), (21, 21+b)], fill=6)
    D.line((10, 16+b, 1, 12+w), fill=7); D.line((21, 16+b, 30, 12+w), fill=7)
    D.rectangle((13, 5+b, 18, 12+b), fill=3); D.rectangle((13, 2+b, 18, 5+b), fill=5); D.rectangle((12, 6+b, 19, 7+b), fill=4)
    ball(D, 8, 10+b, 23, 27+b); D.chord((9, 11+b, 22, 26+b), 10, 170, fill=10); D.chord((11, 17+b, 20, 25+b), 20, 160, fill=11)
    D.line((11, 14+b, 11, 19+b), fill=8); eyes(D, 13, 15+b, 5); D.polygon([(15, 19+b), (17, 19+b), (16, 21+b)], fill=5)
    return outline(i)
def mosker(f):      # shaggy moss mole with a sprout
    i, D = new(32, 32); b = f
    D.ellipse((5, 24, 12, 29), fill=5); D.ellipse((18, 24, 25, 29), fill=5)
    ball(D, 3, 9+b, 27, 28)
    for x in range(4, 27, 4): D.polygon([(x, 23), (x+4, 23), (x+2, 27+((x//4+f) & 1))], fill=2)
    D.ellipse((14, 15+b, 29, 26), fill=6); D.ellipse((25, 18+b, 30, 22+b), fill=5); D.point((26, 19+b), fill=8)
    eyes(D, 17, 16+b, 5); D.line((12, 10+b, 11, 5+b), fill=2)
    D.ellipse((4, 1+b, 11, 5+b), fill=4); D.ellipse((11, 2+b+f, 17, 6+b), fill=4); D.point([(9, 14), (12, 18), (7, 19)], fill=10)
    return outline(i)
def tocklaw(f):     # crab carrying a clock face
    i, D = new(32, 32); b = f; o = 2 if f else 0
    for x in (6, 10, 20, 24): D.line((x, 23, x+(-2 if x < 16 else 2), 29), fill=5, width=2)
    for s in (0, 1):
        X = 1 if s == 0 else 22
        D.ellipse((X, 9-o, X+8, 17-o), fill=6); D.polygon([(X+4, 8-o), (X+2, 13-o), (X+6, 13-o)], fill=0); D.line((X+4, 17-o, 9 if s == 0 else 22, 21), fill=5, width=2)
    ball(D, 6, 8+b, 25, 27); D.ellipse((9, 8+b, 22, 21+b), fill=5); D.ellipse((10, 9+b, 21, 20+b), fill=8)
    D.line((15, 14+b, 15, 10+b), fill=9); D.line((15, 14+b, 19 if f else 18, 14+b if f else 17), fill=7)
    eyes(D, 11, 22, 8, 2); return outline(i)
def panefin(f):     # stained-glass ray
    i, D = new(32, 32); w = 3 if f else 0
    D.line((16, 22, 20 if f else 12, 31), fill=5, width=2)
    D.polygon([(16, 5), (1, 14+w), (8, 21), (16, 25)], fill=3); D.polygon([(16, 5), (30, 14+w), (23, 21), (16, 25)], fill=2)
    D.polygon([(16, 7), (6, 14+w), (13, 14)], fill=4); D.polygon([(17, 7), (26, 14+w), (19, 14)], fill=6); D.polygon([(8, 18), (14, 16), (15, 22)], fill=10); D.polygon([(23, 18), (18, 16), (17, 22)], fill=7)
    D.line((16, 5, 16, 25), fill=1); D.line((3, 15+w, 29, 15+w), fill=1)
    eyes(D, 12, 10, 7); return outline(i)
def bogbell(f):     # toad under a bell of leaves
    i, D = new(32, 32); b = f
    D.ellipse((3, 22, 12, 29), fill=5); D.ellipse((19, 22, 28, 29), fill=5); ball(D, 6, 15, 25, 28, 5)
    D.pieslice((3, 3+b, 28, 31+b), 180, 360, fill=2); D.pieslice((3, 3+b, 25, 29+b), 180, 360, fill=3); D.ellipse((8, 5+b, 15, 10+b), fill=4)
    for x in range(3, 28, 5): D.ellipse((x, 14+b, x+5, 19+b), fill=3 if x % 2 else 2)
    D.ellipse((13, 0+b, 18, 4+b), fill=10); D.point((15, 1+b), fill=11); eyes(D, 11, 20, 8); D.line((12, 25, 19, 25), fill=9)
    return outline(i)
CR = [(kettik, ['8c4a30', 'c87840', 'f0b468', '5a3a40', '8a5a58', 'e8d0a0', 'ffffff', '1c1424', 'ffd050', 'fff0a0']),
      (vialet, ['5088b0', '88c4dc', 'c8f0f4', 'a06a48', 'b8a0e0', 'e4d8ff', 'ffffff', '1c1424', 'e070a8', 'ffa8cc']),
      (mosker, ['34623c', '549048', '90c460', '9a5a50', 'dca888', 'f4d0b0', 'ffffff', '1c1424', 'f4d06a', 'fff0a0']),
      (tocklaw, ['8a6a28', 'c8a040', 'f0d880', '6a3038', 'b05048', 'e05a50', 'fff8e8', '1c1424', 'ffd050', 'fff0a0']),
      (panefin, ['30508c', '4878c0', '80b8f0', '40406c', 'f0b850', 'e07080', 'ffffff', '1c1424', '60c8a0', 'fff0a0']),
      (bogbell, ['2c5a50', '3c8470', '70c090', '6a5038', '9a7c50', 'c8ac78', 'ffffff', '1c1424', 'e8a0d0', 'ffd8f0'])]
for n, (fn, ramp) in enumerate(CR):
    for f in (0, 1): add('mon', fn(f), 7+n)
    opal.append(['000000', '241c30']+ramp)
def moth(f):        # Umberwick, the lantern moth
    i, D = new(64, 64); w = 6 if f else 0
    for s in (1, -1):
        X = lambda v: 32+s*v
        D.polygon([(X(5), 26), (X(29-w//2), 6+w), (X(30-w), 22+w), (X(22), 35), (X(6), 38)], fill=3)
        D.polygon([(X(8), 27), (X(26-w//2), 11+w), (X(26-w), 21+w), (X(18), 31)], fill=2)
        D.polygon([(X(5), 36), (X(23-w//2), 38), (X(20), 56-w), (X(11), 52)], fill=5); D.polygon([(X(8), 39), (X(19-w//2), 41), (X(17), 51-w)], fill=6)
        cx = X(20-w//2); D.ellipse((cx-5, 15+w, cx+5, 25+w), fill=10); D.ellipse((cx-3, 17+w, cx+3, 23+w), fill=11); D.ellipse((cx-1, 19+w, cx+1, 21+w), fill=9)
        D.line((X(3), 14, X(11), 3+w//2), fill=4, width=2); D.ellipse((X(11)-2, 1+w//2, X(11)+2, 5+w//2), fill=10)
    D.rectangle((24, 28, 40, 51), fill=5); D.rectangle((26, 30, 38, 49), fill=10); D.rectangle((28, 33, 36, 47), fill=11)
    for x in (30, 34): D.line((x, 28, x, 51), fill=5)
    D.rectangle((22, 50, 42, 53), fill=6); D.polygon([(28, 54), (36, 54), (32, 60)], fill=5)
    ball(D, 21, 11, 43, 30); D.polygon([(22, 28), (42, 28), (45, 32), (19, 32)], fill=4)
    for x in (26, 35): D.ellipse((x-1, 17, x+5-1, 24), fill=9); D.rectangle((x+1, 19, x+2, 20), fill=10)
    return outline(i)
for f in (0, 1): add('boss', moth(f), 13)
opal.append(['000000', '1c1428', '54386c', '7c5490', 'b088c0', '3c3048', '6c5878', 'a890b0', 'ffffff', '180c20', 'ff9838', 'ffe890'])
# effects: 1 dark 2-4 brass 5-7 glass 8-10 moss 11 white 12 red 13 shadow 14 gold
i, D = new(16, 16); D.ellipse((3, 3, 12, 12), fill=3); D.ellipse((5, 5, 10, 10), fill=1)
for k in range(8): a = k*math.pi/4; x, y = 7.5+6*math.cos(a), 7.5+6*math.sin(a); D.rectangle((x-1, y-1, x+1, y+1), fill=4)
D.ellipse((6, 6, 9, 9), fill=4); add('bolt', i, 14)
i, D = new(16, 16); D.polygon([(8, 0), (14, 8), (8, 15), (2, 8)], fill=5); D.polygon([(8, 1), (8, 14), (3, 8)], fill=6); D.polygon([(7, 3), (8, 8), (4, 8)], fill=7); add('bolt', i, 14)
i, D = new(16, 16); ball(D, 2, 2, 13, 13, 8)
for x, y in ((1, 5), (12, 2), (4, 13), (13, 11)): D.rectangle((x, y, x+1, y+1), fill=9)
add('bolt', i, 14)
for r in (4, 7):
    i, D = new(16, 16)
    for k in range(8):
        a = k*math.pi/4; D.line((8+(r-3)*math.cos(a), 8+(r-3)*math.sin(a), 8+r*math.cos(a), 8+r*math.sin(a)), fill=11 if k & 1 else 14, width=2)
    if r == 4: D.ellipse((5, 5, 10, 10), fill=11)
    add('hit', i, 14)
i, D = new(16, 16); D.ellipse((1, 5, 14, 11), fill=13); add('shadow', i, 14)
i, D = new(16, 16); D.rounded_rectangle((3, 0, 12, 12), 2, fill=11); D.polygon([(6, 12), (9, 12), (7, 15)], fill=11); D.rectangle((7, 2, 8, 7), fill=12); D.rectangle((7, 9, 8, 10), fill=12); add('alert', outline(i), 14)
i, D = new(16, 16); D.polygon([(8, 1), (12, 8), (8, 14), (4, 8)], fill=14); D.polygon([(8, 4), (10, 8), (8, 12), (6, 8)], fill=11); add('spark', i, 14)
i, D = new(64, 64); D.ellipse((1, 1, 62, 62), outline=12, width=3); D.ellipse((3, 3, 60, 60), outline=14, width=1); add('ring', i, 14)
opal.append(['000000', '3a2430', '9c6030', 'd89040', 'ffd070', '4888c0', '88c8e8', 'e0f8ff', '3c7840', '68b050', 'b0e078', 'ffffff', 'e85a50', '181828', 'ffd050'])
opal.append(['000000']+['ffffff']*15)
assert len(opal) == 16
emit('obj_tiles', obj, 'u32'); print('obj tiles', len(obj)//8); assert len(obj)//8 <= 1024
full = [c15(p[i]) if i < len(p) else 0 for p in opal for i in range(16)]
emit('opal_day', full); emit('opal_night', [c15(dim(p[i])) if i < len(p) and n < 7 else full[n*16+i] for n, p in enumerate(opal) for i in range(16)])
for k, v in names.items(): out.append(f'#define T_{k.upper()} {v}')

# ---------------------------------------------------------------- music
NN = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def tune(s):
    r = []
    for t in s.split():
        if t == '.': r.append(0); continue
        r.append(NN[t[0]]+(1 if '#' in t else 0)-(1 if 'b' in t else 0)+12*(int(t[-1])-2)+1)
    return r
emit('note_reg', [0]+[max(0, round(2048-131072/(440*2**((n+36-69)/12)))) for n in range(72)])
SONGS = [  # lead / bass, one token per step
 (9, 'G4 . B4 D5 . B4 A4 . F#4 . A4 C5 . . B4 . E4 . G4 B4 . D5 C#5 . A4 . . B4 A4 F#4 G4 .',
     'G2 . D3 . G2 . D3 . D3 . A3 . D3 . A3 . E3 . B3 . E3 . B3 . A2 . E3 . D3 . D3 .'),
 (11, 'E4 . . B4 . A4 . . G4 . F#4 . D4 . . . C4 . . G4 . B4 . . A4 . . F#4 D#4 . . .',
     'E2 . B2 . E3 . B2 . D2 . A2 . D3 . A2 . C3 . G3 . C3 . G3 . B2 . F#3 . B2 . . .'),
 (6, 'D5 D5 . A4 . F4 A4 . C5 . Bb4 . G4 . Bb4 C5 D5 . F5 . E5 C5 . A4 Bb4 . A4 G4 E4 . C#5 .',
     'D3 D3 . D3 D3 . D3 A2 G2 G2 . G2 G2 . G2 Bb2 Bb2 Bb2 . Bb2 C3 . C3 C3 G2 . G2 . A2 A2 A2 .')]
for n, (sp, l, b) in enumerate(SONGS):
    l, b = tune(l), tune(b); assert len(l) == len(b) == 32, (n, len(l), len(b)); emit(f'song{n}_l', l, 'u8'); emit(f'song{n}_b', b, 'u8')
out.append('static const u8*const song_l[]={song0_l,song1_l,song2_l};static const u8*const song_b[]={song0_b,song1_b,song2_b};')
out.append('static const u8 song_sp[]={%s};' % ','.join(str(s[0]) for s in SONGS))
for k in ('home', 'guide', 'bench', 'boss'): out.append('#define %s_X %d\n#define %s_Y %d' % (k.upper(), SPOTS[k][0], k.upper(), SPOTS[k][1]))
for k in ('rivals', 'wild'): emit('spot_'+k, [v for p in SPOTS[k] for v in p], 'u8')
open(sys.argv[1], 'w').write('\n'.join(out)+'\n')

if len(sys.argv) > 2:
    P = sys.argv[2]
    pick = lambda e, n: rgb(e if isinstance(e, str) else e[n])
    im = np.zeros((512, 1024, 3), np.uint8)
    for y in range(512):
        for x in range(512):
            e = PAL[cpal[y//16, x//16]][arr[y, x]]
            im[y, x] = pick(e, 0); im[y, x+512] = rgb(e[1] if isinstance(e, tuple) else dusk(e))
    Image.fromarray(im).save(P+'/map.png')
    sh = Image.new('RGB', (1000, 430), (120, 130, 140)); x = y = 4; rowh = 0
    for n, a, p in prev:
        t = Image.new('RGBA', a.shape[::-1]); t.putdata([(*rgb(opal[p][v]), 255) if v else (0, 0, 0, 0) for v in a.flatten()])
        t = t.resize((t.width*3, t.height*3), 0)
        if x+t.width > 996: x = 4; y += rowh+4; rowh = 0
        sh.paste(t, (x, y), t); x += t.width+4; rowh = max(rowh, t.height)
    sh.save(P+'/sprites.png')
