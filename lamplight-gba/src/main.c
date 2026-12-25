/* Lamplight Ladder: an original Game Boy Advance game. */
#include <stdint.h>
#include <string.h>
typedef uint8_t u8; typedef uint16_t u16; typedef uint32_t u32;
typedef int8_t s8; typedef int16_t s16;
#include "assets.h"

#define R16(a) (*(volatile u16*)(a))
#define R32(a) (*(volatile u32*)(a))
#define DISPCNT R16(0x4000000)
#define VRAM 0x6000000
#define EW __attribute__((section(".ewram")))
enum { KA=1, KB=2, KSEL=4, KSTART=8, KRIGHT=16, KLEFT=32, KUP=64, KDOWN=128, KR=256, KL=512 };
enum { BRASS, GLASS, MOSS };
enum { SCR_TITLE, SCR_PICK, SCR_CITY, SCR_TALK, SCR_FIGHT, SCR_MENU, SCR_END };
#define NSP 6
#define BOSS 6
#define MAXLV 30

/* ---- state: G sits at the start of EWRAM so the playtest can watch it ---- */
typedef struct { int x, y, kx, ky, dx, dy; s16 hp, max, cd[3], flare, flare_t, act, act_t, hurt, shown; u8 sp, lv, boss, face, hitdone, think, plan, moving; } Fighter;
typedef struct { int x, y, vx, vy; s16 life; u8 owner, kind; } Shot;
typedef struct { u32 magic; u8 lv[NSP], xp[NSP], cur, rung, won, night, x, y, pad[2]; u32 sum; } Save;
EW struct {
  u32 magic, frame; int scr, px, py, near, result; Save s; Fighter f[2]; Shot shot[16]; int foe_kind;
} G;
static u16 keys, hit; static u32 seed = 1;
static u16 oam[512]; static int nspr;
static u16 text[32*32]; static u16 bgmap_scroll[2];
static u8 lines_dirty;
const char save_tag[] __attribute__((used, aligned(4))) = "SRAM_V113";

typedef struct { const char *name, *type_line; u8 type; } Species;
static const char *const type_name[] = { "BRASS", "GLASS", "MOSS" };
static const Species SP[7] = {
  { "KETTIK", "A KETTLE THAT GREW LEGS.", BRASS }, { "VIALET", "FIZZES WHEN IT IS HAPPY.", GLASS }, { "MOSKER", "NAPS UNTIL IT SPROUTS.", MOSS },
  { "TOCKLAW", "ALWAYS FOUR MINUTES LATE.", BRASS }, { "PANEFIN", "A WINDOW THAT CAN FLY.", GLASS }, { "BOGBELL", "RINGS BEFORE THE RAIN.", MOSS },
  { "UMBERWICK", "", GLASS } };
typedef struct { const char *name; u8 sp, lv; const char *hi, *bye; } Rival;
static const Rival RV[6] = {
  { "PIP", 3, 5, "FIRST NIGHT ON THE LADDER?\nMINE TOO! LET'S GO!", "WOW. OK. ODILE IS NEXT,\nBY THE PARK EAST OF THE\nCLOCK TOWER." },
  { "ODILE", 5, 7, "THE PARK IS QUIET AT NIGHT.\nI LIKE IT THAT WAY.", "HMPH. BRAM WAITS BY THE\nCANAL. HE TALKS A LOT." },
  { "BRAM", 0, 9, "I FIXED EVERY LAMP ON THIS\nCANAL. TWICE!", "GOOD SHOW! CROSS SOUTH AND\nLOOK FOR SENNA'S LAMP." },
  { "SENNA", 1, 11, "HOLD STILL. I WANT TO SEE\nHOW YOUR LIGHT MOVES.", "BRIGHT. TOBIN IS IN THE\nSOUTHWEST GARDEN." },
  { "TOBIN", 2, 13, "SHH. THE FLOWERS ARE\nLISTENING.", "THEY LIKE YOU. HOLLIS HOLDS\nRUNG ONE, FAR SOUTHEAST." },
  { "HOLLIS", 4, 15, "TWELVE YEARS ON THE TOP\nRUNG. SHOW ME WHY I SHOULD\nSTEP DOWN.", "THE LADDER IS YOURS. BUT\nTHE CLOCK TOWER HAS GONE\nDARK. SOMETHING IS IN IT." } };

/* ---- small helpers ---- */
static int rnd(int n) { seed = seed*1664525+1013904223; return (int)((seed >> 16) % (u32)n); }
static int iabs(int v) { return v < 0 ? -v : v; }
static int clamp(int v, int a, int b) { return v < a ? a : v > b ? b : v; }
static u32 isqrt(u32 v) { u32 r = 0, b = 1u << 30; while (b > v) b >>= 2; while (b) { if (v >= r+b) { v -= r+b; r = (r >> 1)+b; } else r >>= 1; b >>= 2; } return r; }
static void cp16(u32 dst, const void *src, u32 bytes) { volatile u16 *d = (volatile u16*)dst; const u16 *s = src; for (bytes >>= 1; bytes; bytes--) *d++ = *s++; }

