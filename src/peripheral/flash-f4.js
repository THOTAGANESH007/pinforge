/* Flash interface of the STM32F411xE (RM0383 chapter 3; times from the data sheet DS10314 table 41, 3.3 V, x32 parallelism) and the system
   memory area (unique ID at 0x1FFF7A10, flash size at 0x1FFF7A22). Also the CRC unit (RM0383 chapter 4) and DBGMCU.
   cfg: {base: 0x40023C00}
   - FLASH_ACR: LATENCY must be at least 1 above 30 MHz, 2 above 64 MHz, 3 above 90 MHz (RM0383 table 5, 2.7-3.6 V); too few wait states is
     reported (a real chip fetches wrong instructions now and then). PRFTEN / ICEN / DCEN and the cache resets are stored; the wait states
     themselves do not slow the simulated CPU (the ART accelerator hides most of them on the chip).
   - Unlock: KEYR 0x45670123 then 0xCDEF89AB clears CR.LOCK; a wrong key locks the interface until the next reset. OPTKEYR the same for OPTCR.
   - Sectors 0-3: 16 KB, 4: 64 KB, 5-7: 128 KB. PG: a write to flash programs it with PSIZE (x8 / x16 / x32; a write of another size is
     PGPERR), 16 us per word (BSY; the CPU stalls since it fetches from flash); bits only go from 1 to 0 (a location not erased ends up as the
     AND of old and new, as on the chip). SER + SNB + STRT erases a sector (16 KB: 0.25 s, 64 KB: 0.55 s, 128 KB: 1.1 s), MER + STRT all of it
     (8 s). EOP (with EOPIE), the error flags (rc_w1) and the FLASH interrupt (IRQ 4) with EOPIE / ERRIE.
   - Option bytes: read the factory values (no read / write protection, BOR off); programming them is reported, not simulated.
   - CRC (0x40023000, RCC_AHB1ENR bit 12): CRC-32, polynomial 0x04C11DB7, initial value 0xFFFFFFFF, 32-bit words, no reflection; IDR; CR.RESET. */
