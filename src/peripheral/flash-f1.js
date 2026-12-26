/* Flash interface (FPEC) of the STM32F1 medium-density parts (RM0008 3.3.3, PM0075 "STM32F10xxx Flash memory programming"; times from the
   data sheet DS5319 table 28) and the system memory area at 0x1FFFF000 (option bytes, flash size, unique ID).
   cfg: {base: 0x40022000, page: 1024}
   - FLASH_ACR: LATENCY must be 0 up to 24 MHz, 1 up to 48 MHz, 2 up to 72 MHz (PM0075 3.1); too few wait states is reported (a real chip
     fetches wrong instructions now and then), and so are a reserved LATENCY (3 to 7), HLFCYA above 8 MHz, PRFTBE changed above 24 MHz or
     with an AHB prescaler, and PRFTBE off with an AHB prescaler. Prefetch (PRFTBE / PRFTBS) and the half-cycle bit are stored; the wait states themselves do not
     slow the simulated CPU (not modelled).
   - Unlock: KEYR 0x45670123 then 0xCDEF89AB clears LOCK; a wrong key locks the FPEC until the next reset. OPTKEYR the same for OPTWRE.
   - PG: a half-word write to flash programs it in 52.5 us (BSY); the location must read 0xFFFF (else PGERR, nothing written, except writing
     0x0000), a write that is not a half-word is reported and ignored. PER + AR + STRT erases a 1 KB page (20 ms), MER + STRT the whole
     64 KB. While BSY the CPU stalls (it fetches from flash). EOP / PGERR / WRPRTERR flags (rc_w1), interrupts with EOPIE / ERRIE (FLASH_IRQn 4).
   - Option bytes (OPTPG / OPTER) are read-only here: reported. OBR / WRPR read the factory values (no read protection, no write protection). */
