/* DS18B20 test with Dallas Semiconductor's own 1-Wire code (tests/fw/maker/dallas1w: the "Public Domain 1-Wire Net Functions" kit 3.00).
   Included by bp/bp_ds_dallas.c and lpc/t_ds_dallas.c after they have defined OW_PORT and usDelay() for their board.
   The kit does the 1-Wire work: reset, bits and bytes (ds520lnk.c), SEARCH ROM and ALARM SEARCH (owFirst / owNext), MATCH ROM (owAccess, through
   owBlock), owVerify, the CRC (docrc8). The kit has no DS18B20 code (its temp10.c is for the older DS1920 / DS18S20, family 10h, another format),
   so the few lines that send the DS18B20 commands are ours, in the order the DS18B20 data sheet gives:
     CONVERT T (44h), read slots until the probe answers 1 (VDD powered), READ SCRATCHPAD (BEh): 9 bytes, the CRC over all 9 is 0.
   res[0]          devices found by owFirst / owNext
   res[1..4]       device 0: ROM bytes 0-3, ROM bytes 4-7, (CRC ok << 16) | temperature register, owVerify
   res[5..8]       device 1: the same
   res[9], res[10] ALARM SEARCH after TH = 25 C, TL = 10 C (9 bits): devices found, ROM bytes 0-3 of the first
   res[11]         read slots (about 1 ms apart) until the 12-bit conversion of device 0 was done
   res[15]         99 when the program has finished */
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-parameter"
#pragma GCC diagnostic ignored "-Wunused-but-set-parameter"
#pragma GCC diagnostic ignored "-Wunused-variable"
#pragma GCC diagnostic ignored "-Wunused-but-set-variable"
#pragma GCC diagnostic ignored "-Wsign-compare"
#pragma GCC diagnostic ignored "-Wparentheses"
#pragma GCC diagnostic ignored "-Wmissing-field-initializers"
#pragma GCC diagnostic ignored "-Wimplicit-function-declaration"
#define SMALL_MEMORY_TARGET
#include <sys/types.h>   /* ushort, ulong: the kit takes them from <sys/types.h> on Linux, FreeBSD and Sun too */
#include "maker/dallas1w/ownet.h"
/* ds520lnk.c declares and defines its own msDelay(unsigned int), which clashes with ownet.h's msDelay(int): rename it, unchanged (it is not used) */
#define msDelay ds520lnk_msDelay
#include OW_LINK_FILE
#undef msDelay
#include "maker/dallas1w/ownet.c"
#include "maker/dallas1w/owtran.c"
#include "maker/dallas1w/crcutil.c"
#include "maker/dallas1w/owerr.c"
#pragma GCC diagnostic pop

volatile uint32_t res[32];
static uchar rom[4][8];
static uint32_t polls;

static uint32_t w4(const uchar *b) { return b[0] | (b[1] << 8) | (b[2] << 16) | ((uint32_t)b[3] << 24); }

static uint32_t read_temp(int portnum, uchar *sn)
{
   uchar pad[9], crc = 0xFF;
   int i;
   owSerialNum(portnum, sn, FALSE);                 /* this device for owAccess (MATCH ROM) */
   if (!owAccess(portnum)) return 0xEEEE;
   owWriteByte(portnum, 0x44);                      /* CONVERT T */
   polls = 0;
   while (!owTouchBit(portnum, 1) && polls < 2000) { usDelay(1000); polls++; }
   if (!owAccess(portnum)) return 0xEEEE;
   owWriteByte(portnum, 0xBE);                      /* READ SCRATCHPAD */
   setcrc8(portnum, 0);
   for (i = 0; i < 9; i++) { pad[i] = owReadByte(portnum); crc = docrc8(portnum, pad[i]); }
   return ((uint32_t)(crc == 0) << 16) | pad[0] | (pad[1] << 8);
}

static void run_test(void)
{
   int n = 0, i;
   if (owFirst(0, TRUE, FALSE))
      do { owSerialNum(0, rom[n], TRUE); n++; } while (n < 4 && owNext(0, TRUE, FALSE));
   res[0] = n;
   for (i = 0; i < n && i < 2; i++) {
      res[1 + i * 4] = w4(rom[i]); res[2 + i * 4] = w4(rom[i] + 4);
      res[3 + i * 4] = read_temp(0, rom[i]);
      if (i == 0) res[11] = polls;
      owSerialNum(0, rom[i], FALSE); res[4 + i * 4] = owVerify(0, FALSE);
   }
   /* every probe: TH 25, TL 10, 9 bits (WRITE SCRATCHPAD after SKIP ROM), one conversion, then ALARM SEARCH */
   owTouchReset(0); owWriteByte(0, 0xCC); owWriteByte(0, 0x4E); owWriteByte(0, 25); owWriteByte(0, 10); owWriteByte(0, 0x1F);
   owTouchReset(0); owWriteByte(0, 0xCC); owWriteByte(0, 0x44);
   polls = 0; while (!owTouchBit(0, 1) && polls < 2000) { usDelay(1000); polls++; }
   n = 0;
   if (owFirst(0, TRUE, TRUE))
      do { if (n == 0) { uchar sn[8]; owSerialNum(0, sn, TRUE); res[10] = w4(sn); } n++; } while (n < 4 && owNext(0, TRUE, TRUE));
   res[9] = n;
   res[15] = 99;
}