/* ---- interrupts and sound ---- */
__attribute__((section(".iwram"), target("arm"), noinline)) static void isr(void) {
  u16 f = R16(0x4000202); R16(0x4000202) = f; R16(0x3007FF8) |= f;
}
static int song = -1, song_t, song_i, duck;
static void play(int n) { if (n != song) { song = n; song_t = song_i = 0; } }
static void music(void) {
  if (duck) duck--;
  if (song < 0) return;
  if (song_t-- > 0) return;
  song_t = song_sp[song]-1;
  int a = song_l[song][song_i], b = song_b[song][song_i];
  if (a) { R16(0x4000060) = 8; R16(0x4000062) = 0x6480; R16(0x4000064) = 0x8000 | note_reg[a]; }
  if (b && !duck) { R16(0x4000068) = 0x5340; R16(0x400006C) = 0x8000 | note_reg[b]; }
  song_i = (song_i+1) & 31;
}
static void blip(int note, int env) { R16(0x4000068) = env; R16(0x400006C) = 0x8000 | note_reg[note]; duck = 10; }
static void thud(int env, int freq) { R16(0x4000078) = env; R16(0x400007C) = 0x8000 | freq; }
static void sfx_ok(void) { blip(48, 0x9180); }
static void sfx_hit(void) { thud(0xA100, 0x43); }

/* ---- sprites and text ---- */
/* size: 0=8 1=16 2=32 3=64 square, 4=16x32 */
static void spr(int x, int y, int tile, int pal, int size, int flip, int prio) {
  static const u8 wd[] = { 8, 16, 32, 64, 16 }, ht[] = { 8, 16, 32, 64, 32 };
  if (nspr >= 128 || x <= -wd[size] || x >= 240 || y <= -ht[size] || y >= 160) return;
  u16 *o = oam+nspr++*4;
  o[0] = (y & 255) | (size == 4 ? 0x8000 : 0);
  o[1] = (x & 511) | (flip ? 0x1000 : 0) | (size == 4 ? 2 : size) << 14;
  o[2] = tile | prio << 10 | pal << 12;
}
static void ring(int cx, int cy, int r) { /* 64px ring scaled through affine matrix 0 */
  if (nspr >= 128 || r < 6) return;
  u16 *o = oam+nspr++*4; int s = 31*256/r;
  o[0] = ((cy-64) & 255) | 0x300; o[1] = ((cx-64) & 511) | 0xC000; o[2] = T_RING | 2 << 10 | 14 << 12;
  oam[3] = s; oam[7] = 0; oam[11] = 0; oam[15] = s;
}
#define CELL(x, y) text[(y)*32+(x)]
static void cls(void) { memset(text, 0, sizeof text); lines_dirty = 1; }
static int len(const char *s) { int n = 0; while (s[n]) n++; return n; }
static void put(int x, int y, const char *s, int box) { /* box: 0 see-through, 1 on a panel, 2 gold see-through */
  for (; *s; s++, x++) if (x >= 0 && x < 30) CELL(x, y) = (*s-32+(box == 1 ? 64 : 0)) | (box == 2 ? 14 : 15) << 12;
  lines_dirty = 1;
}
static void center(int y, const char *s, int box) { put((30-len(s))/2, y, s, box); }
static void num(int x, int y, int v, int box) { char b[8]; int i = 7; b[7] = 0; do b[--i] = '0'+v%10; while (v /= 10); put(x, y, b+i, box); }
static void panel(int x, int y, int w, int h) {
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++)
    CELL(x+i, y+j) = (164+(j == 0 ? 0 : j == h-1 ? 6 : 3)+(i == 0 ? 0 : i == w-1 ? 2 : 1)) | 15 << 12;
  lines_dirty = 1;
}
static void bar(int x, int y, int w, int v, int max, int col) {
  int p = v <= 0 ? 0 : v*w*8/max; if (v > 0 && !p) p = 1;
  for (int i = 0; i < w; i++) CELL(x+i, y) = (128+col*9+clamp(p-i*8, 0, 8)) | 15 << 12;
  lines_dirty = 1;
}

/* ---- frame ---- */
static void frame(void) {
  for (int i = nspr; i < 128; i++) oam[i*4] = 0x200;
  __asm__ volatile("mov r0,#1\nmov r1,#1\nswi 5" ::: "r0", "r1", "r2", "r3");
  cp16(0x7000000, oam, 1024); nspr = 0;
  R16(0x4000014) = bgmap_scroll[0]; R16(0x4000016) = bgmap_scroll[1];
  if (lines_dirty) { cp16(VRAM+0xF800, text, 64*20); lines_dirty = 0; }
  music(); G.frame++;
  u16 k = ~R16(0x4000130) & 0x3FF; hit = k & ~keys; keys = k;
}
static void fade(int in) { R16(0x4000050) = 0xFF; for (int i = 0; i <= 16; i += 2) { R16(0x4000054) = in ? 16-i : i; nspr = 0; frame(); } }
static void palettes(int night) { cp16(0x5000000, night ? pal_night : pal_day, 512); cp16(0x5000200, night ? opal_night : opal_day, 512); }
static void view_city(void) { cp16(VRAM+0xC000, city_map, 8192); R16(0x400000A) = 3 << 14 | 24 << 8 | 3; }
static void view_arena(void) { cp16(VRAM+0xF000, arena_map, 2048); R16(0x400000A) = 30 << 8 | 3; bgmap_scroll[0] = bgmap_scroll[1] = 0; }

/* ---- save ---- */
#define SRAM ((volatile u8*)0xE000000)
static u32 sum(const Save *s) { u32 h = 0x51A7; const u8 *p = (const u8*)s; for (u32 i = 0; i < __builtin_offsetof(Save, sum); i++) h = h*33+p[i]; return h; }
static void save(void) {
  G.s.magic = 0x4C4C4144; G.s.x = (G.px+8) >> 4; G.s.y = (G.py+8) >> 4; G.s.sum = sum(&G.s);
  for (u32 i = 0; i < sizeof(Save); i++) SRAM[i] = ((u8*)&G.s)[i];
}
static int load(void) {
  Save t; for (u32 i = 0; i < sizeof t; i++) ((u8*)&t)[i] = SRAM[i];
  if (t.magic != 0x4C4C4144 || t.sum != sum(&t) || t.cur >= NSP || !t.lv[t.cur] || t.rung > 6 || t.x > 31 || t.y > 31 || solid[t.y*32+t.x]) return 0;
  G.s = t; return 1;
}

