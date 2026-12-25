#!/usr/bin/env python3
"""Plays the whole ROM in mGBA's libretro core using button presses only: title,
starter, wild bouts, all six rungs, the tower, ending, then a reload of the save.
Needs the libretro-mgba package. Usage: playtest.py ROM OUTDIR [player 0-3 ...]"""
import ctypes as C, os, re, struct, subprocess, sys, random
from collections import deque
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
CORE = os.environ.get('MGBA_CORE', '/usr/lib/x86_64-linux-gnu/libretro/mgba_libretro.so')
BTN = dict(B=0, SELECT=2, START=3, UP=4, DOWN=5, LEFT=6, RIGHT=7, A=8, L=10, R=11)
TITLE, PICK, CITY, TALK, FIGHT, MENU, END = range(7)
class Info(C.Structure): _fields_ = [('path', C.c_char_p), ('data', C.c_void_p), ('size', C.c_size_t), ('meta', C.c_char_p)]

class Pad:
    def __init__(s, rom, sram=None):
        L = s.L = C.CDLL(CORE); s.keys = set(); s.img = None; s.n = 0; s.fmt = 0; s.ram = None; s.d = C.create_string_buffer(b'/tmp')
        def env(cmd, data):
            if cmd == 10: s.fmt = C.cast(data, C.POINTER(C.c_int))[0]; return True
            if cmd in (9, 31): C.cast(data, C.POINTER(C.c_char_p))[0] = C.cast(s.d, C.c_char_p); return True
            if cmd & 0xFFFF == 36:        # memory map: remember where work RAM (0x02000000) lives
                d, n = struct.unpack('PI', C.string_at(data, 12))
                for i in range(n):
                    f = struct.unpack('8Q', C.string_at(d+64*i, 64))
                    if f[3] == 0x02000000: s.ram = f[1]
                return True
            return False
        def vid(p, w, h, pitch):
            if p: s.img = (C.string_at(p, pitch*h), w, h, pitch)
        s.cb = [C.CFUNCTYPE(C.c_bool, C.c_uint, C.c_void_p)(env), C.CFUNCTYPE(None, C.c_void_p, C.c_uint, C.c_uint, C.c_size_t)(vid),
                C.CFUNCTYPE(None, C.c_int16, C.c_int16)(lambda a, b: None), C.CFUNCTYPE(C.c_size_t, C.c_void_p, C.c_size_t)(s.audio),
                C.CFUNCTYPE(None)(lambda: None), C.CFUNCTYPE(C.c_int16, C.c_uint, C.c_uint, C.c_uint, C.c_uint)(lambda p, d, i, b: int(p == 0 and b in s.keys))]
        s.peak = 0
        for n, f in zip(('environment', 'video_refresh', 'audio_sample', 'audio_sample_batch', 'input_poll', 'input_state'), s.cb): getattr(L, 'retro_set_'+n)(f)
        L.retro_get_memory_data.restype = C.c_void_p; L.retro_get_memory_size.restype = C.c_size_t; L.retro_load_game.restype = C.c_bool
        L.retro_init(); s.rom = open(rom, 'rb').read(); s.buf = C.create_string_buffer(s.rom, len(s.rom))
        assert L.retro_load_game(C.byref(Info(rom.encode(), C.cast(s.buf, C.c_void_p), len(s.rom), None))), 'ROM refused'
        if sram: C.memmove(L.retro_get_memory_data(0), sram, len(sram))
        s.audio_n = 0; s.run(1); assert s.ram, 'no work RAM'
    def audio(s, p, n):
        s.audio_n = getattr(s, 'audio_n', 0)+1
        if s.audio_n % 50 == 0: s.peak = max(s.peak, max(map(abs, struct.unpack('<%dh' % (n*2), C.string_at(p, n*4))), default=0))
        return n
    def sram(s): return C.string_at(s.L.retro_get_memory_data(0), s.L.retro_get_memory_size(0))
    def run(s, n=1, *k):
        s.keys = {BTN[x] for x in k}
        for _ in range(n): s.L.retro_run(); s.n += 1
    def tap(s, k, gap=6): s.run(3, k); s.run(gap)
    def rd(s, off, f): return struct.unpack('<'+f, C.string_at(s.ram+off, struct.calcsize('<'+f)))
    def shot(s, name):
        b, w, h, p = s.img
        if s.fmt == 1: im = Image.frombuffer('RGBA', (w, h), b, 'raw', 'BGRX', p, 1).convert('RGB')
        else: im = Image.frombuffer('RGB', (w, h), b, 'raw', 'BGR;16', p, 1)
        im.save(name)

