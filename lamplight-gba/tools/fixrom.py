#!/usr/bin/env python3
"""Pads the ROM and writes the header checksum. Usage: fixrom.py ROM"""
import sys
b = bytearray(open(sys.argv[1], 'rb').read())
b[0xBD] = -(sum(b[0xA0:0xBD]) + 0x19) & 255
b += b'\xff' * (-len(b) % 0x10000)
open(sys.argv[1], 'wb').write(b)
print(sys.argv[1], len(b)//1024, 'KB')
