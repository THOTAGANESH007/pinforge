#!/bin/sh
# usage: build_bp.sh src [out] [extra gcc flags...]   (run from tests/fw; source is bp/<src>.c) -> out/<out>.bin and out/<out>.elf (STM32F103 Blue Pill)
TC=../../toolchain; mkdir -p out; S=$1; O=${2:-$1}; if [ $# -ge 2 ]; then shift 2; else shift; fi
arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -Os -Wall -Wextra -Wno-misleading-indentation -nostdlib -ffreestanding -ffunction-sections -fdata-sections -I$TC -T $TC/link.ld -Wl,--gc-sections "$@" $TC/startup.c bp/$S.c -o out/$O.elf -lgcc 2>&1 | grep -v "^$"
arm-none-eabi-objcopy -O binary out/$O.elf out/$O.bin