/* ---- city ---- */
#define MAREN 6
typedef struct { int x, y, tx, ty; u8 sp, lv, wait, on; } Wild;
EW Wild wild[4]; static int face, step, grace;
static const u8 face_row[] = { 0, 1, 2, 2 }; /* down up right left */

static void spawn(void) {
  for (int i = 0; i < 4; i++) {
    Wild *w = wild+i; w->on = !G.s.night; w->x = w->tx = spot_wild[i*2]*16; w->y = w->ty = spot_wild[i*2+1]*16;
    w->sp = (i+(int)G.s.rung+rnd(3)) % NSP; w->wait = 30;
    if (i == 0) for (int k = 0; k < NSP; k++) if (!G.s.lv[k]) { w->sp = k; if (rnd(2)) break; } /* always someone new to meet */
    w->lv = clamp(3+G.s.rung*2+rnd(2), 2, MAXLV);
  }
}
static int npc_at(int i, int *x, int *y) {
  if (i == MAREN) { *x = GUIDE_X*16; *y = GUIDE_Y*16; return 1; }
  *x = spot_rivals[i*2]*16; *y = spot_rivals[i*2+1]*16; return G.s.night;
}
static int boss_here(void) { return G.s.night && G.s.rung == 6 && !G.s.won; }
static int blocked(int x, int y) { /* feet box 10x8 */
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) if (solid[((y+7+j*8) >> 4)*32+((x+3+i*9) >> 4)]) return 1;
  for (int i = 0; i <= MAREN; i++) { int a, b; if (npc_at(i, &a, &b) && iabs(a-x) < 11 && iabs(b-y) < 9) return 1; }
  return 0;
}
static void draw_city(void) {
  int cx = clamp(G.px-112, 0, 272), cy = clamp(G.py-76, 0, 352); bgmap_scroll[0] = cx; bgmap_scroll[1] = cy;
  struct { int x, y; s16 tile; u8 pal, size, flip; } e[16], t; int n = 0;
#define ADD(X, Y, T, P, S, F) do { e[n].x = X; e[n].y = Y; e[n].tile = T; e[n].pal = P; e[n].size = S; e[n].flip = F; n++; } while (0)
  static const u8 walk[] = { 0, 1, 0, 2 };
  ADD(G.px, G.py, T_PERSON+(face_row[face]*3+walk[(step >> 3) & 3])*8, 0, 4, face == 3);
  for (int i = 0; i <= MAREN; i++) { int x, y; if (npc_at(i, &x, &y)) {
    int dx = G.px-x, dy = G.py-y, f = iabs(dx)+iabs(dy) > 40 ? 0 : iabs(dx) > iabs(dy) ? (dx > 0 ? 2 : 3) : dy > 0 ? 0 : 1;
    ADD(x, y, T_PERSON+face_row[f]*24, i == MAREN ? 6 : i, 4, f == 3);
    if (i == G.s.rung && i < 6) spr(x-cx, y-cy-34+((G.frame >> 4) & 1), T_ALERT, 14, 1, 0, 1); } }
  for (int i = 0; i < 4; i++) if (wild[i].on) ADD(wild[i].x, wild[i].y, T_MON+(wild[i].sp*2+((G.frame >> 4) & 1))*16, 7+wild[i].sp, 2, wild[i].tx < wild[i].x);
  if (boss_here()) ADD(BOSS_X*16-8, BOSS_Y*16-16, T_BOSS+((G.frame >> 4) & 1)*64, 13, 3, 0);
  for (int i = 1; i < n; i++) { t = e[i]; int j = i; while (j && e[j-1].y < t.y) { e[j] = e[j-1]; j--; } e[j] = t; }
  for (int i = 0; i < n; i++) spr(e[i].x-cx-(e[i].size == 2 ? 8 : e[i].size == 3 ? 24 : 0), e[i].y-cy-(e[i].size == 3 ? 32 : 16), e[i].tile, e[i].pal, e[i].size, e[i].flip, 2);
  for (int i = 0; i < n; i++) if (e[i].size != 3) spr(e[i].x-cx, e[i].y-cy+7, T_SHADOW, 14, 1, 0, 2);
}
static void backdrop(void) { if (G.scr == SCR_TALK) draw_city(); }

/* ---- dialogue ---- */
static void say(const char *who, const char *s) {
  int old = G.scr; if (old == SCR_CITY) G.scr = SCR_TALK;
  panel(0, 12, 30, 8); if (who) { panel(1, 10, len(who)+2, 3); put(2, 11, who, 1); }
  int x = 2, y = 14; char c[2] = { 0, 0 };
  for (; *s; s++) {
    if (*s == '\n') { x = 2; y += 2; continue; }
    c[0] = *s; put(x++, y, c, 1);
    if (!(keys & KB) || (x & 3) == 0) { if (x & 1) blip(40, 0x3180); backdrop(); frame(); }
  }
  do { put(28, 18, (G.frame & 16) ? ">" : " ", 1); backdrop(); frame(); } while (!(hit & (KA|KB)));
  sfx_ok(); cls(); G.scr = old;
}
static int ask(const char *s) {
  int old = G.scr, c = 0; if (old == SCR_CITY) G.scr = SCR_TALK;
  panel(0, 12, 30, 8); int x = 2, y = 14; char b[2] = { 0, 0 };
  for (; *s; s++) { if (*s == '\n') { x = 2; y += 2; } else { b[0] = *s; put(x++, y, b, 1); } }
  panel(22, 7, 8, 5); put(25, 8, "YES", 1); put(25, 10, "NO", 1);
  do { put(23, 8, c ? " " : ">", 1); put(23, 10, c ? ">" : " ", 1); if (hit & (KUP|KDOWN)) { c ^= 1; sfx_ok(); } if (hit & KB) { c = 1; break; } backdrop(); frame(); } while (!(hit & KA));
  sfx_ok(); cls(); G.scr = old; backdrop(); frame(); return !c;
}

