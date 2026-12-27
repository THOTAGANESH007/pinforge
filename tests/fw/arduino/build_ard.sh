#!/bin/sh
# usage: build_ard.sh sketch.cpp out [extra flags]   (run from tests/fw/arduino) -> ../out/<out>.bin / .elf: the sketch, the minimal Blue Pill
# Arduino core and every library under libs/ (unused code is dropped by --gc-sections)
TC=../../../toolchain; S=$1; O=$2; shift 2
LIBS=$(for d in libs/*/; do printf -- "-I%s " "$d"; done)
SRCS=$(ls libs/*/*.cpp)
mkdir -p ../out
arm-none-eabi-g++ -mcpu=cortex-m3 -mthumb -Os -std=gnu++17 -fno-exceptions -fno-rtti -fno-threadsafe-statics -fno-unwind-tables -fno-asynchronous-unwind-tables \
  -ffunction-sections -fdata-sections -nostdlib -w -DARDUINO=10813 -I. -I$TC $LIBS -T link_ard.ld -Wl,--gc-sections "$@" \
  -x c $TC/startup.c -x c++ arduino_core.cpp $SRCS $S -o ../out/$O.elf -lm -lgcc 2>&1 | grep -v "^$" | head -40
arm-none-eabi-objcopy -O binary ../out/$O.elf ../out/$O.bin
