# Lamplight Ladder

An original Game Boy Advance game. Walk the canal city of Candlewick Quay, befriend creatures called glims by day, and climb the lamplighters' ladder by night. Bouts are fought in real time, with a cooldown on every move.

Play it by opening `lamplight-ladder.gba` in a GBA emulator such as mGBA. The cartridge header's logo area is left blank, so an unmodified console won't boot it.

| Button | In the city | In a bout |
|---|---|---|
| D-pad | Walk | Move |
| A | Talk, use a bench | Hit (short lunge) |
| B | Hold to run | Bolt (ranged) |
| R | | Ring (slow, strong, all around you) |
| L | | Flare, when the bar is full: faster and stronger |
| Start | Glims and save | Pause |

- Touch a wild glim in a park to start a bout. Win, and a new kind joins you.
- Rest on a bench to switch between day and night. Rivals are out at night; the next one has a mark overhead.
- Brass beats glass, glass beats moss, moss beats brass.
- The game saves after every bout and rest.

## Build

Needs `gcc-arm-none-eabi` with newlib, and Python 3 with numpy and Pillow.

    make         # builds lamplight-ladder.gba
    make test    # four bots play it start to finish in mGBA (needs libretro-mgba)

`tools/assets.py` draws all the art, the map, the font and the music. The game is in `src/main.c`.