def play(rom, outdir, starter):   # player 3 is clumsy: walks at the foe and mashes A
    clumsy = starter == 3
    t = open('build/assets.h').read()
    arr = lambda n: [int(v) for v in re.search(r' %s\[\d+\][^{]*\{([^}]*)\}' % n, t).group(1).replace('\n', '').strip(',').split(',')]
    sol, riv, wsp = arr('solid'), arr('spot_rivals'), arr('spot_wild')
    df = {k: int(v) for k, v in re.findall(r'#define (\w+_[XY]) (\d+)', t)}
    sym = {l.split()[2]: int(l.split()[0], 16) & 0x3FFFF for l in subprocess.check_output(['arm-none-eabi-nm', 'build/game.elf'], text=True).splitlines() if len(l.split()) == 3}
    G, WILD = sym['G'], sym['wild']; p = Pad(rom); rng = random.Random(starter); log = []; seen = set()
    st = lambda: p.rd(G+8, 'iii')
    def save(): v = p.rd(G+28+4, '20B'); return dict(lv=v[:6], cur=v[12], rung=v[13], won=v[14], night=v[15])
    def snap(n):
        if n not in seen: seen.add(n); p.shot(f'{outdir}/{starter}-{n}.png')
    def fight(tag):
        t0 = p.n; mid = 0
        while st()[0] == FIGHT:
            x, y = p.rd(G+56, 'ii'); hp, mx, a, b, r, fl, flt = p.rd(G+56+24, '7h'); X, Y = p.rd(G+112, 'ii'); act, = p.rd(G+112+38, 'h'); ehp, emx = p.rd(G+112+24, 'hh')
            dx, dy = (X-x) >> 8, (Y-y) >> 8; dist = (dx*dx+dy*dy)**.5; boss = p.rd(G+112+48, 'B')[0]; far = 24 if boss else 0; k = []
            danger = None
            for i in range(16):
                sx, sy, vx, vy, life, own = p.rd(G+168+24*i, 'iiiihB')
                if life and own and abs(sx-x) < 60*256 and (x-sx)*vx+(y-sy)*vy > 0: danger = (vx, vy)
            if act == 2 and dist < 70+far: k += ['LEFT' if dx > 0 else 'RIGHT', 'UP' if dy > 0 else 'DOWN']
            elif danger: k += (['UP' if (y >> 8) > 90 else 'DOWN'] if abs(danger[0]) > abs(danger[1]) else ['LEFT' if (x >> 8) > 120 else 'RIGHT'])
            elif a < 6 or r < 6:
                if abs(dx) > 8: k.append('RIGHT' if dx > 0 else 'LEFT')
                if abs(dy) > 8: k.append('DOWN' if dy > 0 else 'UP')
            else: k.append('LEFT' if dx > 0 else 'RIGHT')
            if (p.n//2) % 4 == 0:
                if fl >= 100: k.append('L')
                elif dist < 44+far and not r: k.append('R')
                elif dist < 56+far and not a: k.append('A')
                elif not b: k.append('B')
            if clumsy: k = ['RIGHT' if dx > 0 else 'LEFT'] if abs(dx) > 10 else []; k += (['DOWN' if dy > 0 else 'UP'] if abs(dy) > 10 else []); k += ['A'] if p.n % 14 < 2 else []
            p.run(2, *k)
            if p.n-t0 > 260 and flt or p.n-t0 == 400: snap(tag)
            if ehp > 0 and hp > 0: last = p.n
            assert p.n-t0 < 60*240, 'bout never ended'
        w = p.rd(G+24, 'i')[0] == 1; log.append((tag, 'W' if w else 'L', (last-t0)//60)); return w
    def settle(tag='bout'):       # clear dialogue and any bout until we can walk
        res = None
        for _ in range(4000):
            s = st()[0]
            if s == FIGHT: res = fight(tag)
            elif s == TALK: p.tap('A', 3)
            elif s == END: return 'END'
            elif s == CITY:
                p.run(4)
                if st()[0] == CITY and p.rd(G+8, 'i')[0] == CITY: p.run(26); 
                if st()[0] == CITY: return res
            else: p.tap('A')
        raise SystemExit('stuck in dialogue')
    def route(goal, night):
        block = {(df['GUIDE_X'], df['GUIDE_Y'])} | ({(riv[i*2], riv[i*2+1]) for i in range(6)} if night else set()); _, px, py = st(); s = ((px+8) >> 4, (py+8) >> 4)
        prev = {s: None}; q = deque([s])
        while q:
            c = q.popleft()
            if c == goal: break
            for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (c[0]+a, c[1]+b)
                if 0 <= n[0] < 32 and 0 <= n[1] < 32 and not sol[n[1]*32+n[0]] and (n not in block) and n not in prev: prev[n] = c; q.append(n)
        out = []; c = goal
        while c: out.append(c); c = prev[c]
        return out[::-1]
    def go(x, y, stop=None):
        for cx, cy in route((x, y), save()['night']):
            for _ in range(200):
                s, px, py = st()
                if s != CITY or (stop and stop()): return False
                dx, dy = cx*16-px, cy*16-py
                if not dx and not dy: break
                k = ['RIGHT' if dx > 0 else 'LEFT'] if dx else ['DOWN' if dy > 0 else 'UP']
                p.run(1, *k, *(['B'] if abs(dx or dy) > 3 else []))
            else: raise SystemExit(f'walk stuck at {st()} wanting {cx, cy}')
        return True
    def beside(x, y):              # stand below the target if we can, else beside it
        for a, b, k in ((0, 1, 'UP'), (1, 0, 'LEFT'), (-1, 0, 'RIGHT'), (0, -1, 'DOWN')):
            if not sol[(y+b)*32+x+a]: return x+a, y+b, k
    def bench():
        while not go(df['BENCH_X'], df['BENCH_Y']): settle('wild')
        n = save()['night']; p.run(3, 'UP'); p.run(2); p.tap('A'); settle(); p.run(40); assert save()['night'] != n, 'bench'
    def hunt():
        lost = False
        for i in rng.sample(range(4), 4):
            if go(wsp[i*2], wsp[i*2+1]):
                for _ in range(400):
                    w = p.rd(WILD+i*20, 'iiiiBBBB'); s, px, py = st()
                    if s != CITY: break
                    dx, dy = w[0]-px, w[1]-py; p.run(2, *(['RIGHT' if dx > 0 else 'LEFT'] if abs(dx) > 3 else []), *(['DOWN' if dy > 0 else 'UP'] if abs(dy) > 3 else []))
            if st()[0] != CITY: return settle('wild')
    def choose(foe):               # swap to the partner with the best matchup through the menu
        s = save(); sc = [(-99 if not l else l+(5 if (foe % 3-i % 3) % 3 == 1 else -5 if (foe % 3-i % 3) % 3 == 2 else 0)) for i, l in enumerate(s['lv'])]; best = sc.index(max(sc))
        p.run(4); p.tap('START'); p.run(6); snap('menu')
        for _ in range((best-s['cur']) % 7): p.tap('DOWN')
        p.tap('A'); p.tap('B'); p.run(10); assert save()['cur'] == best and st()[0] == CITY, 'menu'

    p.run(100+starter*37); assert p.rd(G, 'I')[0] == 0x47414D45, 'did not boot'; snap('title')
    p.tap('START'); p.run(60)
    for _ in range(200):
        if st()[0] == PICK: p.run(90); snap('intro')
        if p.rd(G+20, 'i')[0]: break
        p.tap('A')
    p.run(20); snap('pick')
    for _ in range(starter % 3): p.tap('RIGHT')
    p.tap('A'); p.run(20); snap('confirm'); p.tap('A'); p.run(60)
    while st()[0] != CITY and st()[0] != TALK: p.tap('A'); p.run(20)
    settle(); snap('day'); assert max(save()['lv']) == 5
    first = save()['cur']; assert first == starter % 3 and not save()['night'], 'wrong start'
    foes = [3, 5, 0, 1, 2, 4]; hunts = 3
    while save()['rung'] < 6:
        if save()['night']: bench()
        for _ in range(hunts): hunt()
        hunts = 2; bench(); snap('night')
        while save()['rung'] < 6:
            r = save()['rung']; choose(foes[r]); x, y, k = beside(riv[r*2], riv[r*2+1]); assert go(x, y); p.run(3, k); p.run(2); snap(f'rival{r}'); p.tap('A')
            if not settle(f'rung{6-r}'): break
            assert save()['rung'] == r+1
        assert len(log) < 90, log
    for tries in range(12):
        choose(1); go(df['BOSS_X'], df['BOSS_Y']+3); snap('tower')
        while st()[0] == CITY: p.run(2, 'UP')
        if settle('boss') == 'END': break
        if save()['night']: bench()
        hunt(); bench()
    else: raise SystemExit(f'boss never beaten {log}')
    p.run(90); snap('ending'); assert save()['won'] == 1; p.run(100); p.tap('A'); p.run(60); final = save(); assert st()[0] == CITY and not final['night']
    sram = p.sram(); frames, peak = p.n, p.peak; p.L.retro_unload_game(); p.L.retro_deinit()
    q = Pad(rom, sram); q.run(100); q.shot(f'{outdir}/{starter}-continue.png'); q.tap('A'); q.run(80)
    v = q.rd(G+32, '20B'); assert v[14] == 1 and v[:6] == final['lv'] and q.rd(G+8, 'i')[0] == CITY, 'save did not reload'
    assert peak > 500, 'silent'
    return f'player {starter} (starter {first}): PASS {frames//3600} min of play, levels {final["lv"]}, audio peak {peak}\n   ' + ' '.join(f'{a}:{b}{c}s' for a, b, c in log)

if __name__ == '__main__':
    src = open('src/main.c').read()  # dialogue must fit its box: 3 lines of 27
    for q in re.findall(r'"([A-Z][^"]*)"', src):
        ls = q.split('\\n'); assert len(ls) <= 3 and max(map(len, ls)) <= 27, f'text too long: {q}'
    rom, od = sys.argv[1:3]; os.makedirs(od, exist_ok=True); who = [int(a) for a in sys.argv[3:]] or [0, 1, 2, 3]; bad = 0
    with ProcessPoolExecutor(4) as ex:
        for w, f in [(w, ex.submit(play, rom, od, w)) for w in who]:
            try: print(f.result())
            except BaseException as e: bad = 1; print(f'player {w}: FAIL {type(e).__name__} {e}')
    sys.exit(bad)