/* ---- battle ---- */
enum { ACT_NONE, ACT_STRIKE, ACT_BURST, ACT_RADIAL };
static const s16 CD[3] = { 32, 70, 190 };
static struct { int x, y; s16 t; u8 kind; } fx[12];
static void add_fx(int x, int y, int kind) { for (int i = 0; i < 12; i++) if (!fx[i].t) { fx[i].x = x; fx[i].y = y; fx[i].t = 14; fx[i].kind = kind; return; } }
static int edge(int a, int b) { int d = (b-a+3)%3; return d == 1 ? 3 : d == 2 ? 1 : 2; } /* brass>glass>moss>brass, in halves */
static void aim(int dx, int dy, int speed, int *vx, int *vy) { int d = isqrt((dx >> 4)*(dx >> 4)+(dy >> 4)*(dy >> 4)); if (!d) { d = 1; dx = 16; } *vx = (dx >> 4)*speed/d; *vy = (dy >> 4)*speed/d; }
static int dist(const Fighter *a, const Fighter *b) { int x = (a->x-b->x) >> 8, y = (a->y-b->y) >> 8; return isqrt(x*x+y*y); }
static void setup(Fighter *f, int sp, int lv) {
  memset(f, 0, sizeof *f); f->sp = sp; f->lv = lv; f->boss = sp == BOSS; f->max = 80+lv*10; if (f->boss) f->max = f->max*2;
  f->hp = f->shown = f->max; f->y = 90 << 8;
}
static void damage(Fighter *a, Fighter *b, int base, int vx, int vy) {
  if (b->hurt || b->hp <= 0) return;
  int d = base*(20+a->lv*2)*edge(SP[a->sp].type, SP[b->sp].type)/60; if (a->flare_t) d = d*3/2;
  if (d < 1) d = 1;
  b->hp -= d; if (b->hp < 0) b->hp = 0;
  b->hurt = 16; if (!b->boss) { b->kx = vx; b->ky = vy; }
  if (!a->flare_t) a->flare = clamp(a->flare+16, 0, 100);
  b->flare = b->flare_t ? b->flare : clamp(b->flare+8, 0, 100);
  add_fx(b->x >> 8, (b->y >> 8)-10, 0); sfx_hit();
}
static void shoot(int owner, int vx, int vy) {
  for (int i = 0; i < 16; i++) if (!G.shot[i].life) { Shot *s = G.shot+i; Fighter *f = G.f+owner; s->x = f->x; s->y = f->y-(8 << 8); s->vx = vx; s->vy = vy; s->life = 100; s->owner = owner; s->kind = SP[f->sp].type; return; }
}
static void do_act(int me, int act) { /* 0 strike 1 bolt 2 burst 3 flare 4 radial */
  Fighter *f = G.f+me, *o = G.f+!me;
  if (f->act) return;
  if (act == 3) { if (f->flare >= 100 && !f->flare_t) { f->flare_t = 480; f->flare = 0; add_fx(f->x >> 8, (f->y >> 8)-8, 1); blip(55, 0xA7C0); thud(0xC400, 0x24); } return; }
  if (act == 4) { f->act = ACT_RADIAL; f->act_t = 40; return; }
  if (f->cd[act]) return;
  f->cd[act] = f->flare_t ? CD[act]*2/3 : CD[act];
  if (act == 0) { f->act = ACT_STRIKE; f->act_t = 14; f->hitdone = 0; aim(o->x-f->x, o->y-f->y, 760, &f->dx, &f->dy); thud(0x6100, 0x21); }
  if (act == 1) { int vx, vy; aim(o->x-f->x, o->y-f->y, me ? 480 : 620, &vx, &vy); shoot(me, vx, vy); blip(44, 0x8240); }
  if (act == 2) { f->act = ACT_BURST; f->act_t = 34; blip(30, 0x74C0); }
}
static void step_fighter(int me, int mx, int my) {
  Fighter *f = G.f+me, *o = G.f+!me; int rad = (f->boss ? 24 : 12)+(o->boss ? 24 : 12);
  for (int i = 0; i < 3; i++) if (f->cd[i]) f->cd[i]--;
  if (f->hurt) f->hurt--;
  if (f->flare_t) f->flare_t--;
  if (f->shown > f->hp) f->shown--;
  int sp = f->flare_t ? 400 : 320; if (f->boss) sp = 200; else if (me) sp -= 70;
  if (mx && my) sp = sp*181/256;
  f->moving = mx || my;
  if (f->act == ACT_STRIKE) {
    f->x += f->dx; f->y += f->dy;
    if (!f->hitdone && dist(f, o) < rad+2) { f->hitdone = 1; damage(f, o, 10, f->dx, f->dy); }
  } else if (f->act == ACT_NONE) { f->x += mx*sp; f->y += my*sp; }
  if (f->act && --f->act_t <= 0) {
    if (f->act == ACT_BURST) { for (int i = 0; i < 6; i++) { static const s8 bx[] = { 36, 18, -18, -36, -18, 18 }, by[] = { 0, 28, 28, 0, -28, -28 }; add_fx((f->x >> 8)+bx[i], (f->y >> 8)+by[i]-6, 1); }
      thud(0xB300, 0x45); if (dist(f, o) < 46+(o->boss ? 16 : 6)) { int vx, vy; aim(o->x-f->x, o->y-f->y, 900, &vx, &vy); damage(f, o, 18, vx, vy); } }
    if (f->act == ACT_RADIAL) { static const s16 c[] = { 380, 269, 0, -269, -380, -269, 0, 269 }; for (int i = 0; i < 8; i++) shoot(me, c[i], c[(i+6) & 7]); thud(0x9200, 0x33); }
    f->act = ACT_NONE;
  }
  f->x += f->kx; f->y += f->ky; f->kx = f->kx*13/16; f->ky = f->ky*13/16;
  int m = f->boss ? 30 : 16;
  f->x = clamp(f->x, (6+m) << 8, (234-m) << 8); f->y = clamp(f->y, (f->boss ? 66 : 50) << 8, 128 << 8);
  if (f->act != ACT_STRIKE) f->face = o->x < f->x;
}
static void think(int *mx, int *my) { /* opponent brain: approach, circle, back off, then pick a move */
  Fighter *f = G.f+1, *o = G.f; int d = dist(f, o), skill = f->boss ? 6 : G.foe_kind < 6 ? G.foe_kind : 0;
  if (!f->think) {
    f->think = 40-skill*3+rnd(24); f->plan = rnd(4);
    int r = rnd(10);
    if (f->flare >= 100) do_act(1, 3);
    else if (f->boss && f->hp*2 < f->max && r < 4) do_act(1, 4);
    else if (d < 56 && r < 3+skill/2) do_act(1, 2);
    else if (d < 70 && r < 7) do_act(1, 0);
    else if (r < 6+skill/2) do_act(1, 1);
  } else f->think--;
  int sx = o->x > f->x ? 1 : -1, sy = o->y > f->y ? 1 : -1;
  if (iabs(o->x-f->x) < 1024) sx = 0;
  if (iabs(o->y-f->y) < 1024) sy = 0;
  *mx = *my = 0;
  if (o->act == ACT_BURST && d < 60 && skill > 1) { *mx = sx ? -sx : 1; *my = -sy; return; }
  if (f->plan == 0 || d > 110) { *mx = sx; *my = sy; }
  else if (f->plan == 1) { *my = (f->y >> 8) > 90 ? -1 : 1; if (f->think & 32) *my = -*my; }
  else if (f->plan == 2 && d < 80) { *mx = -sx; *my = (f->think & 16) ? 1 : -1; }
  else if (f->plan == 3 && d > 46) *mx = sx;
}
static void draw_battle(void) {
  for (int i = 0; i < 12; i++) if (fx[i].t) { fx[i].t--; spr(fx[i].x-8, fx[i].y-8, T_HIT+(fx[i].t < 7 ? 4 : 0), 14, 1, 0, 1); }
  for (int i = 0; i < 16; i++) if (G.shot[i].life) spr((G.shot[i].x >> 8)-8, (G.shot[i].y >> 8)-8, T_BOLT+G.shot[i].kind*4, 14, 1, (G.frame >> 2) & 1, 2);
  int first = G.f[0].y < G.f[1].y;
  for (int q = 0; q < 2; q++) {
    Fighter *f = G.f+(q ? !first : first); int x = f->x >> 8, y = f->y >> 8, an = (G.frame >> (f->moving ? 3 : 4)) & 1;
    if (f->hp <= 0 && (G.frame & 2)) continue;
    int white = (f->hurt > 11) || (f->act == ACT_RADIAL && (G.frame & 4));
    if (f->flare_t) for (int i = 0; i < 3; i++) { int p = (G.frame+i*11) % 33; spr(x-8+((i*13+(int)(G.frame/33)*7) % 25)-12, y-p+4, T_SPARK, 14, 1, 0, 2); }
    if (f->boss) spr(x-32, y-48, T_BOSS+an*64, white ? 15 : 13, 3, 0, 2);
    else spr(x-16, y-24-(f->act == ACT_BURST ? (G.frame & 1) : 0), T_MON+(f->sp*2+an)*16, white ? 15 : 7+f->sp, 2, f->face, 2);
  }
  for (int i = 0; i < 2; i++) { Fighter *f = G.f+i; int x = f->x >> 8, y = f->y >> 8;
    if (f->act == ACT_BURST) ring(x, y-6, 48-f->act_t); 
    if (!f->boss) spr(x-8, y-2, T_SHADOW, 14, 1, 0, 2); else { spr(x-16, y+4, T_SHADOW, 14, 1, 0, 2); spr(x, y+4, T_SHADOW, 14, 1, 0, 2); } }
  bar(1, 1, 11, G.f[0].shown, G.f[0].max, G.f[0].hp*4 < G.f[0].max ? 2 : G.f[0].hp*2 < G.f[0].max ? 1 : 0);
  bar(18, 1, 11, G.f[1].shown, G.f[1].max, G.f[1].hp*4 < G.f[1].max ? 2 : G.f[1].hp*2 < G.f[1].max ? 1 : 0);
  for (int i = 0; i < 3; i++) { int c = G.f[0].flare_t ? CD[i]*2/3 : CD[i]; bar(1+i*7, 19, 6, c-G.f[0].cd[i], c, 3); }
  bar(22, 19, 7, G.f[0].flare_t ? G.f[0].flare_t : G.f[0].flare, G.f[0].flare_t ? 480 : 100, G.f[0].flare_t ? 2 : 1);
}
static void idle(int n) { while (n--) { draw_battle(); frame(); } }
/* foe_kind: 0-5 rival, 6 tower, 7 wild. Returns 1 on a win. */
static int battle(int sp, int lv, int foe) {
  Save *s = &G.s; int win; G.foe_kind = foe;
  blip(50, 0xA2C0); fade(0); cls(); play(2); view_arena(); G.scr = SCR_FIGHT;
  memset(G.shot, 0, sizeof G.shot); memset(fx, 0, sizeof fx);
  setup(G.f, s->cur, s->lv[s->cur]); setup(G.f+1, sp, lv); G.f[0].x = 60 << 8; G.f[1].x = 176 << 8; G.f[1].face = 1; G.f[1].think = 50;
  for (int i = 0; i < 2; i++) { int x = i ? 18 : 1; put(x-G.f[i].boss, 0, SP[G.f[i].sp].name, 0); put(x+9, 0, "L", 2); num(x+10, 0, G.f[i].lv, 2); put(x, 2, type_name[SP[G.f[i].sp].type], 2); }
  put(1, 18, "A HIT", 0); put(8, 18, "B BOLT", 0); put(15, 18, "R RING", 0); put(22, 18, "L FLARE", 0);
  draw_battle(); fade(1);
  { int e = edge(SP[G.f[0].sp].type, SP[sp].type); center(8, e == 3 ? "YOUR TYPE HAS THE EDGE!" : e == 1 ? "THEIR TYPE HAS THE EDGE!" : "READY...", 2); }
  idle(60); center(8, "                            ", 0);
  while (G.f[0].hp > 0 && G.f[1].hp > 0) {
    int mx = !!(keys & KRIGHT)-!!(keys & KLEFT), my = !!(keys & KDOWN)-!!(keys & KUP), ex, ey;
    if (hit & KSTART) { center(8, "PAUSED", 2); do { draw_battle(); frame(); } while (!(hit & KSTART)); center(8, "      ", 0); }
    if (hit & KA) do_act(0, 0); else if (hit & KB) do_act(0, 1); else if (hit & KR) do_act(0, 2); else if (hit & KL) do_act(0, 3);
    think(&ex, &ey); step_fighter(0, mx, my); step_fighter(1, ex, ey);
    for (int i = 0; i < 16; i++) { Shot *b = G.shot+i; if (!b->life) continue;
      b->life--; b->x += b->vx; b->y += b->vy; Fighter *t = G.f+!b->owner; int r = t->boss ? 24 : 11;
      if (iabs(b->x-t->x) < r << 8 && iabs(b->y-(t->y-(t->boss ? 14 << 8 : 8 << 8))) < r << 8) { damage(G.f+b->owner, t, 8, b->vx, b->vy); b->life = 0; }
      if (b->x < 0 || b->x > 240 << 8 || b->y < 28 << 8 || b->y > 140 << 8) b->life = 0; }
    if (G.f[0].flare >= 100 && !G.f[0].flare_t) put(22, 18, "L FLARE", (G.frame & 8) ? 2 : 0);
    draw_battle(); frame();
  }
  win = G.f[0].hp > 0; song = -1; thud(0xF500, 0x56); idle(50);
  if (win) {
    static const u8 jig[] = { 44, 48, 51, 56 }; for (int i = 0; i < 4; i++) { blip(jig[i], 0xA280); idle(8); }
    int c = s->cur, up = clamp((lv-s->lv[c])/2+1, 0, 3); s->xp[c] += up ? 0 : 1; if (s->xp[c] >= 2) { s->xp[c] = 0; up = 1; }
    if (s->lv[c]+up > MAXLV) up = MAXLV-s->lv[c];
    s->lv[c] += up; center(8, "YOU WIN!", 2);
    if (up) { put(8, 10, "LEVEL UP! NOW", 0); num(22, 10, s->lv[c], 0); }
  } else center(8, "YOUR LIGHT WENT OUT...", 2);
  idle(100); fade(0); cls(); G.result = win ? 1 : 2; nspr = 0;
  if (!win) { G.px = HOME_X*16; G.py = HOME_Y*16; face = 2; }
  view_city(); play(s->night); G.scr = SCR_CITY; grace = 90; draw_city(); fade(1); return win;
}