function FlashF4(T,c){
 const K1=0x45670123,K2=0xCDEF89AB,F={};
 const fresh=()=>{if(T.ifl)T.ifl.reset();return Object.assign(F,{acr:0,lock:1,kstep:0,klock:0,olock:1,ostep:0,cr:0,sr:0,busyTo:0,optcr:0x0FFFAAED})};
 // flash timing (RM0383 3.4 and the ART accelerator): 128-bit reads taking LATENCY + 1 clocks; the instruction cache (ICEN) keeps 64 lines, the
 // data cache (DCEN) 8, the prefetch (PRFTEN) reads the next line ahead; all three are off after reset. Checked on a NUCLEO-F411RE (T.flashTimingQ).
 T.flashTimingQ({waits:()=>(F.acr&15)+1,prefetch:()=>!!(F.acr&0x100),icache:()=>!!(F.acr&0x200),dcache:()=>!!(F.acr&0x400)});   // see T.flashTimingQ (board-fitted)
 fresh();
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const need=()=>{const f=T.sysclk();return f>90e6?3:f>64e6?2:f>30e6?1:0};
 const latCheck=()=>{const n=need();if((F.acr&15)<n)diag('flashlat','FLASH: HCLK is '+(T.sysclk()/1e6)+' MHz but FLASH_ACR.LATENCY = '+(F.acr&15)+' (RM0383 table 5: '+n+' wait state'+(n>1?'s':'')+' needed above '+[0,30,64,90][n]+' MHz at 3.3 V). A real chip reads wrong instructions now and then: set FLASH->ACR before switching to the faster clock.')};
 T.hook('clock',latCheck);
 const busy=()=>T.cy<F.busyTo;
 const stall=s=>{const cyc=Math.round(s*T.sysclk());F.busyTo=T.cy+cyc;T.adv(cyc)};
 const eop=()=>{if(F.cr&(1<<24))F.sr|=1;T.level()};
 const SECT=[[0,0x4000],[0x4000,0x4000],[0x8000,0x4000],[0xC000,0x4000],[0x10000,0x10000],[0x20000,0x20000],[0x40000,0x20000],[0x60000,0x20000]];
 T.flashWr=(a,n,v)=>{const o=(a>>>0)-((a>>>0)>=0x08000000?0x08000000:0);
  if(!(F.cr&1)||F.lock){F.sr|=0xC0;diag('flashwr','A write to the flash memory at 0x'+(a>>>0).toString(16)+' was ignored: the flash is programmed through the flash interface (FLASH->KEYR unlock, CR.PG = 1, then writes of PSIZE). The chip sets SR.PGSERR and PGPERR.',true);return}   // board part 3 F13: SR 0xC0, no bus fault
  const ps=1<<((F.cr>>8)&3);
  if(n!==ps&&!(ps==8&&n==4)){F.sr|=0x40;diag('pgperr','FLASH: a '+(n*8)+'-bit write while CR.PSIZE says '+(ps*8)+'-bit: programming parallelism error (PGPERR), nothing written. At 3.3 V use PSIZE = 10 (x32) with 32-bit writes.');T.level();return}
  if(o+n>T.flash.length)return;
  for(let i=0;i<n;i++)T.flash[o+i]&=(v>>>(8*i))&255;stall(16e-6);eop()};
 const erase=(lo,len)=>{for(let i=lo;i<lo+len&&i<T.flash.length;i++)T.flash[i]=0xFF};
 const CR={dr:0xFFFFFFFF,idr:0,rst:0},DB={cr:0,apb1:0,apb2:0};
 // CR.RESET takes effect 3 cycles after the write (NUCLEO-F411RE board, part 2 K1-K5): until then CR reads 1, DR still reads the old value,
 // and a word written to DR is lost (the reset clears it): a program that writes data right after the reset loses its first word
 const crcRst=()=>{if(CR.rst&&T.cy>=CR.rst){CR.rst=0;CR.dr=0xFFFFFFFF}return CR.rst!==0};
 const crcOn=()=>T.clkOn('ahb1',12);
 const crc=(x,w)=>{x^=w;for(let i=0;i<32;i++)x=(x&0x80000000)?((x<<1)^0x04C11DB7):(x<<1);return x>>>0};
 T.attach({name:'crc',regions:[[0x40023000,0x40023400],[0xE0042000,0xE0042010]],
  rd(a){if(a>=0xE0042000){const o=a-0xE0042000;return o==0?0x10006431:o==4?DB.cr:o==8?DB.apb1:o==12?DB.apb2:0}   // IDCODE: REV_ID 0x1000 (revision A), DEV_ID 0x431 (RM0383 23.6.1); unlike the F1 (errata ES096) software can read it
   if(!crcOn())return 0;const o=a-0x40023000,p=crcRst();return o==0?CR.dr:o==4?CR.idr:o==8?(p?1:0):0},
  wr(a,n,v){if(a>=0xE0042000){const o=a-0xE0042000;if(o==4)DB.cr=v&7;else if(o==8)DB.apb1=v&0x7E01C0F;else if(o==12)DB.apb2=v&0x70001;return}
   if(!crcOn()){diag('crcclk','The CRC unit was written while its clock is off: set RCC->AHB1ENR bit 12 (CRCEN) first. Until then it ignores writes and reads 0.');return}
   const o=a-0x40023000,p=crcRst();v>>>=0;if(o==0){if(!p)CR.dr=crc(CR.dr,v);else diag('crcrst','CRC: a data word was written right after CR.RESET, before the reset took effect (about 3 cycles), so the reset cleared it: that word is missing from the result. Leave a few instructions between the reset and the first data word.')}
   else if(o==4)CR.idr=v&255;else if(o==8&&(v&1))CR.rst=T.cy+3},
  reset(){CR.dr=0xFFFFFFFF;CR.idr=0;CR.rst=0;DB.cr=0;DB.apb1=0;DB.apb2=0},post(){}});
 return{name:'flash',regions:[[c.base,c.base+0x400],[0x1FFF7800,0x1FFF7A30],[0x1FFFC000,0x1FFFC010]],
  rd(a,n){if(a<0x40000000){
    if(a>=0x1FFF7A10&&a<0x1FFF7A1C){const id=[0x00470033,0x3138510A,0x31343337];return id[(a-0x1FFF7A10)>>2]}   // 96-bit unique ID (an example value)
    if((a&~3)==0x1FFF7A20)return(0x0200<<16)>>>((a&3)*8);                                                          // F_SIZE (0x1FFF7A22): 512 KB
    if((a&~3)==0x1FFF7A28)return((1501<<16)|0xFFFF)>>>((a&3)*8);                                                 // VREFINT_CAL (0x1FFF7A2A): 1.21 V at 3.3 V
    if((a&~3)==0x1FFF7A2C)return((1207<<16)|959)>>>((a&3)*8);                                                   // TS_CAL1 (30 degC) / TS_CAL2 (110 degC)
    if(a>=0x1FFFC000)return a==0x1FFFC000?0xAAED:a==0x1FFFC008?0x0FFF:0;                                          // option bytes: RDP level 0, BOR off, no WRP
    return 0xFFFFFFFF}                                                                                             // OTP: blank
   const o=a-c.base;switch(o){case 0:return F.acr;case 0xC:return F.sr|(busy()?0x10000:0);case 0x10:return(F.cr|(F.lock?0x80000000:0))>>>0;case 0x14:return(F.optcr&~1)|(F.olock?1:0)}return 0},
  wr(a,n,v){if(a<0x40000000)return;const o=a-c.base;v>>>=0;
   if(o==0){F.acr=v&0x70F;if(v&0x1800)F.acr&=~0x1800;if((v&15)>7)diag('flashlatres','FLASH: LATENCY = '+(v&15)+' wait states is more than the STM32F411 has (0-7; 3 are enough at 100 MHz).');latCheck();return}
   if(o==4){if(F.klock){T.berr(a,true,n);return}if(F.kstep==0&&v==K1)F.kstep=1;else if(F.kstep==1&&v==K2){F.kstep=0;F.lock=0}else{F.klock=1;F.kstep=0;diag('fkey','FLASH: a wrong key was written to FLASH->KEYR: a bus error (imprecise BusFault), and the flash interface stays locked until the next reset (RM0383 3.5.1).');T.berr(a,true,n)}return}   // board part 3 F16-F17: CFSR.IMPRECISERR
   if(o==8){if(F.ostep==0&&v==0x08192A3B)F.ostep=1;else if(F.ostep==1&&v==0x4C5D6E7F){F.ostep=0;F.olock=0}else F.ostep=0;return}
   if(o==0xC){F.sr&=~(v&0x1F3);T.level();return}
   if(o==0x10){if(F.lock){if(!(v&0x80000000))diag('flock','FLASH->CR is locked (LOCK = 1): unlock it with the two keys in FLASH->KEYR first.');return}
    F.cr=v&0x0301037F;if(v&0x80000000)F.lock=1;
    if((v&0x10000)){F.cr&=~0x10000;
     if(F.cr&2){const s=(F.cr>>3)&15;if(s>7){F.sr|=0x80;diag('snb','FLASH: sector '+s+' does not exist (SNB 0-7 on the STM32F411xE): nothing erased.');T.level()}else{erase(SECT[s][0],SECT[s][1]);stall(SECT[s][1]==0x4000?0.25:SECT[s][1]==0x10000?0.55:1.1);eop()}}
     else if(F.cr&4){erase(0,T.flash.length);stall(8);eop()}}
    T.level();return}
   if(o==0x14){if(F.olock)return;F.optcr=(v&0x0FFFFFEC)|(F.optcr&1);if(v&2)diag('fopt','FLASH: option byte programming is not simulated; the option bytes keep their factory values.');return}},
  reset(){fresh()},
  level(){if(((F.cr&(1<<24))&&(F.sr&1))||((F.cr&(1<<25))&&(F.sr&0xF2)))T.irq(4)}}}
