# needs: gcc-arm-none-eabi, python3 with numpy and Pillow
CC = arm-none-eabi-gcc
CFLAGS = -mcpu=arm7tdmi -mthumb -O2 -Wall -Wextra -ffreestanding -fno-strict-aliasing -Ibuild
ROM = lamplight-ladder.gba

$(ROM): src/main.c src/crt0.s src/gba.ld build/assets.h tools/fixrom.py
	$(CC) $(CFLAGS) -nostartfiles -T src/gba.ld src/crt0.s src/main.c -o build/game.elf -lc -lgcc
	arm-none-eabi-objcopy -O binary build/game.elf $@
	python3 tools/fixrom.py $@

build/assets.h: tools/assets.py
	mkdir -p build
	python3 tools/assets.py $@

test: $(ROM)
	python3 tools/playtest.py $(ROM) build

clean:
	rm -rf build $(ROM)
.PHONY: test clean