function FlashF1(T,c){
 const PG=c.page||1024,K1=0x45670123,K2=0xCDEF89AB;
 const F={};const fresh=()=>{if(T.ifl)T.ifl.reset();return Object.assign(F,{acr:0x30,lock:1,kstep:0,klock:0,optwre:0,ostep:0,cr:0,sr:0,ar:0,busyTo:0})};
 // flash timing (RM0008 "Reading the Flash memory"): 64-bit reads taking LATENCY + 1 clocks; with the prefetch buffer on (PRFTBE, on after reset)
 // two 64-bit blocks are kept and the next block is read while the current one runs; no cache, so a jump to another block waits. From the manual,
 // not yet checked on a board.
 T.flashTiming({line:8,bufs:()=>F.acr&0x10?2:1,ahead:2,waits:()=>(F.acr&7)+1,prefetch:()=>!!(F.acr&0x10)});
 fresh();
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const need=()=>{const f=T.sysclkHz();return f>48e6?2:f>24e6?1:0};
 const latCheck=()=>{const n=need();if((F.acr&7)<n)diag('flashlat','FLASH: SYSCLK is '+(T.sysclkHz()/1e6)+' MHz but FLASH_ACR.LATENCY = '+(F.acr&7)+' (PM0075: '+n+' wait state'+(n>1?'s':'')+' needed above '+(n==2?48:24)+' MHz). A real chip reads wrong instructions now and then: set FLASH->ACR before switching to the faster clock.')};
 const hlfCheck=()=>{if((F.acr&8)&&T.sysclkHz()>8e6)diag('hlfcya','FLASH: the half-cycle access (HLFCYA) is meant only for a system clock of 8 MHz or less, from the HSI or HSE, never the PLL (RM0008): clear it before going faster.')};
 T.hook('clock',()=>{latCheck();hlfCheck();if(!(F.acr&0x10)&&T.rcc&&T.rcc.hpre>=8)diag('prftahb','FLASH: the prefetch buffer must stay on when the AHB prescaler divides (RM0008, flash memory chapter): keep PRFTBE = 1.')});
 const busy=()=>T.cy<F.busyTo;
 const stall=s=>{const cyc=Math.round(s*T.sysclk());F.busyTo=T.cy+cyc;T.adv(cyc)};   // the CPU waits: it fetches its code from the flash being programmed
 const eop=()=>{F.sr|=0x20;T.level()};
 T.flashWr=(a,n,v)=>{const o=(a>>>0)-(a>=0x08000000?0x08000000:0);
  if(!(F.cr&1)||F.lock){diag('flashwr','A write to the flash memory at 0x'+(a>>>0).toString(16)+' was ignored: flash is programmed through the FPEC (FLASH->KEYR unlock, CR.PG = 1, half-word writes).',true);return}
  if(n!=2){diag('flashw16','FLASH: with PG = 1 only half-word (16-bit) writes program the flash (PM0075 2.3.3); this '+(n*8)+'-bit write was ignored.');return}
  const cur=T.flash[o]|(T.flash[o+1]<<8);v&=0xFFFF;
  if(cur!==0xFFFF&&v!==0){F.sr|=4;diag('pgerr','FLASH: programming 0x'+(a>>>0).toString(16)+' failed (PGERR): the half-word is not erased (reads 0x'+cur.toString(16)+'). Erase its page first.');T.level();return}
  T.flash[o]=v&255;T.flash[o+1]=v>>8;stall(52.5e-6);eop()};
 const erase=(lo,hi)=>{for(let i=lo;i<hi;i++)T.flash[i]=0xFF};
 return{name:'flash',regions:[[c.base,c.base+0x400],[0x1FFFF000,0x1FFFF810]],
  rd(a){if(a<0x40000000){                       // system memory: only the factory data this model knows
    if(a>=0x1FFFF800){const o=a-0x1FFFF800,ob=[0xA5,0x5A,0xFF,0x00,0xFF,0x00,0xFF,0x00,0xFF,0x00,0xFF,0x00,0xFF,0x00,0xFF,0x00];let v=0;for(let i=0;i<4;i++)v|=(ob[o+i]??0xFF)<<(8*i);return v>>>0}
    if(a>=0x1FFFF7E8&&a<0x1FFFF7F4){const id=[0x0067FF56,0x32413839,0x43154025];return id[(a-0x1FFFF7E8)>>2]}   // 96-bit unique ID (an example value)
    if(a==0x1FFFF7E0)return 0x0040;return 0}     // F_SIZE: 64 KB
   const o=a-c.base;switch(o){case 0:return F.acr|(F.acr&0x10?0x20:0);case 0xC:return F.sr|(busy()?1:0);case 0x10:return F.cr|(F.lock?0x80:0)|(F.optwre?0x200:0);
    case 0x1C:return 0x03FFFFFC;case 0x20:return 0xFFFFFFFF}return 0},
  wr(a,n,v){if(a<0x40000000)return;const o=a-c.base;v>>>=0;
   if(o==0){const old=F.acr;F.acr=v&0x1F;
    if((v&7)>2)diag('flashlatres','FLASH: LATENCY = '+(v&7)+' is a reserved value (RM0008: 0, 1 or 2 wait states only). FLASH_ACR_LATENCY_2 is the bit worth 4, not "2 wait states": write the number 2 (or FLASH_ACR_LATENCY_1).');
    if(((old^v)&0x10)&&(T.sysclkHz()>24e6||(T.rcc&&T.rcc.hpre>=8)))diag('prftbe','FLASH: the prefetch buffer (PRFTBE) may be switched on or off only while SYSCLK is 24 MHz or less and HCLK = SYSCLK (RM0008, flash memory chapter): change it before raising the clock.');
    latCheck();hlfCheck();return}
   if(o==4){if(F.klock)return;if(F.kstep==0&&v==K1)F.kstep=1;else if(F.kstep==1&&v==K2){F.kstep=0;F.lock=0}else{F.klock=1;F.kstep=0;diag('fkey','FLASH: a wrong key was written to FLASH->KEYR: the FPEC stays locked until the next reset (PM0075 2.3.1).')}return}
   if(o==8){if(F.ostep==0&&v==K1)F.ostep=1;else if(F.ostep==1&&v==K2){F.ostep=0;F.optwre=1}else F.ostep=0;return}
   if(o==0xC){F.sr&=~(v&0x34);T.level();return}
   if(o==0x10){if(F.lock){if(!(v&0x80))diag('flock','FLASH->CR is locked (LOCK = 1): unlock it with the two keys in FLASH->KEYR first.');return}
    F.cr=v&0x1677;if(v&0x80){F.lock=1}if(!(v&0x200))F.optwre=0;
    if(v&0x30)diag('fopt','FLASH: option byte programming / erase is not simulated; the option bytes keep their factory values.');
    if(v&0x40){F.cr&=~0x40;if(F.cr&2){const p=(F.ar-0x08000000)>>>0;if(p<T.flash.length){const b=p-p%PG;erase(b,b+PG)}stall(20e-3);eop()}
     else if(F.cr&4){erase(0,T.flash.length);stall(40e-3);eop()}}
    T.level();return}
   if(o==0x14){F.ar=v;return}},
  reset(){fresh()},
  level(){if(((F.cr&0x1000)&&(F.sr&0x20))||((F.cr&0x400)&&(F.sr&0x14)))T.irq(4)}}}
