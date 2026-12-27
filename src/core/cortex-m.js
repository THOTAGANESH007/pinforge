/* ============================================================================================
   PinForge core: ARM Cortex-M CPU (Thumb / Thumb-2), exceptions, NVIC, SysTick, SCB subset,
   event scheduler and the bus router. Knows nothing about any particular chip.

   A chip (src/chip/*.js) builds a CortexM with a memory configuration and then attaches
   peripherals (src/peripheral/*.js). A peripheral module is a plain object:

     { name,
       regions: [[lo, hi], ...]        // address ranges (hi exclusive) it answers on the bus
       rd(a, n) -> value               // register read  (n = 1, 2 or 4 bytes)
       wr(a, n, v)                     // register write
       reset()                         // power-on / reset state
       post()                          // optional: runs after every module has been reset
       tick(cycles)                    // optional: advance time
       level()                         // optional: raise level-sensitive IRQs with T.irq(n)
     }

   Chip configuration (cfg):
     flashBase, flashSize           code memory (vector table is read from flashBase)
     flashAlias                     optional: address that also maps the start of flash (boot alias)
     ramBase, ramSize               main RAM
     ramBanks                       optional extra RAM banks [{base,size}] (e.g. LPC1768 AHB SRAM)
     bitband                        false for a core without bit-banding (default: on, as on every Cortex-M3)
     ramSeed, ramZero               power-on RAM pattern seed; ramZero (or T.ramZero = true before reset) = all zeros instead (reference tests)
     periphRanges                   optional extra peripheral windows below 0x40000000 [[lo,hi]] (e.g. LPC1768 GPIO at 0x2009C000)
     prioBits                       implemented NVIC priority bits (default 4; LPC1768 has 5)
     irqCount                       number of interrupt lines (ICTR; LPC1768 35)
     cpuid                          value of the CPUID register (its variant field also sets the CCR.STKALIGN reset value: r2 parts reset it to 1).
                                    A Cortex-M4 part number (0x410FC241) gives the DSP extension (src/core/dsp.js) and the FPv4-SP floating-point
                                    unit (src/core/fpv4.js; fpu: false for a Cortex-M4 without it)
     periphBusErr                   optional: an access to the peripheral space that no module answers is a bus error (default: reads 0)
     unmodelled                     optional [[lo, hi, name]]: peripherals that exist on the chip but are not simulated (reported once)

   The chip may set hooks: T.diag(key, msg, note), T.chipReset(bit, kind), T.onSleep() -> mode, T.onWake(), T.wakeOk(exc), T.dpdWake().
   Exceptions follow ARMv7-M: faults (MemManage / BusFault / UsageFault, escalation to HardFault, lockup) are taken by the program's own
   handlers with CFSR / HFSR / BFAR / MMFAR set, instead of stopping the simulation; T.fault(msg) still stops it (simulator limits only).
   ============================================================================================ */
