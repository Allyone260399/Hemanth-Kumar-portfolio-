ENTRY(_start)
MEMORY {
  rom (rx) : ORIGIN = 0x08000000, LENGTH = 4M
  iwram (rwx) : ORIGIN = 0x03000000, LENGTH = 31K
  ewram (rwx) : ORIGIN = 0x02000000, LENGTH = 256K
}
SECTIONS {
  .text : { KEEP(*(.init)) *(.text*) *(.rodata*) . = ALIGN(4); } >rom
  .ARM.exidx : { *(.ARM.exidx*) . = ALIGN(4); } >rom
  .data : { __data_start = .; *(.data*) *(.iwram*) . = ALIGN(4); __data_end = .; } >iwram AT>rom
  __data_lma = LOADADDR(.data);
  .bss (NOLOAD) : { __bss_start = .; *(.bss*) *(COMMON) . = ALIGN(4); __bss_end = .; } >iwram
  .ewram (NOLOAD) : { __ew_start = .; *(.ewram*) . = ALIGN(4); __ew_end = .; } >ewram
}