/* ---- screens ---- */
static void menu(void) {
  int c = G.s.cur; G.scr = SCR_MENU;
  for (;;) {
    cls(); panel(0, 0, 30, 20); put(2, 1, "YOUR GLIMS", 1);
    if (G.s.won) put(14, 1, "LADDER: MASTER", 1); else { put(16, 1, "NEXT RUNG", 1); if (G.s.rung < 6) num(26, 1, 6-G.s.rung, 1); else put(26, 1, "TOP", 1); }
    for (int i = 0; i < NSP; i++) { int y = 3+i*2; if (c == i) put(1, y, ">", 1);
      if (G.s.lv[i]) { put(3, y, SP[i].name, 1); put(11, y, "L", 1); num(12, y, G.s.lv[i], 1); if (G.s.cur == i) put(15, y, "*", 1); } else put(3, y, "- - -", 1); }
    if (c == NSP) put(1, 15, ">", 1);
    put(3, 15, "SAVE GAME", 1);
    if (c < NSP && G.s.lv[c]) { put(20, 9, type_name[SP[c].type], 1); put(2, 17, SP[c].type_line, 1); }
    else put(2, 17, "BRASS>GLASS>MOSS>BRASS", 1);
    put(14, 15, "A PICK B BACK", 1);
    do { if (c < NSP && G.s.lv[c]) spr(164, 34, T_MON+(c*2+((G.frame >> 4) & 1))*16, 7+c, 2, 0, 0); frame(); } while (!hit);
    if (hit & (KB|KSTART)) break;
    if (hit & KUP) { c = (c+NSP) % (NSP+1); sfx_ok(); }
    if (hit & KDOWN) { c = (c+1) % (NSP+1); sfx_ok(); }
    if (hit & KA) { if (c == NSP) { save(); put(14, 15, "SAVED!       ", 1); sfx_ok(); for (int i = 0; i < 40; i++) frame(); } else if (G.s.lv[c]) { G.s.cur = c; sfx_ok(); } else thud(0x6100, 0x57); }
  }
  cls(); G.scr = SCR_CITY; draw_city(); frame();
}
static int title(void) {
  int has = load(), c = 0; G.scr = SCR_TITLE; palettes(1); view_city(); play(1); cls();
  for (int j = 0; j < 7; j++) for (int i = 0; i < 18; i++) CELL(6+i, 1+j) = (LOGO_TILE+j*18+i) | 15 << 12;
  panel(4, 13, 22, 7); center(18, "AN ORIGINAL GBA GAME", 1);
  int t = 0; R16(0x4000050) = 0xFF;
  for (;; t++) {
    R16(0x4000054) = t < 32 ? 16-t/2 : 0;
    bgmap_scroll[0] = 128+(iabs((t/3) % 200-100)); bgmap_scroll[1] = 40;
    for (int i = 0; i < 3; i++) spr(62+i*42, 70+(((G.frame >> 4)+i) & 1), T_MON+(i*2+((G.frame >> 4) & 1))*16, 7+i, 2, 0, 1);
    if (has) { put(10, 14, c ? "  CONTINUE" : "> CONTINUE", 1); put(10, 16, c ? "> NEW GAME" : "  NEW GAME", 1); if (hit & (KUP|KDOWN)) { c ^= 1; sfx_ok(); } }
    else put(9, 15, (G.frame & 32) ? "PRESS START" : "           ", 1);
    if (hit & (KSTART|KA)) break;
    frame();
  }
  seed ^= G.frame*2654435761u; sfx_ok(); fade(0); cls(); return has && !c;
}
static void pick(void) {
  int c = 0; memset(&G.s, 0, sizeof G.s); G.scr = SCR_PICK; palettes(0); view_arena(); fade(1);
  say("MAREN", "WELCOME TO CANDLEWICK QUAY.\nI'M MAREN, THE LAMP KEEPER.");
  say("MAREN", "OUR CREATURES ARE CALLED\nGLIMS. ONE OF THESE THREE\nWANTS TO WALK WITH YOU.");
  for (;;) {
    G.near = 1; cls(); center(1, "CHOOSE YOUR GLIM", 2); panel(0, 14, 30, 6);
    put(2, 15, SP[c].name, 1); put(20, 15, type_name[SP[c].type], 1); put(2, 17, SP[c].type_line, 1);
    do { for (int i = 0; i < 3; i++) { int up = c == i ? 6 : 0; spr(40+i*64, 66-up, T_MON+(i*2+(up ? (G.frame >> 4) & 1 : 0))*16, 7+i, 2, 0, 1); if (up) spr(48+i*64, 42+((G.frame >> 3) & 1), T_SPARK, 14, 1, 0, 1); } frame(); } while (!hit);
    if (hit & KRIGHT) { c = (c+1) % 3; sfx_ok(); }
    if (hit & KLEFT) { c = (c+2) % 3; sfx_ok(); }
    if (hit & KA) { static const char *const q[] = { "WALK WITH KETTIK?", "WALK WITH VIALET?", "WALK WITH MOSKER?" }; cls(); if (ask(q[c])) break; frame(); }
  }
  G.near = 0; G.s.lv[c] = 5; G.s.cur = c; G.px = HOME_X*16; G.py = HOME_Y*16; face = 2; fade(0); cls();
}
static void ending(void) {
  G.scr = SCR_END; fade(0); cls(); palettes(0); play(0); view_city(); bgmap_scroll[0] = 136; bgmap_scroll[1] = 30;
  panel(1, 0, 28, 7); panel(1, 16, 28, 4); center(2, "THE TOWER IS LIT AGAIN.", 1); center(4, "YOU KEEP THE TOP RUNG.", 1); center(17, "THANK YOU FOR PLAYING!", 1);
  G.s.won = 1; G.s.night = 0; G.px = HOME_X*16; G.py = HOME_Y*16; save(); fade(1);
  for (int t = 0; t < 120 || !(hit & (KA|KSTART)); t++) { for (int i = 0; i < NSP; i++) if (G.s.lv[i]) spr(8+i*38, 100-(((G.frame+i*9) >> 3 & 3) == 1 ? 5 : 0), T_MON+(i*2+((G.frame >> 4) & 1))*16, 7+i, 2, 0, 1); frame(); }
  fade(0); cls(); spawn(); G.scr = SCR_CITY; draw_city(); fade(1);
}
static void rest(void) {
  if (!ask(G.s.night ? "REST ON THE BENCH UNTIL\nMORNING?" : "REST ON THE BENCH UNTIL\nTHE LAMPS COME ON?")) return;
  fade(0); G.s.night ^= 1; palettes(G.s.night); play(G.s.night); spawn(); save(); draw_city(); fade(1);
}
static void guide(void) {
  if (G.s.won) say("MAREN", "THE TOWER HAS NEVER BEEN\nSO BRIGHT. WANDER AS YOU\nLIKE, KEEPER.");
  else if (G.s.rung == 6) say("MAREN", "UMBERWICK IS IN THE CLOCK\nTOWER, EAST OF HERE. IT\nCOMES OUT AT NIGHT.");
  else if (G.s.night) say("MAREN", "SIX LAMPLIGHTERS HOLD THE\nLADDER. FIND THE ONE WITH\nA MARK OVER THEIR HEAD.");
  else {
    say("MAREN", "BY DAY, WILD GLIMS ROAM THE\nPARKS. WIN A BOUT AND A NEW\nKIND WILL JOIN YOU.");
    say("MAREN", "WHEN YOU'RE READY, REST ON\nTHE BENCH TO THE WEST. THE\nLADDER OPENS AT NIGHT.");
    say("MAREN", "BRASS CRACKS GLASS. GLASS\nSCORCHES MOSS. MOSS EATS\nBRASS. SWAP WITH START.");
  }
}
static void talk(void) {
  static const s8 fx_[] = { 0, 0, 1, -1 }, fy_[] = { 1, -1, 0, 0 }; int x = G.px+fx_[face]*14, y = G.py+fy_[face]*14;
  for (int i = 0; i <= MAREN; i++) { int a, b; if (!npc_at(i, &a, &b) || iabs(a-x) > 12 || iabs(b-y) > 12) continue;
    if (i == MAREN) { guide(); return; }
    if (i < G.s.rung) { say(RV[i].name, RV[i].bye); return; }
    if (i > G.s.rung) { say(RV[i].name, "YOU'RE NOT ON MY RUNG YET.\nCLIMB A LITTLE HIGHER."); return; }
    say(RV[i].name, RV[i].hi);
    if (battle(RV[i].sp, RV[i].lv, i)) { G.s.rung++; save(); say(RV[i].name, RV[i].bye); } else { save(); say("MAREN", "CATCH YOUR BREATH. WILD\nGLIMS MAKE GOOD PRACTICE,\nAND TYPES MATTER."); }
    return; }
  int tx = (x+8) >> 4, ty = (y+10) >> 4; 
  if ((tx == BENCH_X && ty == BENCH_Y-1) || (tx == 16 && ty == 21)) rest(); /* the two benches */
}
static void city(void) {
  int mx = !!(keys & KRIGHT)-!!(keys & KLEFT), my = !!(keys & KDOWN)-!!(keys & KUP), run = (keys & KB) ? 2 : 1;
  if (my) face = my > 0 ? 0 : 1; else if (mx) face = mx > 0 ? 2 : 3;
  if (mx || my) step += run; else step = 0;
  for (int i = 0; i < run; i++) { if (mx && !blocked(G.px+mx, G.py)) G.px += mx; if (my && !blocked(G.px, G.py+my)) G.py += my; }
  if (grace) grace--;
  for (int i = 0; i < 4; i++) { Wild *w = wild+i; if (!w->on) continue;
    if (w->wait) w->wait--;
    else if (w->x == w->tx && w->y == w->ty) { static const s8 d[] = { 1, 0, -1, 0, 1 }; int r = rnd(4), x = w->x+d[r]*16, y = w->y+d[r+1]*16; w->wait = 30+rnd(60);
      if (!solid[(y >> 4)*32+(x >> 4)] && iabs(x-spot_wild[i*2]*16) < 48 && iabs(y-spot_wild[i*2+1]*16) < 48) { w->tx = x; w->ty = y; } }
    if (w->x != w->tx) w->x += w->x < w->tx ? 1 : -1;
    if (w->y != w->ty) w->y += w->y < w->ty ? 1 : -1;
    if (!grace && iabs(w->x-G.px) < 14 && iabs(w->y-G.py) < 12) {
      int sp = w->sp, lv = w->lv; w->on = 0; say(SP[sp].name, "A WILD GLIM WANTS A BOUT!");
      if (battle(sp, lv, 7) && !G.s.lv[sp]) { G.s.lv[sp] = lv; say(SP[sp].name, "IT TROTS ALONG BEHIND YOU.\nA NEW GLIM HAS JOINED!"); }
      save(); spawn(); return; }
  }
  if (boss_here() && iabs(BOSS_X*16-G.px) < 34 && iabs(BOSS_Y*16-G.py) < 26 && !grace) {
    say("UMBERWICK", "THE LANTERN MOTH HAS DRUNK\nTHE TOWER'S LIGHT. IT WANTS\nYOURS TOO.");
    if (battle(BOSS, 16, 6)) { ending(); return; } 
    save(); }
  if (hit & KA) talk();
  if (hit & KSTART) menu();
}
int main(void) {
  R16(0x4000204) = 0x4317; R16(0x4000200) = 0; R32(0x3007FFC) = (u32)isr; R16(0x4000004) = 8; R16(0x4000200) = 1; R16(0x4000208) = 1;
  R16(0x4000084) = 0x80; R16(0x4000080) = 0xFF77; R16(0x4000082) = 2;
  R16(0x4000050) = 0xFF; R16(0x4000054) = 16;
  cp16(VRAM, bg_tiles, sizeof bg_tiles); cp16(VRAM+0x8000, ui_tiles, sizeof ui_tiles); cp16(0x6010000, obj_tiles, sizeof obj_tiles);
  R16(0x4000008) = 31 << 8 | 2 << 2 | 0; cls(); G.magic = 0x47414D45;
  DISPCNT = 0x1000 | 0x300 | 0x40;
  if (title()) { G.px = G.s.x*16; G.py = G.s.y*16; } else { pick(); save(); }
  grace = 90; palettes(G.s.night); view_city(); play(G.s.night); spawn(); G.scr = SCR_CITY; draw_city(); fade(1);
  if (!G.s.rung && !G.s.night) say("MAREN", "TALK TO ME WITH A IF YOU\nNEED A HINT. HOLD B TO RUN.");
  for (;;) { city(); draw_city(); frame(); }
}
