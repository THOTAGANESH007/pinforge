#!/bin/sh
# usage: build.sh LIB GROUP/EXAMPLE OUTDIR  -> OUTDIR/GROUP_EXAMPLE.bin
# Compiles one example of NXP's LPC17xx driver library unchanged, with NXP's drivers and CMSIS headers, at -O0 as NXP's makefiles do.
# Only C files are compiled: nothing from the library is executed on this machine (its makefiles are not used).
L="$1"; EX="$L/Examples/$2"; N=$(echo "$2" | tr '/' '_'); H=$(cd "$(dirname "$0")" && pwd); O="$3"
mkdir -p "$O" && rm -f "$O/$N.elf" "$O/$N.bin"
arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -O0 -w -ffunction-sections -fdata-sections -nostartfiles \
  -I"$EX" -I"$L/Drivers/include" -I"$L/Core/CM3/CoreSupport" -I"$L/Core/CM3/DeviceSupport/NXP/LPC17xx" \
  -T "$H/nxp.ld" -Wl,--gc-sections "$H/startup.c" "$L/Core/CM3/DeviceSupport/NXP/LPC17xx/system_LPC17xx.c" "$EX"/*.c \
  $(ls "$L"/Drivers/source/*.c | grep -v libcfg_default) --specs=nano.specs --specs=nosys.specs -o "$O/$N.elf" 2>&1 | head -15
[ -f "$O/$N.elf" ] && arm-none-eabi-objcopy -O binary "$O/$N.elf" "$O/$N.bin" && node "$H/../../toolchain/lpc-checksum.js" "$O/$N.bin" >/dev/null
