#!/bin/sh
# usage: build_f4.sh src [out] [extra gcc flags...]   (run from tests/fw; source is f4/<src>.c) -> out/<out>.bin and out/<out>.elf (STM32F411RE, NUCLEO-F411RE)
TC=../../toolchain; mkdir -p out; S=$1; O=${2:-$1}; if [ $# -ge 2 ]; then shift 2; else shift; fi
arm-none-eabi-gcc -mcpu=cortex-m4 -mthumb -mfpu=fpv4-sp-d16 -mfloat-abi=hard -Os -Wall -Wextra -Wno-misleading-indentation -nostdlib -ffreestanding -ffunction-sections -fdata-sections -I$TC -T $TC/f411.ld -Wl,--gc-sections "$@" $TC/startup_f411.c f4/$S.c -o out/$O.elf -lgcc 2>&1 | grep -v "^$"
arm-none-eabi-objcopy -O binary out/$O.elf out/$O.bin
