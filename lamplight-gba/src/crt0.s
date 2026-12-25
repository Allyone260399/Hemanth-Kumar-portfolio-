@ Cartridge header and startup. The logo area is left blank on purpose.
    .section .init,"ax",%progbits
    .arm
    .global _start
_start:
    b reset
    .space 156
    .ascii "LAMPLIGHTLAD"
    .ascii "ALLE"
    .ascii "00"
    .byte 0x96,0,0
    .space 7
    .byte 0
    .byte 0            @ checksum, filled in by tools/fixrom.py
    .space 2
reset:
    mov r0,#0x12
    msr cpsr_c,r0
    ldr sp,=0x03007FA0
    mov r0,#0x1F
    msr cpsr_c,r0
    ldr sp,=0x03007F00
    ldr r0,=__data_lma
    ldr r1,=__data_start
    ldr r2,=__data_end
1:  cmp r1,r2
    ldrlo r3,[r0],#4
    strlo r3,[r1],#4
    blo 1b
    mov r3,#0
    ldr r1,=__bss_start
    ldr r2,=__bss_end
2:  cmp r1,r2
    strlo r3,[r1],#4
    blo 2b
    ldr r1,=__ew_start
    ldr r2,=__ew_end
3:  cmp r1,r2
    strlo r3,[r1],#4
    blo 3b
    ldr r0,=main
    mov lr,pc
    bx r0
4:  b 4b