function CortexM(host,cfg){
 const T=this;T.host=host||{};T.cfg=cfg;
 const CPUID=(cfg.cpuid||0x411FC231)>>>0,M4=((CPUID>>>4)&0xFFF)==0xC24,CORE=M4?'Cortex-M4':'Cortex-M3';T.m4=M4;T.coreName=CORE;
 T.lsq=0;T.lsk=0;T.lsr=0;T.lsa=-1;T.rcq=0;T.r=new Int32Array(16);T.N=T.Z=T.C=T.V=T.Q=0;T.GE=0;T.it=0;T.ipsr=0;T.primask=0;T.cy=0;T.halted=null;
 const FB=cfg.flashBase>>>0,FS=cfg.flashSize,AL=cfg.flashAlias==null?-1:cfg.flashAlias>>>0,RB=cfg.ramBase>>>0,RS=cfg.ramSize;
 T.flash=new Uint8Array(FS);T.ram=new Uint8Array(RS);
 T.banks=(cfg.ramBanks||[]).map(b=>({base:b.base>>>0,size:b.size,data:new Uint8Array(b.size)}));
 T.pmask=(0xFF<<(8-(cfg.prioBits||4)))&0xFF;T.hiP=(cfg.periphRanges||[]).map(([lo,hi])=>[lo>>>0,hi>>>0]);
 T.pend=[];T.nvEn=[0,0,0];T.nvPend=[0,0,0];T.ipr=new Uint8Array(96);T.shp=new Uint8Array(12);T.act=[];
 // banked stack pointers and special registers (r13 is the stack pointer in use: PSP in thread mode with CONTROL.SPSEL = 1, otherwise MSP)
 T.msp=0;T.psp=0;T.control=0;T.basepri=0;T.faultmask=0;T.tbit=1;T.excl=null;T.event=0;T.sleeping=null;T.locked=false;T.lp=null;T.inExec=false;
 const STKRESET=M4||((CPUID>>>20)&15)>=2?0x200:0;   // CCR.STKALIGN resets to 1 on the Cortex-M4 and the Cortex-M3 r2p0 and later, 0 on r1
 T.scb={vtor:0,prigroup:0,scr:0,ccr:STKRESET,shcsr:0,cfsr:0,hfsr:0,dfsr:0,mmfar:0,bfar:0,afsr:0};
 T.fpu=M4&&cfg.fpu!==false?FPv4(T):null;const FPU=!!T.fpu,DSP=M4?CmDSP(T):null;   // Cortex-M4: the FPU (CPACR, FPCCR...) and the DSP instructions
 T.st={ctrl:0,load:0,val:0,flag:0,acc:0};
 T.dwt={demcr:0,ctrl:0,val:0,base:0,run:false};T.itm={ter:0,tpr:0,tcr:0};T.onItm=null;
 T.evq=[];T.sched=function(at,f,ext,rt){const q=T.evq;let i=q.length;while(i>0&&q[i-1].at>at)i--;q.splice(i,0,{at,f,ext:!!ext,rt:!!rt})};
 T.schedExt=(at,f)=>T.sched(at,f,true);   // for the parts outside the chip: their events survive an internal chip reset
 // a part with its own clock (a sensor's conversion, a remote's frame...) keeps real time: when the CPU clock changes, the cycle at which its event is due
 // is moved so the time to it stays the same (T.clkCheck). Events timed by the chip's own clocks (an SPI frame on the chip's bus) use schedExt.
 T.schedRT=(at,f)=>T.sched(at,f,true,true);
 T.hz=0;T.clkCheck=function(){const f=T.sysclk?T.sysclk():0;if(!f)return;const o=T.hz;T.hz=f;if(!o||o===f)return;let moved=false;
  for(const e of T.evq)if(e.rt&&e.at>T.cy){e.at=T.cy+Math.max(1,Math.round((e.at-T.cy)*f/o));moved=true}
  if(moved)T.evq.sort((a,b)=>a.at-b.at);
  if(T.host&&T.host.clock)T.host.clock(o,f,T.cy)};   // the host keeps its time line (simNow) right across the change
 // ---- flash timing (wait states, line buffers, prefetch), set up by a chip: T.flashTiming({line: bytes per flash read, bufs() lines kept (instructions
// and data, the most recently used), ahead: how many cycles before running a line the core's fetch unit asks for it (the next line is prefetched
// then), waits() CPU clocks per flash read, prefetch() whether the next line is read ahead, base / end (default: the chip's flash)}).
// Instruction fetch: entering a line that is not kept waits for its read; reads go one at a time. Loads from flash: 2 cycles, or until the line
// arrives. Exception entry reads the vector, then the handler's first line. DMA reads: waits() + 1 for a new line, else 1.
T.ifl=null;
T.flashTiming=function(o){const sh=Math.log2(o.line)|0,base=o.base==null?FB:o.base>>>0,end=o.end==null?(FB+FS)>>>0:o.end>>>0,A=o.ahead||0;
 const F={sh,base,end,cur:-1,busy:0,b:[],dl:-1};F.reset=()=>{F.b=[];F.busy=0;F.cur=-1;F.dl=-1};
 const inF=a=>a>=base&&a<end;
 const get=(l,at)=>{const b=F.b;for(let i=0;i<b.length;i++)if(b[i].l===l){const e=b[i];if(i!==b.length-1){b.splice(i,1);b.push(e)}return e.rd}
  const rd=Math.max(at,F.busy)+o.waits();F.busy=rd;b.push({l,rd});const n=o.bufs();while(b.length>n)b.shift();return rd};
 const has=l=>{for(const e of F.b)if(e.l===l)return true;return false};
 F.go=(pc,size)=>{const now=T.cy;if(!inF(pc)){F.cur=pc>>>sh;return 0}
  const L=pc>>>sh,L2=(pc+size-1)>>>sh;let rd=get(L,now);if(L2!==L)rd=Math.max(rd,get(L2,now));
  const st=rd>now?rd-now:0;F.cur=L2;if(o.prefetch()&&inF((L2+1)<<sh)&&!has(L2+1))get(L2+1,now+st-A);return st};
 F.has=a=>inF(a);F.data=a=>{const now=T.cy,rd=get(a>>>sh,now);return Math.max(2,rd-now+1)};
 F.entry=(va,pc)=>{const now=T.cy;let rd=now;if(inF(va))rd=get(va>>>sh,now);if(inF(pc))get(pc>>>sh,rd);return 0};
 F.dma=a=>{const l=a>>>sh;if(l===F.dl)return 1;F.dl=l;return o.waits()+1};
 T.ifl=F;return F};
// The STM32F4 flash interface with the Cortex-M4 fetch unit (fitted to the NUCLEO-F411RE board, part 2 L11-L79, 54 loops: all within 1 cycle).
// A flash line (16 bytes) takes W = LATENCY + 1 cycles to read, one read at a time. The fetch unit keeps up to 2 words ahead of the instruction it
// runs and asks for them as soon as it starts it; a line it reads replaces the one line buffer, so a loop that reaches into the next line reads both
// lines again on every pass. A taken branch empties the fetch queue. At 0 wait states the read overlaps the fetch (no cost). PRFTEN: after each line
// the next one is read into a separate buffer; a demand read cancels a prefetch that has not finished. ICEN: 64 lines kept, DCEN: 8 data lines.
// Data reads have their own line buffer (a load from the same line again costs nothing more) and share the flash with the instruction reads.
T.flashTimingQ=function(o){const base=o.base==null?FB:o.base>>>0,end=o.end==null?(FB+FS)>>>0:o.end>>>0;
 const F={sh:4,cur:-1,every:true,base,end};const inF=a=>a>=base&&a<end;
 const lru=(m,l,rd,n)=>{m.delete(l);m.set(l,rd);if(m.size>n)m.delete(m.keys().next().value)};
 F.reset=()=>{F.buf=-1;F.brd=0;F.pb=-1;F.prd=0;F.busy=0;F.dbusy=0;F.q=[];F.next=-1;F.ic=new Map();F.dc=new Map();F.db=-1;F.dbr=0;F.dl=-1};F.reset();
 const W=()=>o.waits();
 const pfetch=(l,t)=>{if(!o.prefetch()||F.pb===l||F.buf===l||!inF(l<<4)||(o.icache()&&F.ic.has(l)))return;const s=Math.max(t,F.busy);F.pb=l;F.prd=s+W();F.busy=F.prd};
 const lineI=(l,t)=>{const ic=o.icache();if(ic&&F.ic.has(l)){const rd=F.ic.get(l);lru(F.ic,l,rd,64);return rd}
  if(l===F.buf)return F.brd;
  if(l===F.pb){F.buf=l;F.brd=F.prd;F.dbusy=Math.max(F.dbusy,F.prd);F.pb=-1;if(ic)lru(F.ic,l,F.brd,64);pfetch(l+1,F.brd);return F.brd}
  let s=Math.max(t,F.busy);if(F.pb>=0&&F.prd>t){F.pb=-1;s=Math.max(t,F.dbusy)}
  const rd=s+W();F.busy=F.dbusy=rd;F.buf=l;F.brd=rd;if(ic)lru(F.ic,l,rd,64);pfetch(l+1,rd);return rd};
 const word=(w,t)=>{const q=F.q;for(let i=0;i<q.length;i+=2)if(q[i]===w)return q[i+1];const rd=lineI(w>>>2,t);q.push(w,rd);return rd};
 F.go=(pc,size)=>{const now=T.cy;if(!inF(pc)){F.next=-1;F.q.length=0;return 0}
  if(pc!==F.next)F.q.length=0;const w0=pc>>>2,w1=(pc+size-1)>>>2,D=W()==1?1:0;let need=0;
  for(let w=w0;w<=w1;w++)need=Math.max(need,word(w,now)-D);const st=need>now?need-now:0;
  for(let w=w0+1;w<=w0+2;w++)if(inF(w<<2))word(w,now+st);
  const q=F.q;let k=0;while(k<q.length&&q[k]<w0)k+=2;if(k)q.splice(0,k);F.next=(pc+size)>>>0;return st};
 F.has=a=>inF(a);
 F.data=a=>{const now=T.cy,l=a>>>4,dc=o.dcache();let rd;
  if(dc&&F.dc.has(l)){rd=F.dc.get(l);lru(F.dc,l,rd,8)}else if(l===F.db)rd=F.dbr;
  else{let s=Math.max(now,F.busy);if(F.pb>=0&&F.prd>now){F.pb=-1;s=Math.max(now,F.dbusy)}rd=s+W();F.busy=F.dbusy=rd;F.db=l;F.dbr=rd;if(dc)lru(F.dc,l,rd,8)}
  return Math.max(2,rd-now+1)};
 F.entry=(va,pc)=>{const now=T.cy;let rd=now;if(inF(va))rd=now+F.data(va)-2;F.q.length=0;F.next=-1;if(inF(pc)){word(pc>>>2,rd);F.next=pc}return 0};
 F.dma=a=>{const l=a>>>4;if(l===F.dl)return 1;F.dl=l;return W()+1};
 T.ifl=F;return F};
T.runEv=function(){const q=T.evq;while(q.length&&q[0].at<=T.cy){const e=q.shift();e.f()}};
 // ---- peripherals
 T.periph=[];T.regions=[];T.postHooks=[];T.tickers=[];T.levelers=[];
 T.attach=function(m){T.periph.push(m);for(const[lo,hi]of m.regions||[])T.regions.push({lo:lo>>>0,hi:hi>>>0,m});
  if(m.post)T.postHooks.push(m.post);if(m.tick)T.tickers.push(m.tick);if(m.level)T.levelers.push(m.level);return m};
 // kind: 'por' (power-on, the default) or an internal reset such as 'wdt': an internal reset keeps the time line (T.cy), RAM, the pin changes the
 // external parts have scheduled (schedExt) and whatever a peripheral keeps for that kind (the RTC keeps everything); see T.chipReset
 // Power-on: SRAM holds whatever its cells settle to, not zeros. A correct program never sees this (the C startup code copies .data and clears
 // .bss; locals are written before they are read), but one that reads a variable it never set gets garbage, as on a board. The pattern is
 // seeded (cfg.ramSeed), so every run of the same program sees the same values. cfg.ramZero keeps the old all-zero start (reference tests).
 T.ramSeed=(cfg.ramSeed||0x5EED1234)>>>0;
 T.ramZero=!!cfg.ramZero;
 const ramNoise=(a,seed)=>{if(T.ramZero){a.fill(0);return}let s=(seed>>>0)||1;for(let i=0;i<a.length;i+=4){s^=s<<13;s^=s>>>17;s^=s<<5;a[i]=s;a[i+1]=s>>>8;a[i+2]=s>>>16;a[i+3]=s>>>24}};
 T.reset=function(kind){kind=kind||'por';const por=kind=='por';T.resetKind=kind;T.resetReq=null;
  T.r.fill(0);T.N=T.Z=T.C=T.V=T.Q=0;T.GE=0;T.it=0;if(T.fpu)T.fpu.reset();T.ipsr=0;T.primask=0;T.halted=null;T.lastFault=null;if(por)T.cy=0;T.pend=[];T.act=[];T.ipr.fill(0);T.shp.fill(0);
  T.control=0;T.basepri=0;T.faultmask=0;T.excl=null;T.event=0;T.sleeping=null;T.locked=false;T.lp=null;T.inExec=false;T.pendImp=false;
  T.scb={vtor:0,prigroup:0,scr:0,ccr:STKRESET,shcsr:0,cfsr:0,hfsr:0,dfsr:0,mmfar:0,bfar:0,afsr:0};mpuReset();
  T.msp=(T.rd32(FB)&~3)|0;T.psp=0;T.r[13]=T.msp;const rv=T.rd32(FB+4);T.r[15]=rv&~1;T.tbit=rv&1;T.r[14]=-1;
  T.st={ctrl:0,load:0,val:0,flag:0,acc:0};T.dwt={demcr:0,ctrl:0,val:0,base:0,run:false};T.itm={ter:0,tpr:0,tcr:0};if(por||kind=='dpd'){ramNoise(T.ram,T.ramSeed);T.banks.forEach((b,i)=>ramNoise(b.data,T.ramSeed+i+1))}   // deep power-down cuts the power to RAM too
  T.nvEn=[0,0,0];T.nvPend=[0,0,0];T.evq=por?[]:T.evq.filter(e=>e.ext);
  for(const m of T.periph)if(m.reset)m.reset(kind);
  for(const f of T.postHooks)f();
  if(por)T.hz=T.sysclk?T.sysclk():0;else T.clkCheck()};   // an internal reset goes back to the reset clock
 T.load=function(bytes,addr){T.flash.fill(0xFF);for(let i=0;i<bytes.length;i++){const a=(addr==null?FB:addr)+i-FB;if(a>=0&&a<FS)T.flash[a]=bytes[i]}};
 // ---- memory bus
 const rdMem=(m,o,n)=>n==4?(m[o]|m[o+1]<<8|m[o+2]<<16|m[o+3]<<24)>>>0:n==2?m[o]|m[o+1]<<8:m[o];
 const wrMem=(m,o,n,v)=>{m[o]=v;if(n>1){m[o+1]=v>>8;if(n>2){m[o+2]=v>>16;m[o+3]=v>>24}}};
const inHi=a=>{for(const r of T.hiP)if((a-r[0])>>>0<r[1]-r[0])return true;return false};
 // Bit-banding (ARMv7-M / Cortex-M3 TRM "Bit-banding"): each word of the alias regions 0x2200_0000-0x23FF_FFFF and 0x4200_0000-0x43FF_FFFF stands for
 // one bit of the first 1 MB of SRAM (0x2000_0000) or of peripherals (0x4000_0000): alias = base + byte_offset x 32 + bit x 4. A read gives the bit
 // (0 or 1); a write sets or clears it with a read-modify-write of the target (bit 0 of the value written; the core does it as one locked transfer).
 // The target access has the size of the alias access (byte, halfword or word), so a word alias access reads and writes the whole target word: on a
 // peripheral that is a real read (its side effects happen) and a write of all the other bits as they were read, as on the real chip.
 const BB=cfg.bitband!==false,inBB=a=>BB&&((a-0x22000000)>>>0<0x2000000||(a-0x42000000)>>>0<0x2000000);
 const bbT=(a,n)=>{const base=a>=0x42000000?0x40000000:0x20000000,off=(a-(base+0x2000000))>>>0,byte=off>>>5,bit=(off>>>2)&7,al=byte&~(n-1);
  return{t:(base+al)>>>0,b:(byte-al)*8+bit}};
 const bbRd=(a,n)=>{const x=bbT(a,n);return(T.rd(x.t,n)>>>x.b)&1};
 const bbWr=(a,n,v)=>{const x=bbT(a,n),o=T.rd(x.t,n)>>>0,m=(1<<x.b)>>>0;T.wr(x.t,n,(v&1?o|m:o&~m)>>>0)};
 // UsageFault UNALIGNED: LDM / STM / LDRD / STRD / LDREX / STREX always (T.alignAll), LDR / STR / LDRH / STRH only with CCR.UNALIGN_TRP
 const unal=(a,n)=>{if(T.inExec&&n>1&&(a&(n-1))&&(T.alignAll||(T.scb.ccr&8)))T.usage(24,'an unaligned '+n+'-byte access to 0x'+a.toString(16).toUpperCase()+(T.alignAll?' by an instruction that needs word alignment (LDM, STM, LDRD, STRD, LDREX, STREX)':' with CCR.UNALIGN_TRP set'))};
 T.alignAll=false;
 // ---- MPU (ARMv7-M B3.5; cfg.mpu: the LPC1768 and the STM32F411 have one with 8 regions, the STM32F103 has none: its MPU registers read 0).
 // CTRL: ENABLE, HFNMIENA (also while priority < 0), PRIVDEFENA (background map for privileged code). A region: RBAR (base, VALID, REGION), RASR
 // (XN, AP, SRD, SIZE, ENABLE); the highest-numbered region that matches wins, a disabled subregion does not match. A data access an instruction
 // makes that the regions forbid is a MemManage fault (MMFSR.DACCVIOL, MMFAR = the address); an instruction fetch, IACCVIOL. The System space
 // (0xE0000000-0xE00FFFFF), vector fetches, exception stacking and DMA always use the default map here (MSTKERR / MUNSTKERR are not modelled).
 const MPUN=cfg.mpu?8:0;
 function mpuReset(){T.mpu={ctrl:0,rnr:0,rbar:new Array(8).fill(0),rasr:new Array(8).fill(0),on:false,ic:null}}
 mpuReset();
 const mpuLive=()=>{const m=T.mpu;return m.on&&T.inExec&&!T.quiet&&!T.peeking&&(T.execPrio()>=0||(m.ctrl&2))};
 // which region holds a: its number, or -1 (background)
 const mpuRegion=a=>{const m=T.mpu;for(let r=MPUN-1;r>=0;r--){const s=m.rasr[r];if(!(s&1))continue;const sz=(s>>>1)&31;if(sz<4)continue;
   const len=Math.pow(2,sz+1),base=sz>=31?0:((m.rbar[r]&~31)>>>0)-(((m.rbar[r]&~31)>>>0)%len),off=a-base;if(off<0||off>=len)continue;
   if(len>=256&&((s>>>8)&(1<<Math.floor(off/(len/8)))))continue;return r}return-1};
 // AP: 0 none, 1 privileged RW, 2 privileged RW + unprivileged RO, 3 RW, 4 reserved (none), 5 privileged RO, 6 and 7 RO
 const apOk=(ap,w,priv)=>ap==3||(ap==1&&priv)||(ap==2&&(priv||!w))||(!w&&(ap==6||ap==7||(ap==5&&priv)));
 const mpuData=(a,w,n)=>{if(a>=0xE0000000&&a<0xE0100000)return;const priv=!unpriv(),r=mpuRegion(a);
  if(r<0){if(priv&&(T.mpu.ctrl&4))return}else if(apOk((T.mpu.rasr[r]>>>24)&7,w,priv))return;
  T.flt={kind:4,bits:(1<<1)|(1<<7),addr:a>>>0,what:(w?'a write to ':'a read from ')+hx8(a)+(r<0?' outside every MPU region':' that MPU region '+r+' does not allow'+(priv?'':' to unprivileged code'))+' (MMFSR.DACCVIOL)'};throw FLT};
 // instruction fetch: the region must allow reading and not have XN; the last good range is remembered while nothing changes
 const mpuFetch=pc=>{const m=T.mpu,priv=!unpriv();if(m.ic&&pc>=m.ic.lo&&pc<m.ic.hi&&m.ic.priv===priv)return '';
  const r=mpuRegion(pc);let ok;if(r<0)ok=priv&&(m.ctrl&4);else{const s=m.rasr[r];ok=!(s&(1<<28))&&apOk((s>>>24)&7,false,priv)}
  if(!ok)return 'an instruction fetch from '+hx8(pc)+(r<0?' outside every MPU region':(m.rasr[r]&(1<<28)?' in MPU region '+r+', which is execute-never (XN)':' that MPU region '+r+' does not allow'))+' (MMFSR.IACCVIOL)';
  m.ic={lo:pc&~31,hi:(pc&~31)+32,priv};return ''};
 const mpuRd=a=>{if(!MPUN)return 0;const m=T.mpu,o=a-0xE000ED90;if(o==0)return MPUN<<8;if(o==4)return m.ctrl;if(o==8)return m.rnr;
  return o%8==4?((m.rbar[m.rnr]&~31)|m.rnr)>>>0:m.rasr[m.rnr]>>>0};   // RBAR / RASR and their aliases A1-A3
 const mpuWr=(a,v)=>{if(!MPUN)return;const m=T.mpu,o=a-0xE000ED90;v>>>=0;m.ic=null;
  if(o==4){m.ctrl=v&7;m.on=!!(v&1)}else if(o==8)m.rnr=v&7;
  else if(o%8==4){if(v&16)m.rnr=v&7;m.rbar[m.rnr]=(v&~31)>>>0}else if(o>=16)m.rasr[m.rnr]=v&0x173FFF3F};
 T.rd=function(a,n){a>>>=0;if(n>1&&(a&(n-1)))unal(a,n);if(T.mpu.on&&mpuLive())mpuData(a,false,n);
  if((a-RB)>>>0<RS)return rdMem(T.ram,a-RB,n);
  if(inBB(a))return bbRd(a,n);
  if((a-FB)>>>0<FS)return rdMem(T.flash,a-FB,n);
  if(AL>=0&&(a-AL)>>>0<FS)return rdMem(T.flash,a-AL,n);
  for(const b of T.banks)if((a-b.base)>>>0<b.size)return rdMem(b.data,a-b.base,n);
  if(a>=0x40000000||inHi(a))return T.prd(a,n);
  return T.berr(a,false,n)};
 T.wr=function(a,n,v){a>>>=0;if(n>1&&(a&(n-1)))unal(a,n);if(T.mpu.on&&mpuLive())mpuData(a,true,n);
  if((a-RB)>>>0<RS){wrMem(T.ram,a-RB,n,v);return}
  if(inBB(a)){bbWr(a,n,v);return}
  for(const b of T.banks)if((a-b.base)>>>0<b.size){wrMem(b.data,a-b.base,n,v);return}
  if(a>=0x40000000||inHi(a)){T.pwr(a,n,n==1?v&255:n==2?v&0xFFFF:v>>>0);return}
  if((a-FB)>>>0<FS||(AL>=0&&(a-AL)>>>0<FS)){if(T.flashWr)T.flashWr(a,n,v);return}   // the chip's flash interface decides (STM32F1: FPEC programming)
  T.berr(a,true,n)};
 T.rd32=a=>T.rd(a,4);T.fault=m=>{if(!T.halted)T.halted=m};   // stops the simulation: only for what the simulator cannot do
 // A bus error (nothing answers the address, or a peripheral refuses the access). Outside an instruction (a debugger view, a test) it does
 // nothing. During an instruction: a read is a precise BusFault (BFAR valid, the instruction is abandoned); a write goes through the write
 // buffer, so it is an imprecise BusFault that comes a little later (no BFAR), as on the Cortex-M3. T.quiet: stacking, vector fetch.
 const FLT={};T.flt=null;T.quiet=false;T.qerr=false;
 const hx8=v=>'0x'+(v>>>0).toString(16).toUpperCase().padStart(8,'0');
 T.berr=function(a,w,n){if(T.quiet){T.qerr=true;return 0}if(!T.inExec)return 0;
  if(w&&!(a>=0xE0000000&&a<0xE0100000)){T.scb.cfsr|=1<<10;T.pendImp=true;T.fltNote='write to '+hx8(a);return 0}   // the Private Peripheral Bus (SCS...) is strongly ordered: precise
  T.flt={kind:5,bits:(1<<9)|(1<<15),addr:a>>>0,what:(w?'write to ':'read from ')+hx8(a)+(a>=0xE000E000&&a<0xE000F000&&unpriv()?' by unprivileged code (CONTROL.nPRIV = 1)':'')};throw FLT};
 T.usage=function(bit,what){T.flt={kind:6,bits:1<<bit,what};throw FLT};
 // The debugger's view (T.peek): a read with no side effect at all. A status register is not cleared, a receive FIFO is not popped, nothing is
// reported and no fault is taken; every peripheral model checks T.peeking where its read changes something. T.mapped: does anything answer at a?
// The debugger's data breakpoints and data trace: T.watch([{lo, hi, r, w, cb}]) calls cb(a, n, isWrite, value) after every access by an
// instruction (not by DMA, not by the debugger) that touches [lo, hi); T.watch([]) removes them. The plain T.rd / T.wr run when there are none.
const rd0=T.rd,wr0=T.wr;T.watches=[];
T.watch=function(list){T.watches=list||[];const R=T.watches.filter(x=>x.r),W=T.watches.filter(x=>x.w);
 T.rd=R.length?function(a,n){const v=rd0(a,n);if(T.inExec){a>>>=0;for(const x of R)if(a<x.hi&&a+n>x.lo)x.cb(a,n,false,v)}return v}:rd0;
 T.wr=W.length?function(a,n,v){wr0(a,n,v);if(T.inExec){a>>>=0;for(const x of W)if(a<x.hi&&a+n>x.lo)x.cb(a,n,true,v)}}:wr0};
T.peeking=false;
T.peek=function(a,n){a>>>=0;n=n||4;const d=T.diag,ie=T.inExec;T.peeking=true;T.diag=()=>{};T.inExec=false;try{return T.rd(a,n)>>>0}catch(e){return 0}finally{T.peeking=false;T.diag=d;T.inExec=ie}};
T.mapped=function(a){a>>>=0;if((a-RB)>>>0<RS||(a-FB)>>>0<FS||(AL>=0&&(a-AL)>>>0<FS)||inBB(a))return true;for(const b of T.banks)if((a-b.base)>>>0<b.size)return true;
 if((a>=0xE000E000&&a<0xE000F000)||(a>=0xE0000000&&a<0xE0002000))return true;for(const g of T.regions)if(a>=g.lo&&a<g.hi)return true;return false};
T.rdQ=a=>{T.quiet=true;T.qerr=false;let v=0;try{v=T.rd(a,4)}finally{T.quiet=false}return v};
 T.wrQ=(a,v)=>{T.quiet=true;T.qerr=false;try{T.wr(a,4,v)}finally{T.quiet=false}return!T.qerr};
 // bus-master access for a block that moves data on its own (DMA): the same memory map as rd / wr, but an address that nothing answers, the System Control Space (the core's private bus)
 // or a write to flash is reported through T.merr (true after the call) instead of halting the CPU: the master gets an error response, like an AHB master on real silicon.
 T.merr=false;
 T.mrd=function(a,n){a>>>=0;T.merr=false;
  if((a-RB)>>>0<RS)return rdMem(T.ram,a-RB,n);
  if((a-FB)>>>0<FS)return rdMem(T.flash,a-FB,n);
  if(AL>=0&&(a-AL)>>>0<FS)return rdMem(T.flash,a-AL,n);
  for(const b of T.banks)if((a-b.base)>>>0<b.size)return rdMem(b.data,a-b.base,n);
  if(a>=0x40000000&&a<0xE0000000||inHi(a))for(const g of T.regions)if(a>=g.lo&&a<g.hi)return g.m.rd(a,n);
  T.merr=true;return 0};
 T.mwr=function(a,n,v){a>>>=0;T.merr=false;
  if((a-RB)>>>0<RS){wrMem(T.ram,a-RB,n,v);return}
  for(const b of T.banks)if((a-b.base)>>>0<b.size){wrMem(b.data,a-b.base,n,v);return}
  if(a>=0x40000000&&a<0xE0000000||inHi(a))for(const g of T.regions)if(a>=g.lo&&a<g.hi){g.m.wr(a,n,n==1?v&255:n==2?v&0xFFFF:v>>>0);return}
  T.merr=true};
 // peripheral window (0x4000_0000 and up): the System Control Space is the core's own, everything else is routed to attached modules
 T.prd=function(a,n){
  if(a>=0xE000E000&&a<0xE000F000){if(unpriv()&&T.inExec)return T.berr(a,false,n);return scsRd(a,n)}
  if(a>=0xE0001000&&a<0xE0002000)return dwtRd(a);
  if(a>=0xE0000000&&a<0xE0001000)return itmRd(a);
  if(T.busRd&&T.inExec&&!T.dmaAcc&&!T.peeking)T.busRd(a);   // a chip's bus timing for CPU reads of peripheral registers (LPC1768: the APB)
  for(const g of T.regions)if(a>=g.lo&&a<g.hi)return g.m.rd(a,n);
  return noPeriph(a,false,n)};
 T.pwr=function(a,n,v){
  if(a>=0xE000E000&&a<0xE000F000){if(unpriv()&&T.inExec&&!(a==0xE000EF00&&(T.scb.ccr&2)))return T.berr(a,true,n);scsWr(a,n,v);return}
  if(a>=0xE0001000&&a<0xE0002000){dwtWr(a,v>>>0);return}
  if(a>=0xE0000000&&a<0xE0001000){itmWr(a,n,v>>>0);return}
  for(const g of T.regions)if(a>=g.lo&&a<g.hi){g.m.wr(a,n,v);return}
  noPeriph(a,true,n)};
 const unpriv=()=>T.ipsr==0&&(T.control&1)!=0;
 // nothing answers: a peripheral of the chip that is not simulated is reported (and reads 0); the rest of the space is a bus error if the chip says so
 const noPeriph=(a,w,n)=>{for(const u of cfg.unmodelled||[])if(a>=u[0]&&a<u[1]){if(T.diag)T.diag('nomodel'+u[2],u[2]+' (at '+hx8(u[0])+') exists on this chip but PinForge does not simulate it yet: its registers read 0 and writes are ignored.');return 0}
  if(cfg.periphBusErr&&a<0xE0000000)return T.berr(a,w,n);
  for(const r of cfg.busErr||[])if(a>=r[0]&&a<r[1])return T.berr(a,w,n);   // address ranges where nothing answers on this chip (STM32F411: no FSMC)
  return 0};
 // ---- DWT cycle counter (ARMv7-M ARM C1.8; Cortex-M3 TRM): CYCCNT counts core clock cycles while DEMCR.TRCENA (bit 24) and DWT_CTRL.CYCCNTENA
 //      (bit 0) are both 1. While TRCENA is 0 the DWT is powered down: it reads 0 and ignores writes (reported). DWT_CTRL reads NUMCOMP = 4.
 const dwtCnt=()=>{const d=T.dwt;return(d.run?d.val+(T.cy-d.base):d.val)>>>0};
 const dwtSync=()=>{const d=T.dwt,on=!!((d.ctrl&1)&&((d.demcr>>>24)&1));if(on&&!d.run){d.base=T.cy;d.run=true}else if(!on&&d.run){d.val=dwtCnt();d.run=false}};
 const dwtRd=a=>{const d=T.dwt;if(!((d.demcr>>>24)&1))return 0;if(a==0xE0001000)return(0x40000000|d.ctrl)>>>0;if(a==0xE0001004)return dwtCnt();return 0};
 const dwtWr=(a,v)=>{const d=T.dwt;if(!((d.demcr>>>24)&1)){if(T.diag)T.diag('dwtoff','The DWT (at '+hx8(a)+') was written while CoreDebug->DEMCR bit 24 (TRCENA) is 0: the DWT is switched off and ignores writes. Set CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk first.');return}
  if(a==0xE0001000){d.ctrl=v&1;dwtSync()}else if(a==0xE0001004){d.val=v;d.base=T.cy}};
 // ---- ITM (ARMv7-M ARM C1.7, Instrumentation Trace Macrocell): a write to a stimulus port goes to the host (T.onItm: the debugger's "Debug (printf)"
 //      window) while DEMCR.TRCENA, TCR.ITMENA and the port's TER bit are set; a port then reads 1 (its FIFO is always ready). A debugger turns it on.
 const itmOn=()=>((T.dwt.demcr>>>24)&1)&&(T.itm.tcr&1);
 const itmRd=a=>{const o=a-0xE0000000;if(o<0x80)return itmOn()&&((T.itm.ter>>>(o>>2))&1)?1:0;if(o==0xE00)return T.itm.ter;if(o==0xE40)return T.itm.tpr;if(o==0xE80)return T.itm.tcr;if(o==0xFB4)return 1;return 0};
 const itmWr=(a,n,v)=>{const o=a-0xE0000000;if(o<0x80){const p=o>>2;if(itmOn()&&((T.itm.ter>>>p)&1)&&T.onItm)T.onItm(p,n==1?v&255:n==2?v&0xFFFF:v,n);return}
  if(o==0xE00)T.itm.ter=v;else if(o==0xE40)T.itm.tpr=v&0xF;else if(o==0xE80)T.itm.tcr=v&0x00FF3F1F};
 // ---- System Control Space: SysTick, NVIC, SCB subset
 const scsRd=(a,n)=>{
  if(a>=0xE000E010&&a<=0xE000E01C){const s=T.st;if(a==0xE000E010){const v=s.ctrl|(s.flag<<16);if(!T.peeking)s.flag=0;return v}if(a==0xE000E014)return s.load;if(a==0xE000E018)return s.val;return T.stCalib||0}   // CALIB: per chip (T.stCalib), 0 if the chip does not say
  if(a>=0xE000E400&&a<0xE000E460){let v=0;for(let i=0;i<n;i++)v|=T.ipr[a-0xE000E400+i]<<(8*i);return v>>>0}
  if(a>=0xE000ED18&&a<0xE000ED24){let v=0;for(let i=0;i<n;i++)v|=T.shp[a-0xE000ED18+i]<<(8*i);return v>>>0}
  if(a>=0xE000E100&&a<0xE000E10C)return T.nvEn[(a-0xE000E100)>>2];
  if(a>=0xE000E200&&a<0xE000E20C)return T.nvPend[(a-0xE000E200)>>2];
  if(a>=0xE000E300&&a<0xE000E30C){const w=(a-0xE000E300)>>2;let v=0;for(const e of T.act)if(e>=16&&((e-16)>>5)==w)v|=1<<((e-16)&31);return v>>>0}   // IABR: active
  if(a>=0xE000E280&&a<0xE000E28C)return T.nvPend[(a-0xE000E280)>>2];
  if(a>=0xE000E180&&a<0xE000E18C)return T.nvEn[(a-0xE000E180)>>2];
  if(a==0xE000E004)return Math.max(0,Math.ceil((T.cfg.irqCount||T.ipr.length)/32)-1);   // ICTR: interrupt lines in groups of 32
  if(a>=0xE000ED90&&a<0xE000EDBC)return mpuRd((a&~3)>>>0);
  const B=T.scb;
  if(a>=0xE000ED28&&a<0xE000ED2C)return(B.cfsr>>>(8*(a-0xE000ED28)))>>>0&(n==1?0xFF:n==2?0xFFFF:0xFFFFFFFF);   // CFSR, or MMFSR / BFSR / UFSR as bytes
  switch(a){
   case 0xE000ED00:return CPUID;
   case 0xE000ED04:{const b=T.best(true),pend=e=>T.pend.includes(e);let isr=0;for(let w=0;w<3;w++)if(T.nvPend[w])isr=1;
    return((pend(2)?1<<31:0)|(pend(14)?1<<28:0)|(pend(15)?1<<26:0)|(isr<<22)|((b?b[0]:0)<<12)|((T.act.length<=1)?1<<11:0)|T.ipsr)>>>0}
   case 0xE000ED08:return B.vtor;
   case 0xE000ED0C:return(0xFA050000|(B.prigroup<<8))>>>0;
   case 0xE000ED10:return B.scr;case 0xE000ED14:return B.ccr;
   case 0xE000ED24:{const act=e=>T.act.includes(e),pend=e=>T.pend.includes(e);
    return(B.shcsr&0x70000)|(act(4)?1:0)|(act(5)?2:0)|(act(6)?8:0)|(act(11)?0x80:0)|(act(12)?0x100:0)|(act(14)?0x400:0)|(act(15)?0x800:0)|(pend(6)?0x1000:0)|(pend(4)?0x2000:0)|(pend(5)?0x4000:0)|(pend(11)?0x8000:0)}
   case 0xE000EDFC:return T.dwt.demcr;
   case 0xE000ED2C:return B.hfsr;case 0xE000ED30:return B.dfsr;case 0xE000ED34:return B.mmfar;case 0xE000ED38:return B.bfar;case 0xE000ED3C:return B.afsr;
  }
  if(FPU){const U=T.fpu;switch(a){case 0xE000ED88:return U.cpacr;case 0xE000EF34:return U.fpccr;case 0xE000EF38:return U.fpcar;case 0xE000EF3C:return U.fpdscr;
   case 0xE000EF40:return 0x10110021;case 0xE000EF44:return 0x11000011}}   // MVFR0 / MVFR1: FPv4-SP (Cortex-M4 TRM)
  if(M4){const ID4={0xE000ED64:0x02112000,0xE000ED68:0x21232231};if(a in ID4)return ID4[a]}   // ID_ISAR1 / ID_ISAR2 of the Cortex-M4 (the DSP instructions)
  // ID registers (Cortex-M3 Technical Reference Manual; board-check lines R15-R27 compare them with a real chip)
  const ID={0xE000ED40:0x30,0xE000ED44:0x200,0xE000ED48:0x100000,0xE000ED4C:0,0xE000ED50:0x00100030,0xE000ED54:0,0xE000ED58:0x01000000,0xE000ED5C:0,
   0xE000ED60:0x01141110,0xE000ED64:0x02111000,0xE000ED68:0x21112231,0xE000ED6C:0x01111110,0xE000ED70:0x01310132};
  if(cfg.ids&&a in cfg.ids)return cfg.ids[a];   // a chip's own values, read from a real board
  if(a in ID)return ID[a];
  return 0};
 const scsWr=(a,n,v)=>{
  if(a>=0xE000E010&&a<=0xE000E01C){const s=T.st;if(a==0xE000E010)s.ctrl=v&7;else if(a==0xE000E014)s.load=v&0xFFFFFF;else if(a==0xE000E018){s.val=0;s.flag=0}return}
  if(a>=0xE000E400&&a<0xE000E460){for(let i=0;i<n;i++)T.ipr[a-0xE000E400+i]=(v>>>(8*i))&T.pmask;return}
  if(a>=0xE000ED18&&a<0xE000ED24){for(let i=0;i<n;i++)T.shp[a-0xE000ED18+i]=(v>>>(8*i))&T.pmask;return}
  if(a>=0xE000ED90&&a<0xE000EDBC){mpuWr((a&~3)>>>0,v);return}
  if(a>=0xE000E100&&a<0xE000E10C){T.nvEn[(a-0xE000E100)>>2]|=v;return}
  if(a>=0xE000E180&&a<0xE000E18C){T.nvEn[(a-0xE000E180)>>2]&=~v;return}
  if(a>=0xE000E200&&a<0xE000E20C){T.nvPend[(a-0xE000E200)>>2]|=v;return}
  if(a>=0xE000E280&&a<0xE000E28C){T.nvPend[(a-0xE000E280)>>2]&=~v;return}
  if(a==0xE000EDFC){T.dwt.demcr=(v&0x010F07F1)>>>0;dwtSync();return}
  if(a==0xE000EF00){const n=v&511;if(n<T.ipr.length){T.nvPend[n>>5]|=1<<(n&31);sevOnPend()}return}   // STIR: software trigger
  const B=T.scb;
  if(a>=0xE000ED28&&a<0xE000ED2C){B.cfsr=(B.cfsr&~((v<<(8*(a-0xE000ED28)))>>>0))>>>0;return}   // write 1 to clear
  switch(a){
   case 0xE000ED04:if(v&(1<<31))T.raise(2);if(v&(1<<28))T.raise(14);if(v&(1<<27))unpend(14);if(v&(1<<26))T.raise(15);if(v&(1<<25))unpend(15);return;
   case 0xE000ED08:B.vtor=v&0x3FFFFF80;return;
   case 0xE000ED0C:if((v>>>16)!=0x05FA){if(T.diag)T.diag('aircrkey','SCB->AIRCR was written without the key 0x05FA in bits 31:16: the write is ignored (NVIC_SystemReset() and NVIC_SetPriorityGrouping() add it).');return}
    B.prigroup=(v>>8)&7;if(v&4){if(T.chipReset)T.chipReset(0,'sys');else T.resetReq='sys'}   // SYSRESETREQ: a system reset, done between instructions
    if(v&3&&T.diag)T.diag('aircrdbg','SCB->AIRCR VECTRESET / VECTCLRACTIVE are for a debugger only (the Cortex-M3 manual: UNPREDICTABLE otherwise): ignored. Use SYSRESETREQ (bit 2), as NVIC_SystemReset() does.');return;
   case 0xE000ED10:B.scr=v&0x16;return;
   case 0xE000ED14:B.ccr=v&0x31B;return;
   case 0xE000ED88:if(FPU)T.fpu.cpacr=(v&0x00F00000)>>>0;return;
   case 0xE000EF34:if(FPU)T.fpu.fpccr=(v&0xC000017B)>>>0;return;
   case 0xE000EF38:if(FPU)T.fpu.fpcar=(v&~7)>>>0;return;
   case 0xE000EF3C:if(FPU)T.fpu.fpdscr=(v&0x07C00000)>>>0;return;
   case 0xE000ED24:B.shcsr=(B.shcsr&~0x70000)|(v&0x70000);return;
   case 0xE000ED2C:B.hfsr&=~v;return;case 0xE000ED30:B.dfsr&=~v;return;case 0xE000ED34:B.mmfar=v>>>0;return;case 0xE000ED38:B.bfar=v>>>0;return;case 0xE000ED3C:B.afsr&=~v;return;
  }};
 // ---- pending / NVIC
 T.prio=function(e){if(e==1)return-3;if(e==2)return-2;if(e==3)return-1;return e<16?T.shp[e-4]&T.pmask:T.ipr[e-16]&T.pmask};
 // AIRCR.PRIGROUP splits a priority into the group (pre-emption) part and the subpriority: only the group part decides pre-emption
 T.grp=p=>p<0?p:p&((0xFF<<(T.scb.prigroup+1))&0xFF);
 // execution priority: the most urgent active exception, BASEPRI, PRIMASK (0) and FAULTMASK (-1); 256 = thread mode, nothing masked
 T.execPrio=function(noPrimask){let p=256;for(const e of T.act){const g=T.grp(T.prio(e));if(g<p)p=g}
  if(T.basepri){const b=T.grp(T.basepri&T.pmask);if(b<p)p=b}if(T.primask&&!noPrimask&&p>0)p=0;if(T.faultmask&&p>-1)p=-1;return p};
 // the most urgent pending exception as [number, priority]: system exceptions in T.pend, interrupts pending AND enabled in the NVIC.
 // Order: priority (group first, then subpriority: the same as comparing the whole value), then the lower exception number.
 T.best=function(){let be=0,bp=1e9;for(const e of T.pend){const p=T.prio(e);if(p<bp||(p==bp&&e<be)){bp=p;be=e}}
  for(let w=0;w<3;w++){let m=(T.nvPend[w]&T.nvEn[w])>>>0;while(m){const b=31-Math.clz32(m&-m);m=(m&~(1<<b))>>>0;const e=16+w*32+b,p=T.prio(e);if(p<bp||(p==bp&&e<be)){bp=p;be=e}}}
  return be?[be,bp]:null};
 T.level=function(){for(const f of T.levelers)f()};
 const sevOnPend=()=>{if(T.scb.scr&16)T.event=1};
 const unpend=e=>{const i=T.pend.indexOf(e);if(i>=0)T.pend.splice(i,1)};
 T.raise=function(exc){if(!T.pend.includes(exc)){T.pend.push(exc);sevOnPend()}};
 T.irq=function(n){if(T.act.indexOf(16+n)>=0)return;   // a handler is running: a still-asserted level line re-pends on exception return (exret calls T.level), not meanwhile
  const w=n>>5,b=1<<(n&31);if(!(T.nvPend[w]&b))sevOnPend();T.nvPend[w]|=b};
 T.checkIrq=function(){};   // kept for callers: pending interrupts now stay in the NVIC (ISPR shows them) until they are taken
 // ---- time
 // In Deep-sleep / Power-down (T.lp) the clocks stop: SysTick and the peripherals stand still, except a module whose runsIn(lp) says it runs on
 T.adv=function(c){T.cy+=c;if(T.evq.length&&T.evq[0].at<=T.cy)T.runEv();const s=T.st;
  if(T.lp){for(const m of T.periph)if(m.tick&&m.runsIn&&m.runsIn(T.lp))m.tick(c);return}
  if(s.ctrl&1){s.acc+=c;const div=(s.ctrl&4)?1:8;if(s.acc>=div){let n=div===1?s.acc:(s.acc>>>3);s.acc-=n*div;   // n SysTick clocks: a reload takes one, a run of k decrements at once
   while(n>0){if(s.val==0){if(s.load==0)break;s.val=s.load;n--;continue}const k=n<s.val?n:s.val;s.val-=k;n-=k;if(s.val==0){s.flag=1;if(s.ctrl&2)T.raise(15)}}}}
  for(const f of T.tickers)f(c)};
 // ---- exceptions
T.xpsr=()=>((T.N<<31)|(T.Z<<30)|(T.C<<29)|(T.V<<28)|(T.Q<<27)|(T.tbit<<24)|(T.GE<<16)|((T.it&3)<<25)|((T.it>>2)<<10)|T.ipsr)>>>0;
T.setx=function(x){T.N=x>>>31;T.Z=(x>>>30)&1;T.C=(x>>>29)&1;T.V=(x>>>28)&1;T.Q=(x>>>27)&1;if(DSP)T.GE=(x>>>16)&15;T.it=((x>>>25)&3)|(((x>>>10)&0x3F)<<2);T.ipsr=x&0x1FF;T.tbit=(x>>>24)&1};
// ---- stack pointers
const useP=()=>T.ipsr==0&&(T.control&2)!=0;
T.spOut=()=>{if(useP())T.psp=T.r[13];else T.msp=T.r[13]};
T.spIn=()=>{T.r[13]=useP()?T.psp:T.msp};
T.getSP=w=>{T.spOut();return w?T.psp:T.msp};
T.setSP=(w,v)=>{T.spOut();if(w)T.psp=(v&~3)|0;else T.msp=(v&~3)|0;T.spIn()};
// ---- exception entry (ARMv7-M PushStack + ExceptionTaken). ret: the address stacked as the return address
const lockup=why=>{T.locked=true;T.r[15]=-2;if(T.diag)T.diag('lockup','The core locked up: '+why+'. On a Cortex-M3 it stops executing until a reset (the watchdog, if it runs, resets the chip).')};
T.enter=function(exc,ret){if(ret===undefined)ret=T.r[15];
 const thread=T.ipsr==0,psp=useP(),B=T.scb;let sp=T.r[13]>>>0;
 // CONTROL.FPCA (the code uses the FPU): the extended frame, S0-S15 and FPSCR after the 8 words, 0x68 bytes, always 8-byte aligned
 const ext=FPU&&(T.control&4)?1:0,fsz=ext?0x68:0x20;
 const pad=((B.ccr&0x200)||ext)&&(sp&4)?1:0,fp=((sp-fsz)&~(pad?4:0))>>>0;   // CCR.STKALIGN: the frame starts on an 8-byte boundary, xPSR bit 9 records the padding
 const f=[T.r[0],T.r[1],T.r[2],T.r[3],T.r[12],T.r[14],ret,(T.xpsr()&~0x200)|(pad<<9)];let stkerr=false;
 for(let i=0;i<8;i++)if(!T.wrQ(fp+i*4,f[i]))stkerr=true;
 if(ext){const U=T.fpu;
  if(!(U.fpccr&0x40000000)){for(let i=0;i<16;i++)if(!T.wrQ(fp+32+i*4,U.S[i]))stkerr=true;if(!T.wrQ(fp+96,U.fpscr))stkerr=true;if(!T.legacyTiming)T.adv(17)}   // FPCCR.LSPEN = 0: saved now (17 cycles more, NUCLEO-F411RE part 2 X10)
  else{const ep=T.execPrio(),rdy=(e,bit)=>(B.shcsr&(1<<bit))&&ep>T.grp(T.prio(e))?1:0;U.fpcar=(fp+32)>>>0;   // FPCCR: LSPACT, USER, THREAD, HFRDY, MMRDY, BFRDY (UpdateFPCCR)
   U.fpccr=((U.fpccr&~0x17B)|1|(thread&&(T.control&1)?2:0)|(thread?8:0)|(ep>-1?16:0)|(rdy(4,16)<<5)|(rdy(5,17)<<6))>>>0}}   // lazy: space reserved, saved by the handler's first FP instruction (FPCCR.LSPACT)
 T.r[13]=fp|0;T.spOut();
 T.r[14]=(thread?(psp?-3:-7):-15)-(ext?16:0);   // EXC_RETURN 0xFFFFFFFD / 0xFFFFFFF9 / 0xFFFFFFF1 (bit 4 clear: 0xFFFFFFED / E9 / E1 with the extended frame)
 T.ipsr=exc;T.control&=~6;T.spIn();T.act.push(exc);unpend(exc);T.it=0;T.excl=null;
 const v=T.rdQ((B.vtor+exc*4)>>>0);
 if(T.qerr){if(exc==3){lockup('the HardFault vector could not be read');return}B.hfsr|=2;T.act.pop();T.ipsr=0;T.enter(3,ret);return}   // HFSR.VECTTBL
 T.r[15]=v&~1;T.tbit=v&1;T.lsq=0;
 const fx=T.ifl?T.ifl.entry((B.vtor+exc*4)>>>0,v&~1):0;
 if(stkerr){B.cfsr|=1<<12;T.raise(5);if(T.diag)T.diag('stkerr','The exception stack frame could not be written at '+hx8(fp)+' (the stack pointer points where there is no memory): BFSR.STKERR, a BusFault follows.')}
 T.adv(12+fx)};
// ---- exception return: EXC_RETURN loaded into the PC in handler mode (BX, POP / LDM, LDR)
T.exret=function(er){er>>>=0;const B=T.scb,others=T.act.length-1,ext=FPU&&!(er&0x10),eb=FPU?(er|0x10)>>>0:er,toThread=eb!=0xFFFFFFF1,psp=eb==0xFFFFFFFD;
 if((eb!=0xFFFFFFF1&&eb!=0xFFFFFFF9&&eb!=0xFFFFFFFD)||(!toThread&&others==0)||(toThread&&others>0&&!(B.ccr&1)))T.usage(18,'an exception return with EXC_RETURN '+hx8(er)+' that does not fit the active exceptions');
 T.spOut();const done=T.act.pop();if(done!=2)T.faultmask=0;
 // a write that cleared this handler's interrupt flag as (almost) its last instruction is still in the bus's write buffer when the handler
 // returns: the line is still up, so the interrupt pends again and the handler runs twice (T.wb, set by the chip; NUCLEO-F411RE part 3 R11 / R13 / P4)
 if(T.wb&&T.wb.e===done&&T.cy-T.wb.cy<=T.wbLag){const n=done-16;T.nvPend[n>>5]|=1<<(n&31);if(T.wbDbg)T.wbDbg(done,T.cy-T.wb.cy,1)}else if(T.wb&&T.wbDbg&&T.wb.e===done)T.wbDbg(done,T.cy-T.wb.cy,0);T.wb=null;
 // tail-chaining (Cortex-M4, NUCLEO-F411RE part 2 X13-X16): an exception that is pending and would pre-empt the code we return to is taken at once,
 // without unstacking and stacking again: the frame stays, the new handler starts 6 cycles later with the same EXC_RETURN
 if(M4&&!T.legacyTiming&&(T.pend.length||T.nvPend[0]|T.nvPend[1]|T.nvPend[2])){const b=T.best();if(b&&b[0]>=11&&T.grp(b[1])<T.execPrio()){const e=b[0];
   if(e>=16)T.nvPend[(e-16)>>5]&=~(1<<((e-16)&31));T.ipsr=e;T.act.push(e);unpend(e);T.it=0;T.excl=null;T.r[14]=er|0;T.control&=~4;T.spIn();
   const v=T.rdQ((B.vtor+e*4)>>>0);T.r[15]=v&~1;T.tbit=v&1;T.lsq=0;const fx=T.ifl?T.ifl.entry((B.vtor+e*4)>>>0,v&~1):0;T.adv(6-T.exretBx+fx);T.level();return}}   // 6 including the returning BX
 T.ipsr=0;if(toThread)T.control=(T.control&~2)|(psp?2:0);   // FAULTMASK clears on return from any handler but NMI
 let sp=(psp?T.psp:T.msp)>>>0;const f=[];let bad=false;for(let i=0;i<8;i++){f.push(T.rdQ(sp+i*4)|0);if(T.qerr)bad=true}
 if(FPU){const U=T.fpu;if(ext){if(U.fpccr&1)U.fpccr=(U.fpccr&~1)>>>0;   // the handler never used the FPU: S0-S15 still hold the interrupted code's values
   else{for(let i=0;i<16;i++){U.S[i]=T.rdQ(sp+32+i*4);if(T.qerr)bad=true}U.fpscr=T.rdQ(sp+96)&0xF7C0009F;if(T.qerr)bad=true;if(!T.legacyTiming)T.adv(17)}}   // unstacked: 17 cycles more (part 2 X9, X12)
  T.control=(T.control&~4)|(ext?4:0)}   // CONTROL.FPCA = NOT(EXC_RETURN[4])
 sp=(sp+(ext?0x68:32)+((f[7]>>>9)&1?4:0))>>>0;if(psp)T.psp=sp|0;else T.msp=sp|0;
 T.r[0]=f[0];T.r[1]=f[1];T.r[2]=f[2];T.r[3]=f[3];T.r[12]=f[4];T.r[14]=f[5];T.r[15]=f[6]&~1;T.setx(f[7]>>>0);
 if(!toThread&&T.ipsr==0)T.ipsr=T.act.length?T.act[T.act.length-1]:0;   // a frame that does not hold the IPSR it should: keep the mode consistent
 if(toThread)T.ipsr=0;T.spIn();T.excl=null;T.adv(M4&&!T.legacyTiming?7-T.exretBx:12);T.level();   // Cortex-M4: 7 cycles including the BX that returns (measured: NUCLEO-F411RE part 1 E2-E6, part 2 X3-X15)
 if(bad){B.cfsr|=1<<11;T.raise(5)}
 if(toThread&&!T.act.length&&(B.scr&2))T.sleep('wfi')};   // SCR.SLEEPONEXIT: back to sleep instead of to the thread code
// BX, BLX, POP {pc}, LDR pc, LDM {pc}: interworking branch (bit 0 = Thumb state; 0 means INVSTATE on the next instruction); an EXC_RETURN in handler mode
T.exretBx=0;T.bx=function(a){if(T.ipsr&&(a>>>0)>=0xF0000000){T.exret(a);return}T.r[15]=a&~1;T.tbit=a&1};
T.bw=function(a){T.r[15]=a&~1};   // ADD / MOV to the PC: a plain branch
// ---- faults: a configurable fault is taken if it is enabled (SHCSR) and can pre-empt, otherwise it escalates to HardFault (HFSR.FORCED);
// a fault that cannot pre-empt even as HardFault (in NMI / HardFault, or FAULTMASK) locks the core up. ret: the faulting instruction.
const FNAME={4:'MemManage',5:'BusFault',6:'UsageFault'};
T.lastFault=null;   // the debugger's account of the last fault: {kind, e (the exception taken), ret, what, addr, cy}
T.takeFault=function(kind,bits,ret,what,addr){const B=T.scb;
 B.cfsr|=bits;if(bits&(1<<15))B.bfar=addr>>>0;if(bits&(1<<7))B.mmfar=addr>>>0;
 let e=kind;if(e!=3&&!(B.shcsr&(1<<(12+e))&&T.grp(T.prio(e))<T.execPrio()))e=3;
 if(e==3&&T.execPrio()<=-1){T.lastFault={kind,e:0,ret:ret>>>0,what,addr:addr==null?null:addr>>>0,cy:T.cy,lockup:true};lockup((FNAME[kind]||'HardFault')+' ('+what+') inside a handler that runs at priority -1 or above');return}
 if(e==3&&kind!=3)B.hfsr|=1<<30;
 T.lastFault={kind,e,ret:ret>>>0,what,addr:addr==null?null:addr>>>0,cy:T.cy};
 if(T.diag)T.diag('flt'+kind+'_'+(ret>>>0),(e==3?'HardFault':FNAME[e])+': '+what+' by the instruction at '+hx8(ret)+(e==3&&kind!=3?' ('+FNAME[kind]+' is not enabled in SHCSR, so it escalates)':'')+
  ': CFSR '+hx8(B.cfsr)+', HFSR '+hx8(B.hfsr)+(bits&(1<<15)?', BFAR '+hx8(B.bfar):'')+(bits&(1<<7)?', MMFAR '+hx8(B.mmfar):'')+'. The program\'s '+(e==3?'HardFault':FNAME[e])+'_Handler runs now, as on a board.');
 unpend(e);T.enter(e,ret)};
// ---- sleep (WFI / WFE / SLEEPONEXIT); the chip decides the mode (Sleep, Deep-sleep, Power-down...) through T.onSleep
T.sleep=function(kind){T.sleeping=kind;T.lp=null;if(T.onSleep){const m=T.onSleep();T.lp=m&&m!='sleep'?m:null}T.stopAt=T.lp=='stop'?T.cy:null};
const wakes=()=>{const b=T.best();if(b&&T.wakeOk&&!T.wakeOk(b[0]))return false;
 if(T.sleeping=='wfe'&&T.event){T.event=0;return true}
 return!!b&&T.grp(b[1])<T.execPrio(T.sleeping=='wfi')};   // WFI also wakes for an interrupt that PRIMASK holds off (it is then not taken)
// ---- ALU helpers
const cond=c=>{switch(c){case 0:return T.Z;case 1:return!T.Z;case 2:return T.C;case 3:return!T.C;case 4:return T.N;case 5:return!T.N;case 6:return T.V;case 7:return!T.V;case 8:return T.C&&!T.Z;case 9:return!T.C||T.Z;case 10:return T.N==T.V;case 11:return T.N!=T.V;case 12:return!T.Z&&T.N==T.V;case 13:return T.Z||T.N!=T.V;default:return 1}};
const nz=v=>{T.N=v>>>31;T.Z=v==0?1:0;return v};
const awc=(a,b,c,s)=>{const u=(a>>>0)+(b>>>0)+c,r=u|0;if(s){T.N=r>>>31;T.Z=r==0?1:0;T.C=u>0xFFFFFFFF?1:0;T.V=((~(a^b)&(a^r))>>>31)}return r};
let sc=0;
const shift=(v,ty,n,ci)=>{sc=ci;v|=0;if(n==0)return v;switch(ty){case 0:if(n>32){sc=0;return 0}sc=n==32?v&1:(v>>>(32-n))&1;return n==32?0:v<<n;case 1:if(n>32){sc=0;return 0}sc=(v>>>(n-1))&1;return n==32?0:v>>>n;case 2:if(n>=32){sc=v>>>31;return v>>31}sc=(v>>(n-1))&1;return v>>n;default:n&=31;if(n==0){sc=v>>>31;return v}sc=(v>>>(n-1))&1;return(v>>>n)|(v<<(32-n))}};
const rrx=(v,ci)=>{sc=v&1;return(v>>>1)|(ci<<31)};
const sx=(v,b)=>(v<<(32-b))>>(32-b);
const expand=(i,i3,i8)=>{const x=(i<<11)|(i3<<8)|i8;if((x>>10)==0){switch((x>>8)&3){case 0:return i8;case 1:return(i8<<16)|i8;case 2:return(i8<<24)|(i8<<8);default:return i8*0x01010101|0}}const u=0x80|(x&0x7F),r=x>>7;sc=(((u>>>r)|(u<<(32-r)))>>>31)&1;return((u>>>r)|(u<<(32-r)))|0};
T.un=function(h,h2,a){if(DSP&&h2>=0&&DSP(h,h2))return;T.undef(h,h2)};   // Cortex-M4: the DSP instructions live where the Cortex-M3 has none
T.undef=function(h,h2){T.usage(16,'the instruction 0x'+h.toString(16).toUpperCase()+(h2>=0?' 0x'+h2.toString(16).toUpperCase().padStart(4,'0'):'')+' is undefined on the '+CORE+(FPU?'F':'')+' (if your compiler made it, PinForge may not support it yet: please report it)')};
// ---- step
const IDLE=4;   // cycles per step while the core sleeps or is locked up: the same cost as a busy-wait loop, and wake-up is that exact
// in a deep low-power mode (T.lp; the chip sets T.lpSkip) nothing but scheduled events can happen: go straight to the next one (at most 2^16 cycles,
// so that a host polling the pins between steps still sees them in time)
const lpStep=()=>{const q=T.evq;const d=q.length?q[0].at-T.cy:65536;return Math.max(IDLE,Math.min(65536,d))};
// The page's run loop, inside the emulator: up to `want` cycles, T.setPin every 1024 instructions, and back after `ms` of wall time.
// (Called once per 10 ms tick: the loop then stays in this copy of the code, which V8 keeps monomorphic; see pfEngine in boards.js.)
T.runFor=function(want,ms,w0){const c0=T.cy;let n=0;while(T.cy-c0<want&&!T.halted){T.step();if(!(++n&1023)){T.setPin();if(performance.now()-w0>ms)break}}};
T.step=function(){
 if(T.halted)return 0;
 if(T.resetReq){T.reset(T.resetReq);return 1}   // requested inside an instruction (watchdog time-out, SYSRESETREQ): done between instructions
 if(T.locked||T.lp=='dpd'){if(T.lp=='dpd'&&T.dpdWake&&T.dpdWake()){T.reset('dpd');return 1}const c=T.lpSkip&&T.lp?lpStep():IDLE;T.adv(c);return c}
 if(T.pendImp){T.pendImp=false;T.raise(5);if(T.diag)T.diag('impr','BusFault (imprecise): a '+T.fltNote+' got an error response (BFSR.IMPRECISERR). The Cortex-M3 reports a failed write a few instructions later, without the address.')}
 if(T.sleeping){if(!wakes()){const c=T.lpSkip&&T.lp?lpStep():IDLE;T.adv(c);return c}T.sleeping=null;const lp=T.lp;T.lp=null;if(T.onWake)T.onWake(lp)
  // STM32 Stop: the core clock is off, so the DWT cycle counter stands still through Stop and the wake-up (NUCLEO-F411RE board part 3 P7: 112 cycles)
  if(lp=='stop'&&T.stopAt!=null&&T.dwt.run)T.dwt.base+=T.cy-T.stopAt;T.stopAt=null}
 if(T.pend.length||T.nvPend[0]|T.nvPend[1]|T.nvPend[2]){const b=T.best();
  if(b&&T.grp(b[1])<T.execPrio()){const e=b[0];if(e>=16)T.nvPend[(e-16)>>5]&=~(1<<((e-16)&31));
   if(e==5&&!(T.scb.shcsr&(1<<17))){unpend(5);T.takeFault(5,0,T.r[15],'a bus error ('+(T.fltNote||'stacking')+')');return 12}   // a pending BusFault that is not enabled escalates when it comes
   T.enter(e);return 12}}
 const r=T.r,pc=r[15]>>>0;
 if(!T.tbit){T.takeFault(6,1<<17,pc,'execution with the Thumb bit (EPSR.T) clear: a branch to an even address or a vector without bit 0');return 12}
 if((pc>=0x40000000&&pc<0x60000000)||pc>=0xE0000000){T.takeFault(4,1,pc,'an instruction fetch from '+hx8(pc)+', which is execute-never memory (peripherals / system)');return 12}
 if(T.mpu.on&&(T.execPrio()>=0||(T.mpu.ctrl&2))){const why=mpuFetch(pc);if(why){T.takeFault(4,1,pc,why);return 12}}
 const h=T.rdQ(pc)&0xFFFF;if(T.qerr){T.takeFault(5,1<<8,pc,'an instruction fetch from '+hx8(pc)+' where there is no memory');return 12}
 let c=1;
 const big=(h>>11)>=0x1D;let h2=-1;if(big)h2=T.rd(pc+2,2);
 const size=big?4:2,pc4=pc+4;
 if(T.ifl!==null){const sh=T.ifl.sh,L=pc>>>sh;if(T.ifl.every||L!==T.ifl.cur||((pc+size-1)>>>sh)!==L){const s=T.ifl.go(pc,size);if(s>0)T.adv(s)}}   // flash wait states (chips with a flash timing model)
 if(T.it&0xF){const cc=T.it>>4;let ok=cond(cc);
  const adv=()=>{T.it=(T.it&7)==0?0:((T.it&0xE0)|((T.it<<1)&0x1F))};
  if(!ok){r[15]=pc+size;adv();T.lsq=0;T.adv(1);return 1}
  const it0=T.it;c=run(h,h2,pc,pc4,size,true);if(c<0){T.it=it0;return 12}if((h&0xFF00)!=0xBF00||(h&0xF)==0)adv();T.adv(c);post();return c}
 c=run(h,h2,pc,pc4,size,false);if(c<0)return 12;T.adv(c);post();return c};
// runs one instruction; a fault inside it (T.flt) abandons it: the PC goes back to it and the fault is taken (returns -1)
const run=(h,h2,pc,pc4,size,inIT)=>{T.inExec=true;try{return T.exec(h,h2,pc,pc4,size,inIT)}catch(x){if(x!==FLT)throw x;T.inExec=false;T.alignAll=false;const f=T.flt;T.flt=null;T.r[15]=pc|0;
  if(f.kind==3){if(f.dbg){T.scb.hfsr|=1<<31;T.scb.dfsr|=2}T.takeFault(3,0,pc,f.what);return-1}
  T.takeFault(f.kind,f.bits,pc,f.what,f.addr);return-1}finally{T.inExec=false}};
// after an instruction: an SVC is taken at once (or escalates to HardFault if it cannot pre-empt)
const post=()=>{if(T.svcReq){T.svcReq=false;const ret=T.r[15];if(T.grp(T.prio(11))<T.execPrio())T.enter(11,ret);else{T.scb.hfsr|=1<<30;T.takeFault(3,0,ret,'SVC while its priority cannot pre-empt (in a handler of the same or higher priority, or with PRIMASK set)')}}};
T.exec=function(h,h2,pc,pc4,size,inIT){const r=T.r,S=!inIT;let c=1;r[15]=pc+size;
 const pq=T.lsq,pk=T.lsk,pr=T.lsr;T.lsq=0;T.pq=pq;
 const inRam=a=>a>=RB&&a<RB+RS,ramCode=inRam(pc);
 const rg=n=>n==15?(pc4|0):r[n];
 // cycles of a single LDR / STR (ARM Cortex-M3 / M4 TRM, checked on an LPC1768 board, 27 Dec 2026, N300-N329): neighbouring loads pipeline
 // their address and data phases (1 cycle each after the first) when both go to memory that answers at once (SRAM, GPIO, the PPB) on the same
 // side (PPB or not); a load right after a store, or whose address comes from the load before it, takes 2; a store takes 1 (write buffer),
 // 2 right after a load from the other side, and 2 to flash or a peripheral. Loads from flash go through the chip's flash timing (T.ifl).
 // Part 4 (N901-N952): a store with a register offset takes 2; a load after a load that wrote back its base register (LDR [Rn], #4) takes 2;
 // a load from the word the store just before it wrote waits one more cycle (the write buffer); code running from the RAM that the access
 // goes to shares it with the instruction fetch: every other store or single-cycle load there costs one more.
 const ramHit=(a,cost)=>{if(ramCode&&inRam(a)){T.rcq^=1;return cost+T.rcq}return cost};
 const lsT=(L,a,dep,rt,ro,wm)=>{if(T.legacyTiming)return 2;const k=a>=0xE0000000?3:(a>=0x10000000&&a<0x1FFF0000)||(a>=0x20000000&&a<0x40000000)||(T.fastIO&&a>=T.fastIO[0]&&a<T.fastIO[1])?1:0;T.lsq=L?1:2;T.lsk=k;T.lsr=(1<<rt)|(wm||0);
  // Cortex-M4 on the STM32F411 (board part 2 M9, M10, M31, G1-G4): the AHB1 peripherals (GPIO) answer like SRAM (T.fastIO); a load right after a store
  // takes 3 in SRAM but pipelines (1) to GPIO; a store right after an SRAM load costs nothing more
  if(M4&&k==1){if(L){if(pq==2)return inRam(a)&&inRam(T.lsa*4)?3:pk==1?1:2}else if(pq==1&&pk==1&&inRam(a)&&!ro){T.lsa=a>>>2;return 0}}
  if(L){if(k==0&&T.ifl!==null&&T.ifl.has(a))return T.ifl.data(a);if(pq==2&&(a>>>2)===T.lsa)return 3;const c1=k&&pq==1&&pk==k&&!(dep&pr)?1:2;return c1==1?ramHit(a,1):c1}
  T.lsa=a>>>2;return k==0||ro?ramHit(a,2):pq==1&&pk!=k?ramHit(a,2):ramHit(a,1)};
 // a load reads in its data phase, its last cycle: the cycles before it pass first (two SysTick reads in a row differ by 1, board N100)
 const ldT=(a,dep,rt,wm)=>{if(T.legacyTiming)return 2;const k=lsT(1,a,dep,rt,0,wm);if(k>1)T.adv(k-1);return rt==15?4:1};   // a load into the PC refills the pipeline: + 3 (TRM: LDR PC at least 5)
 const ldst=(L,n,sg,a,rt,dep,ro)=>{if(L){c=ldT(a,dep,rt);let v=T.rd(a,n);if(sg)v=n==1?sx(v,8):sx(v,16);if(rt==15){T.bx(v|0)}else r[rt]=v|0}else{T.wr(a,n,r[rt]);c=lsT(0,a,dep,rt,ro)}};
 // a taken branch: 1 + P, P = 1 for a branch with an immediate target (board N103, N106), 1 more when the target is a 32-bit instruction that starts
 // in the middle of a word and is not in flash (two fetches; a flash line holds both halves: N904 against N942)
 const brT=t=>{if(T.legacyTiming)return 3;
  if(M4&&inRam(t>>>0)){T.inExec=false;const w=T.rdQ((t&~1)>>>0)&0xF800;T.inExec=true;return w>=0xE800?4:3}   // Cortex-M4 code in SRAM (S-bus): a taken branch costs 1 more, 2 more onto a 32-bit instruction (NUCLEO-F411RE part 2 S1-S4)
  if(!(t&2)||(!M4&&T.ifl!==null&&T.ifl.has(t)))return 2;   // the Cortex-M4 pays it in flash too (NUCLEO-F411RE part 1 C5, C6: a loop on a mul.w at a halfword address)
 T.inExec=false;const w=T.rdQ(t>>>0)&0xF800;T.inExec=true;return w>=0xE800?3:2};   // read like an instruction fetch (no data-access checks)
 // a load-multiple from where the store just before it wrote waits for the write buffer (POP right after PUSH: N903, N932)
 const lmT=(a,n)=>!T.legacyTiming&&!M4&&pq==2&&T.lsa-(a>>>2)>=0&&T.lsa-(a>>>2)<n?1:0;   // not on the Cortex-M4 (board part 2 M19)
 if(!(size==4)){
  const t=h>>11;
  if(t<3){const rd=h&7,rm=(h>>3)&7,im=(h>>6)&31;let v;if(t==0){v=im?shift(r[rm],0,im,T.C):r[rm];if(im&&S)T.C=sc}else if(t==1){v=shift(r[rm],1,im||32,T.C);if(S)T.C=sc}else{v=shift(r[rm],2,im||32,T.C);if(S)T.C=sc}   // inside an IT block the 16-bit shifts leave every flag alone
   if(S)nz(v|0);else{}r[rd]=v;return 1}
  if(t==3){const rd=h&7,rn=(h>>3)&7,o=(h>>6)&7,op=(h>>9)&3;let v;if(op==0)v=awc(r[rn],r[o],0,S);else if(op==1)v=awc(r[rn],~r[o],1,S);else if(op==2)v=awc(r[rn],(h>>6)&7,0,S);else v=awc(r[rn],~((h>>6)&7),1,S);r[rd]=v;return 1}
  if(t<8){const rd=(h>>8)&7,i=h&255;if(t==4){r[rd]=i;if(S)nz(i)}else if(t==5)awc(r[rd],~i,1,true);else if(t==6)r[rd]=awc(r[rd],i,0,S);else r[rd]=awc(r[rd],~i,1,S);return 1}
  if((h>>10)==0x10){const op=(h>>6)&15,rd=h&7,rm=(h>>3)&7,a=r[rd],b=r[rm];let v;
   switch(op){case 0:v=a&b;if(S)nz(v);r[rd]=v;break;case 1:v=a^b;if(S)nz(v);r[rd]=v;break;case 2:v=shift(a,0,b&255,T.C);if(S){T.C=sc;nz(v)}r[rd]=v;break;case 3:v=shift(a,1,b&255,T.C);if(S){T.C=sc;nz(v)}r[rd]=v;break;case 4:v=shift(a,2,b&255,T.C);if(S){T.C=sc;nz(v)}r[rd]=v;break;
    case 5:r[rd]=awc(a,b,T.C,S);break;case 6:r[rd]=awc(a,~b,T.C,S);break;case 7:v=shift(a,3,b&255,T.C);if(S){T.C=sc;nz(v)}r[rd]=v;break;case 8:nz(a&b);break;case 9:r[rd]=awc(0,~b,1,S);break;case 10:awc(a,~b,1,true);break;case 11:awc(a,b,0,true);break;
    case 12:v=a|b;if(S)nz(v);r[rd]=v;break;case 13:v=Math.imul(a,b);if(S)nz(v);r[rd]=v;break;case 14:v=a&~b;if(S)nz(v);r[rd]=v;break;default:v=~b;if(S)nz(v);r[rd]=v}return 1}
  if((h>>10)==0x11){const op=(h>>8)&3,rm=(h>>3)&15;if(op==3){const t2=r[rm];if(h&0x80)r[14]=(pc+2)|1;T.exretBx=M4?2:0;T.bx(t2);T.exretBx=0;return M4?2:3}const rd=(h&7)|((h>>4)&8);
   if(op==0){const v=rg(rd)+rg(rm)|0;if(rd==15)T.bw(v);else if(rd==13)T.r[13]=v&~3;else r[rd]=v;return rd==15?3:1}if(op==1){awc(rg(rd),~rg(rm),1,true);return 1}const v=rg(rm);if(rd==15)T.bw(v);else if(rd==13)r[13]=v&~3;else r[rd]=v;return rd==15?3:1}
  if(t==9){const a=((pc4&~3)+((h&255)<<2))>>>0,k=ldT(a,0,(h>>8)&7);r[(h>>8)&7]=T.rd32(a)|0;return k}
  if((h>>12)==5){const o=(h>>9)&7,rm=(h>>6)&7,rn=(h>>3)&7,rt=h&7,a=(r[rn]+r[rm])>>>0,dp=(1<<rn)|(1<<rm);switch(o){case 0:ldst(0,4,0,a,rt,dp,1);break;case 1:ldst(0,2,0,a,rt,dp,1);break;case 2:ldst(0,1,0,a,rt,dp,1);break;case 3:ldst(1,1,1,a,rt,dp);break;case 4:ldst(1,4,0,a,rt,dp);break;case 5:ldst(1,2,0,a,rt,dp);break;case 6:ldst(1,1,0,a,rt,dp);break;default:ldst(1,2,1,a,rt,dp)}return c}
  if((h>>13)==3){const B=(h>>12)&1,L=(h>>11)&1,im=(h>>6)&31,rn=(h>>3)&7,rt=h&7;ldst(L,B?1:4,0,(r[rn]+(B?im:im<<2))>>>0,rt,1<<rn);return c}
  if((h>>12)==8){const L=(h>>11)&1,im=(h>>6)&31,rn=(h>>3)&7,rt=h&7;ldst(L,2,0,(r[rn]+(im<<1))>>>0,rt,1<<rn);return c}
  if((h>>12)==9){const L=(h>>11)&1,rt=(h>>8)&7;ldst(L,4,0,(r[13]+((h&255)<<2))>>>0,rt,1<<13);return c}
  if((h>>12)==10){const rd=(h>>8)&7,i=(h&255)<<2;r[rd]=(h&0x800)?r[13]+i:((pc4&~3)+i)|0;return 1}
  if((h>>12)==11){
   if((h&0xFF00)==0xB000){const i=(h&127)<<2;r[13]=(h&0x80)?r[13]-i:r[13]+i;return 1}
   if((h&0xF500)==0xB100){const rn=h&7,off=(((h>>9)&1)<<6)|(((h>>3)&31)<<1),nzf=(h>>11)&1;if((r[rn]==0)!=!!nzf){r[15]=(pc4+off)|0;return T.legacyTiming?3:brT(r[15])+1}return 1}   // CBZ / CBNZ taken: 3 (board N915)
   if((h&0xFF00)==0xB200){const rm=(h>>3)&7,rd=h&7,op=(h>>6)&3,v=r[rm];r[rd]=op==0?sx(v,16):op==1?sx(v,8):op==2?v&0xFFFF:v&0xFF;return 1}
   if((h&0xFE00)==0xB400){T.alignAll=true;let sp=r[13];const n=bc(h&255)+((h>>8)&1);sp-=n*4;let a=sp>>>0;for(let i=0;i<8;i++)if((h>>i)&1){T.wr(a,4,r[i]);a+=4}if(h&0x100)T.wr(a,4,r[14]);r[13]=sp;T.alignAll=false;T.lsq=2;T.lsa=((sp>>>0)+4*(n-1))>>>2;return 1+n}
   if((h&0xFE00)==0xBC00){T.alignAll=true;let a=r[13]>>>0;for(let i=0;i<8;i++)if((h>>i)&1){r[i]=T.rd32(a)|0;a+=4}let pcset=null;if(h&0x100){pcset=T.rd32(a)|0;a+=4}r[13]=a|0;T.alignAll=false;const cnt=bc(h&255)+((h>>8)&1),w=lmT((a-4*cnt)>>>0,cnt);if(pcset!==null){T.bx(pcset);return(T.legacyTiming?4:5)+bc(h&255)+w}return 1+bc(h&255)+w}
   if((h&0xFF00)==0xBA00){const rm=(h>>3)&7,rd=h&7,v=r[rm],op=(h>>6)&3;r[rd]=op==0?((v&255)<<24|(v&0xFF00)<<8|(v>>>8)&0xFF00|v>>>24)|0:op==1?(((v&0xFF00FF00)>>>8)|((v&0x00FF00FF)<<8))|0:sx(((v&255)<<8)|((v>>>8)&255),16);return 1}
   if((h&0xFF00)==0xBE00){T.flt={kind:3,dbg:1,what:'BKPT #'+(h&255)+' with no debugger attached (HFSR.DEBUGEVT, DFSR.BKPT)'};throw FLT}
   if((h&0xFF00)==0xBF00){const m=h&15;if(m){T.it=(((h>>4)&15)<<4)|m;return 1}hint((h>>4)&15);return 1}
   if((h&0xFFEC)==0xB660){cps((h>>4)&1,h&3);return 1}
   T.un(h,-1,pc);return 1}
  if((h>>12)==12){const L=(h>>11)&1,rn=(h>>8)&7;let a=r[rn]>>>0;T.alignAll=true;const v=[];for(let i=0;i<8;i++)if((h>>i)&1){if(L)v.push([i,T.rd32(a)|0]);else T.wr(a,4,r[i]);a+=4}T.alignAll=false;for(const[i,x]of v)r[i]=x;if(!L||!((h>>rn)&1))r[rn]=a|0;return 1+bc(h&255)}
  if((h>>12)==13){const cc=(h>>8)&15;if(cc==15){T.svcReq=true;return 1}if(cc==14){T.usage(16,'UDF #'+(h&255)+' (permanently undefined)');return 1}if(cond(cc)){r[15]=(pc4+(sx(h&255,8)<<1))|0;return brT(r[15])}return 1}
  if((h>>11)==0x1C){r[15]=(pc4+(sx(h&0x7FF,11)<<1))|0;return brT(r[15])}
  T.un(h,-1,pc);return 1}
 // ---- 32-bit
 const rn=h&15,rd=(h2>>8)&15,rm=h2&15,hi=h>>11;
 if((h&0xEC00)==0xEC00){if(FPU)return T.fpu.exec(h,h2,pc,pc4);T.usage(19,'a coprocessor instruction (0x'+h.toString(16).toUpperCase()+'): the '+CORE+(M4?' here has no FPU':' has no coprocessors')+' (UFSR.NOCP)')}
 if(hi==0x1D){
  if((h>>9)==0x74&&!(h&0x40)&&(((h>>7)&3)==1||((h>>7)&3)==2)){const L=(h>>4)&1,W=(h>>5)&1,db=((h>>7)&3)==2,list=h2&0xFFFF,n=bc16(list);let a=r[rn]>>>0;if(db)a=(a-n*4)>>>0;const start=a;
   T.alignAll=true;const got=[];for(let i=0;i<16;i++)if((list>>i)&1){if(L)got.push([i,T.rd32(a)|0]);else T.wr(a,4,rg(i));a+=4}T.alignAll=false;
   if(W&&!(L&&((list>>rn)&1)))r[rn]=db?start|0:a|0;let pcv=null;for(const[i,v]of got){if(i==15)pcv=v;else r[i]=v}const w=L?lmT(start,n):0;if(!L){T.lsq=2;T.lsa=(a-4)>>>2}if(T.legacyTiming){if(pcv!==null)T.bx(pcv);return 2+n}if(pcv!==null){T.bx(pcv);return 4+n+w}return 1+n+w}
  if((h>>9)==0x74&&(h&0x40)&&(((h>>8)&1)||((h>>5)&1))){const P=(h>>8)&1,U=(h>>7)&1,W=(h>>5)&1,L=(h>>4)&1,t1=(h2>>12)&15,t2=(h2>>8)&15,im=(h2&255)<<2,b=rn==15?(pc4&~3):r[rn],off=(U?b+im:b-im)|0,ad=(P?off:b)>>>0;
   T.alignAll=true;if(L){const v1=T.rd32(ad)|0,v2=T.rd32(ad+4)|0;r[t1]=v1;r[t2]=v2}else{T.wr(ad,4,r[t1]);T.wr(ad+4,4,r[t2])}T.alignAll=false;if(W)r[rn]=off;return 3}
  // exclusives: LDREX / STREX (word, byte, halfword) with the local monitor; CLREX and every exception entry / return clear it
  if((h&0xFFF0)==0xE850&&(h2&0x0F00)==0x0F00){const a=(r[rn]+((h2&255)<<2))>>>0;T.alignAll=true;const v=T.rd32(a)|0;T.alignAll=false;r[(h2>>12)&15]=v;T.excl={a,n:4};return 2}
  if((h&0xFFF0)==0xE840){const a=(r[rn]+((h2&255)<<2))>>>0,rdx=(h2>>8)&15;if(T.excl&&T.excl.a==a&&T.excl.n==4){T.alignAll=true;T.wr(a,4,r[(h2>>12)&15]);T.alignAll=false;r[rdx]=0}else r[rdx]=1;T.excl=null;return 2}
  if((h&0xFFF0)==0xE8D0&&((h2&0xFF)==0x4F||(h2&0xFF)==0x5F)){const n=(h2&0x10)?2:1,a=r[rn]>>>0;T.alignAll=true;const v=T.rd(a,n);T.alignAll=false;r[(h2>>12)&15]=v;T.excl={a,n};return 2}
  if((h&0xFFF0)==0xE8C0&&((h2&0xF0)==0x40||(h2&0xF0)==0x50)){const n=(h2&0x10)?2:1,a=r[rn]>>>0,rdx=h2&15;if(T.excl&&T.excl.a==a&&T.excl.n==n){T.alignAll=true;T.wr(a,n,r[(h2>>12)&15]);T.alignAll=false;r[rdx]=0}else r[rdx]=1;T.excl=null;return 2}
  if((h&0xFFF0)==0xE8D0&&(h2&0xFFE0)==0xF000){const tb=h2&0x10?2:1,base=rn==15?pc4:r[rn]>>>0,idx=r[rm]>>>0,off=T.rd(base+idx*tb,tb);r[15]=(pc4+off*2)|0;return 4}
  if((h&0xFE00)==0xEA00){const op=(h>>5)&15,s=(h>>4)&1,imm=((h2>>12)&7)<<2|((h2>>6)&3),ty=(h2>>4)&3;let v;
   let b=r[rm];sc=T.C;if(ty==3&&imm==0&&true){}
   const sh=ty==3&&imm==0?rrx(b,T.C):shift(b,ty,imm==0&&ty!=0?32:imm,T.C);const C2=(imm==0&&ty==0)?T.C:sc,a=rg(rn),SS=s&&S?1:s;const setf=s&&!inIT||(s&&inIT&&false);
   const lg=(x)=>{if(s){nz(x);T.C=C2}return x};
   switch(op){case 0:v=a&sh;if(rd==15&&s){nz(v);T.C=C2;return 1}r[rd]=lg(v);break;case 1:r[rd]=lg(a&~sh);break;
    case 2:v=rn==15?sh:(a|sh);r[rd]=lg(v);break;case 3:v=rn==15?~sh:(a|~sh);r[rd]=lg(v);break;case 4:v=a^sh;if(rd==15&&s){nz(v);T.C=C2;return 1}r[rd]=lg(v);break;
    case 8:v=awc(a,sh,0,s);if(rd==15&&s)return 1;r[rd]=v;break;case 10:r[rd]=awc(a,sh,T.C,s);break;case 11:r[rd]=awc(a,~sh,T.C,s);break;
    case 13:v=awc(a,~sh,1,s);if(rd==15&&s)return 1;r[rd]=v;break;case 14:r[rd]=awc(sh,~a,1,s);break;default:T.un(h,h2,pc)}return 1}
  if((h&0xFE50)==0xE850&&false){}
  T.un(h,h2,pc);return 1}
 if(hi==0x1E){
  if(!(h2&0x8000)){
   if(!(h&0x0200)){const op=(h>>5)&15,s=(h>>4)&1,i=(h>>10)&1;sc=T.C;const imm=expand(i,(h2>>12)&7,h2&255),a=rg(rn),C2=((((i<<11)|((h2>>12)&7)<<8|(h2&255))>>10)==0)?T.C:sc;let v;
    const lg=x=>{if(s){nz(x);T.C=C2}return x};
    switch(op){case 0:v=a&imm;if(rd==15&&s){nz(v);T.C=C2;return 1}r[rd]=lg(v);break;case 1:r[rd]=lg(a&~imm);break;case 2:r[rd]=lg(rn==15?imm:(a|imm));break;case 3:r[rd]=lg(rn==15?~imm:(a|~imm));break;
     case 4:v=a^imm;if(rd==15&&s){nz(v);T.C=C2;return 1}r[rd]=lg(v);break;case 8:v=awc(a,imm,0,s);if(rd==15&&s)return 1;r[rd]=v;break;case 10:r[rd]=awc(a,imm,T.C,s);break;case 11:r[rd]=awc(a,~imm,T.C,s);break;
     case 13:v=awc(a,~imm,1,s);if(rd==15&&s)return 1;r[rd]=v;break;case 14:r[rd]=awc(imm,~a,1,s);break;default:T.un(h,h2,pc)}return 1}
   const op=(h>>4)&31,imm12=(((h>>10)&1)<<11)|(((h2>>12)&7)<<8)|(h2&255),a=rg(rn);
   switch(op){case 0:r[rd]=a+imm12|0;break;case 10:r[rd]=a-imm12|0;break;case 4:r[rd]=((h&15)<<12)|(((h>>10)&1)<<11)|(((h2>>12)&7)<<8)|(h2&255);break;case 12:r[rd]=(r[rd]&0xFFFF)|((((h&15)<<12)|(((h>>10)&1)<<11)|(((h2>>12)&7)<<8)|(h2&255))<<16);break;
    case 20:{const lsb=((h2>>12)&7)<<2|((h2>>6)&3),w=(h2&31)+1;r[rd]=sx((r[rn]>>>lsb)&(w>=32?-1:((1<<w)-1)),w);break}
    case 28:{const lsb=((h2>>12)&7)<<2|((h2>>6)&3),w=(h2&31)+1;r[rd]=(r[rn]>>>lsb)&(w>=32?-1:((1<<w)-1));break}
    case 22:{const lsb=((h2>>12)&7)<<2|((h2>>6)&3),msb=h2&31,w=msb-lsb+1,mk=(w>=32?-1:((1<<w)-1))<<lsb,v=rn==15?0:r[rn];r[rd]=(r[rd]&~mk)|((v<<lsb)&mk);break}
    case 16:case 18:case 24:case 26:{   // SSAT / USAT (SSAT16 / USAT16 do not exist on the Cortex-M3)
     const sh=(h>>5)&1,amt=((h2>>12)&7)<<2|((h2>>6)&3);if(sh&&amt==0){T.un(h,h2,pc);break}
     const x=sh?r[rn]>>amt:r[rn]<<amt;let v=x;
     if(op<24){const n=(h2&31)+1,mx=n>=32?2147483647:(1<<(n-1))-1,mn=n>=32?-2147483648:-(1<<(n-1));if(x>mx){v=mx;T.Q=1}else if(x<mn){v=mn;T.Q=1}}
     else{const n=h2&31,mx=n>=32?4294967295:(2**n)-1;if(x<0){v=0;T.Q=1}else if(x>mx){v=mx;T.Q=1}}
     r[rd]=v|0;break}
    default:T.un(h,h2,pc)}return 1}
  // branches & misc
  if((h2&0xD000)==0x8000){if((h&0x380)==0x380){// misc control (op[5:3] = 111): MSR, hints, barriers / CLREX, MRS
     if((h&0xFFE0)==0xF3E0){r[rd]=mrs(h2&255);return 2}
     if((h&0xFFE0)==0xF380){msr(h2&255,(h2>>10)&3,r[rn]);return 2}
     if(h==0xF3AF){if(h2&0xFF00^0x8000)T.un(h,h2,pc);hint(h2&255);return 1}
     if(h==0xF3BF){const o=(h2>>4)&15;if(o==2)T.excl=null;else if(o<4||o>6)T.un(h,h2,pc);return 1}   // CLREX; DSB, DMB, ISB (nothing to wait for here)
     T.un(h,h2,pc);return 1}
   const cc=(h>>6)&15;if(cond(cc)){const s=(h>>10)&1,j1=(h2>>13)&1,j2=(h2>>11)&1,im=(s<<20)|(j2<<19)|(j1<<18)|((h&0x3F)<<12)|((h2&0x7FF)<<1);r[15]=(pc4+sx(im,21))|0;return brT(r[15])}return 1}
  if((h2&0xD000)==0x9000||(h2&0xD000)==0xD000){const s=(h>>10)&1,j1=(h2>>13)&1,j2=(h2>>11)&1,i1=(j1^s)?0:1,i2=(j2^s)?0:1,im=(s<<24)|(i1<<23)|(i2<<22)|((h&0x3FF)<<12)|((h2&0x7FF)<<1);
   if(h2&0x4000)r[14]=(pc+4)|1;r[15]=(pc4+sx(im,25))|0;return T.legacyTiming?4:brT(r[15])}
  T.un(h,h2,pc);return 1}
 // 0x1F: load/store, data proc register, multiply, divide
 {
  if((h&0xFE00)==0xF800||(h&0xFE00)==0xF900){
   const sz=(h>>5)&3,L=(h>>4)&1,sg=(h>>8)&1;let rt=(h2>>12)&15,a,wb=null;
   if(sz==3){T.un(h,h2,pc);return 1}
   if(L&&rn==15){const i=(h2&0xFFF),u=(h>>7)&1;a=((pc4&~3)+(u?i:-i))>>>0}
   else if((h>>7)&1){a=(r[rn]+(h2&0xFFF))>>>0}
   else if(h2&0x800){const P=(h2>>10)&1,U=(h2>>9)&1,W=(h2>>8)&1,i=h2&255,b=r[rn],off=U?i:-i;a=(P?b+off:b)>>>0;if(W||!P)wb=b+off|0;}
   else{const sh=(h2>>4)&3;a=(r[rn]+(r[rm]<<sh))>>>0}
   const n=sz==0?1:sz==1?2:4,dp=rn==15?0:(h&0x80)||(h2&0x800)?1<<rn:(1<<rn)|(1<<rm),ro=rn!=15&&!(h&0x80)&&!(h2&0x800)?1:0;
   if(L&&rt==15&&n<4)return 1;   // PLD / PLI (and the unallocated halfword forms): memory hints, nothing to do here
   if(L){const k=ldT(a,dp,rt,wb!==null?1<<rn:0);let v=T.rd(a,n);if(sg)v=sx(v,n*8);if(wb!==null)r[rn]=wb;if(rt==15)T.bx(v|0);else r[rt]=v|0;return k}
   T.wr(a,n,r[rt]);if(wb!==null)r[rn]=wb;return lsT(0,a,dp,rt,ro)}
  if((h&0xFFF0)==0xFB00&&(h2&0xF0)==0){const ra=(h2>>12)&15;if(ra==15){r[rd]=Math.imul(r[rn],r[rm]);return 1}r[rd]=(r[ra]+Math.imul(r[rn],r[rm]))|0;return M4||T.legacyTiming?1:2}   // MLA: 2 cycles on the Cortex-M3 (TRM; board N943), 1 on the M4
  if((h&0xFFF0)==0xFB00&&(h2&0xF0)==0x10){const ra=(h2>>12)&15;r[rd]=(r[ra]-Math.imul(r[rn],r[rm]))|0;return M4||T.legacyTiming?1:2}
  if((h&0xFFF0)==0xFB90&&(h2&0xF0F0)==0xF0F0){const b=r[rm];if(b==0&&(T.scb.ccr&16))T.usage(25,'SDIV by zero with CCR.DIV_0_TRP set');r[rd]=b==0?0:(r[rn]==-2147483648&&b==-1?-2147483648:(r[rn]/b)|0);return divT(Math.abs(r[rn])>>>0,Math.abs(b)>>>0)}
  if((h&0xFFF0)==0xFBB0&&(h2&0xF0F0)==0xF0F0){const b=r[rm]>>>0;if(b==0&&(T.scb.ccr&16))T.usage(25,'UDIV by zero with CCR.DIV_0_TRP set');const nn=r[rn]>>>0;r[rd]=b==0?0:(nn/b)>>>0|0;return divT(nn,b)}
  if(((h&0xFFF0)==0xFBE0||(h&0xFFF0)==0xFBC0)&&(h2&0xF0)==0){const sg=(h&0xFFF0)==0xFBC0,lo=(h2>>12)&15,hi2=rd;   // UMLAL / SMLAL
   const acc=(BigInt(r[hi2]>>>0)<<32n)|BigInt(r[lo]>>>0),p=sg?BigInt(r[rn])*BigInt(r[rm]):BigInt(r[rn]>>>0)*BigInt(r[rm]>>>0),t=BigInt.asUintN(64,acc+p);
   r[lo]=Number(BigInt.asIntN(32,t));r[hi2]=Number(BigInt.asIntN(32,t>>32n));return M4?1:4}   // Cortex-M4: single-cycle MAC
  if(((h&0xFFF0)==0xFBA0||(h&0xFFF0)==0xFB80)&&(h2&0xF0)==0){const sg=(h&0xFFF0)==0xFB80,lo=(h2>>12)&15,hi2=rd;let p=sg?BigInt(r[rn])*BigInt(r[rm]):BigInt(r[rn]>>>0)*BigInt(r[rm]>>>0);r[lo]=Number(BigInt.asIntN(32,p));r[hi2]=Number(BigInt.asIntN(32,p>>32n));return M4?1:3}
  if((h&0xFF80)==0xFA00&&(h2&0xF0F0)==0xF000){const ty=(h>>5)&3,s=(h>>4)&1,v=shift(r[rn],ty,r[rm]&255,T.C);if(s){T.C=sc;nz(v|0)}r[rd]=v;return 1}
  if((h&0xFF80)==0xFA00&&(h2&0xF0C0)==0xF080){const op=(h>>4)&7,v=r[rm],ro=((h2>>4)&3)*8,x=ro?((v>>>ro)|(v<<(32-ro))):v,a=(h&0xF)==15?0:r[rn];
   const e=op==0?sx(x&0xFFFF,16):op==1?x&0xFFFF:op==4?sx(x&255,8):op==5?x&255:null;if(e!==null&&((h&0xF)==15||DSP)){r[rd]=(a+e)|0;return 1}T.un(h,h2,pc);return 1}   // the add forms (SXTAB...) are DSP instructions
  if(h==0xFA0F||h==0xFA1F||h==0xFA4F||h==0xFA5F){const v=r[rm],ro=((h2>>4)&3)*8,x=ro?((v>>>ro)|(v<<(32-ro))):v;r[rd]=h==0xFA0F?sx(x&0xFFFF,16):h==0xFA1F?x&0xFFFF:h==0xFA4F?sx(x&255,8):x&255;return 1}
  if((h&0xFFF0)==0xFAB0&&(h2&0xF0F0)==0xF080){r[rd]=Math.clz32(r[rm]);return 1}
  if((h&0xFFF0)==0xFA90&&(h2&0xF0F0)==0xF0A0){let v=r[rm],o=0;for(let i=0;i<32;i++)o=(o<<1)|((v>>>i)&1);r[rd]=o;return 1}
  if((h&0xFFF0)==0xFA90&&(h2&0xF0F0)==0xF080){const v=r[rm];r[rd]=((v&255)<<24|(v&0xFF00)<<8|(v>>>8)&0xFF00|v>>>24)|0;return 1}
  if((h&0xFFF0)==0xFA90&&(h2&0xF0F0)==0xF090){const v=r[rm];r[rd]=(((v&0xFF00FF00)>>>8)|((v&0x00FF00FF)<<8))|0;return 1}
  if((h&0xFFF0)==0xFA90&&(h2&0xF0F0)==0xF0B0){const v=r[rm];r[rd]=sx(((v&255)<<8)|((v>>>8)&255),16);return 1}
  T.un(h,h2,pc);return 1}
};
const bc=x=>{let n=0;while(x){n+=x&1;x>>=1}return n},bc16=bc;
// UDIV / SDIV: 2 to 12 cycles, early termination (TRM); fitted on an LPC1768 board (N912: 0xFFFFFFFF / 3 = 12, N913: 7 / 3 = 5): 4 + 1 per 4 bits
// of quotient length (the divisor's leading zeros minus the dividend's), 2 when the divisor is 0 or larger than the dividend
const divT=(n,d)=>T.legacyTiming?8:d==0?2:M4?(n<d?3:4+Math.ceil((Math.clz32(d)-Math.clz32(n)+1)/4)):n<d?2:4+Math.ceil((Math.clz32(d)-Math.clz32(n))/4);   // Cortex-M4 (NUCLEO-F411RE, part 2 M20-M25): one more for 100/7 and n < d
// ---- special registers (MRS / MSR, CPS) and hints
function mrs(sy){switch(sy){case 0:case 1:case 2:case 3:return((T.xpsr()&(DSP?0xF80F0000:0xF8000000))|(sy&1?T.ipsr:0))|0;case 5:case 7:return T.ipsr;case 6:return 0;   // the EPSR reads as 0
 case 8:return T.getSP(0);case 9:return T.getSP(1);case 16:return T.primask;case 17:case 18:return T.basepri;case 19:return T.faultmask;case 20:return T.control&(FPU?7:3)}return 0}
function msr(sy,mask,v){if(sy<4){if(mask&2){T.N=v>>>31;T.Z=(v>>>30)&1;T.C=(v>>>29)&1;T.V=(v>>>28)&1;T.Q=(v>>>27)&1}if((mask&1)&&DSP)T.GE=(v>>>16)&15;return}
 if(T.ipsr==0&&(T.control&1))return;   // unprivileged: the write is ignored
 switch(sy){case 8:T.setSP(0,v);break;case 9:T.setSP(1,v);break;case 16:T.primask=v&1;break;case 17:T.basepri=v&T.pmask;break;
  case 18:{const b=v&T.pmask;if(b&&(!T.basepri||b<T.basepri))T.basepri=b;break}   // BASEPRI_MAX only raises the priority
  case 19:if(!(v&1))T.faultmask=0;else if(T.execPrio()>-1)T.faultmask=1;break;   // set only below priority -1 (not in NMI / HardFault); clearing always works here (board line R29 checks it)
  case 20:T.spOut();T.control=(T.control&2&(T.ipsr?~0:0))|(v&1)|(T.ipsr?T.control&2:v&2)|(FPU?v&4:0);T.spIn();break}}   // FPCA: CONTROL bit 2 (FPU)   // SPSEL can only change in thread mode
function cps(dis,fi){if(T.ipsr==0&&(T.control&1))return;if(fi&2)T.primask=dis;if((fi&1)&&(!dis||T.execPrio()>-1))T.faultmask=dis}
function hint(op){if(op==2){if(T.event)T.event=0;else T.sleep('wfe')}else if(op==3)T.sleep('wfi');else if(op==4){T.event=1;if(T.onSev)T.onSev()}}   // 0 NOP, 1 YIELD, 2 WFE, 3 WFI, 4 SEV
}
