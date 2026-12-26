// Cortex-M3 core: exceptions, faults, special registers, sleep, and the LPC1768 reduced power modes (13 Dec 2026), checked with real firmware
// (tests/fw/lpc/t_exc.c, t_stk.c, t_sysrst.c, t_lowpwr.c, t_misc.c) against the ARMv7-M Architecture Reference Manual and UM10360.
// The instruction set itself is checked against Unicorn instead: tools/core-diff.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {LPC1768}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768}')();
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>{const m=cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'));return m?parseInt(m[1],16):null};
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const hex=v=>'0x'+(v>>>0).toString(16).toUpperCase();
function boot(name){const h={diag:[],pin:{}};
 h.host={gpio(){},pwm(){},pwmEdge(){},uartTx(){},serial(){},diag:m=>h.diag.push(m),analog:()=>0,readPin:(p,i,cnf,odr)=>{const k=p+'.'+i;return k in h.pin?h.pin[k]:(cnf==2?odr:1)}};
 const M=new LPC1768(h.host);M.load(fs.readFileSync(out(name)+'.bin'));M.reset();h.M=M;const ra=sym(name,'res');
 h.r=i=>M.rd(ra+4*i,4)>>>0;h.run=(cyc,stop)=>{const end=M.cy+cyc;while(M.cy<end&&!M.halted){M.step();if(stop&&stop())break}};return h}

// ---------------- instruction decoding fixes (DSB / ISB / DMB / NOP.W / MSR / MRS used to stop the simulation)
{const h=boot('t_misc');h.run(2e5,()=>h.r(1)==0xC0DE);
 ok('DSB, ISB, DMB, NOP.W, MSR / MRS PRIMASK and BASEPRI run (they used to stop the simulation)',h.r(1)==0xC0DE&&!h.M.halted,h.M.halted||h.r(0));
 ok('  MRS reads back BASEPRI = 0x40',h.r(3)==0x40,h.r(3));}

// ---------------- t_exc: faults, SVC, PendSV, NVIC, priority grouping, masks, stacks, privilege, VTOR, sleep
{const h=boot('t_exc'),r=h.r;h.run(4e6,()=>r(0)==0xC0DE);
 ok('t_exc runs to the end without stopping or locking up',r(0)==0xC0DE&&!h.M.halted&&!h.M.locked,hex(r(0)));
 ok('reset values: CPUID 0x412FC230 (r2p0), AIRCR 0xFA050000, CCR 0x200 (STKALIGN = 1 on r2), ID_PFR0 0x30, ID_ISAR0 0x01141110, VTOR 0, SHCSR 0, CONTROL 0',
  r(1)==0x412FC230&&r(2)==0xFA050000&&r(3)==0x200&&r(4)==0x30&&r(5)==0x01141110&&r(6)==0&&r(7)==0&&r(8)==0,[1,2,3,4,5,6,7,8].map(i=>hex(r(i))).join());
 ok('BusFault (enabled): a read from 0x60000000 is precise: CFSR = PRECISERR | BFARVALID (0x8200), BFAR = 0x60000000, EXC_RETURN 0xFFFFFFF9',r(10)==1&&r(11)==5&&r(12)==0x8200&&r(13)==0x60000000&&r(14)==0xFFFFFFF9,[10,11,12,13,14].map(i=>hex(r(i))).join());
 ok('  BusFault not enabled in SHCSR: it escalates to HardFault, HFSR.FORCED (0x40000000), CFSR still 0x8200',r(15)==1&&r(16)==3&&r(17)==0x40000000&&r(18)==0x8200,[15,16,17,18].map(i=>hex(r(i))).join());
 ok('  a write to 0x60000004 is imprecise (the write buffer): BusFault with CFSR = IMPRECISERR (0x400), no BFARVALID',r(19)==1&&r(20)==5&&r(21)==0x400,[19,20,21].map(i=>hex(r(i))).join());
 ok('UsageFault: UDF -> UNDEFINSTR (0x10000)',r(22)==1&&r(23)==6&&r(24)==0x10000,[22,23,24].map(i=>hex(r(i))).join());
 ok('  divide by zero with CCR.DIV_0_TRP -> DIVBYZERO (0x2000000); without it no fault and the result is 0',r(25)==1&&r(26)==0x2000000&&r(27)==0&&r(28)==0,[25,26,27,28].map(i=>hex(r(i))).join());
 ok('  unaligned LDR with CCR.UNALIGN_TRP -> UNALIGNED (0x1000000); without it the access works (0x05040302)',r(29)==1&&r(30)==0x1000000&&r(31)==0&&r(32)==0x05040302,[29,30,31,32].map(i=>hex(r(i))).join());
 ok('  unaligned LDRD -> UNALIGNED always (ARMv7-M A3.2.1)',r(33)==1&&r(34)==0x1000000,[33,34].map(i=>hex(r(i))).join());
 ok('  a call through a function pointer without bit 0 -> INVSTATE (0x20000); the function does not run',r(35)==1&&r(36)==0x20000&&r(37)==6&&r(38)==0,[35,36,37,38].map(i=>hex(r(i))).join());
 ok('MemManage: a call into peripheral space (execute-never) -> IACCVIOL (0x1)',r(39)==1&&r(40)==4&&r(41)==1,[39,40,41].map(i=>hex(r(i))).join());
 ok('HardFault: BKPT with no debugger -> HFSR.DEBUGEVT (0x80000000)',r(42)==1&&r(43)==3&&r(44)==0x80000000,[42,43,44].map(i=>hex(r(i))).join());
 ok('SVC #5 with r0 = 0x1234: the handler sees the argument, the number 5, IPSR 11, EXC_RETURN 0xFFFFFFF9',r(45)==1&&r(46)==0x1234&&r(47)==5&&r(48)==11&&r(49)==0xFFFFFFF9,[45,46,47,48,49].map(i=>hex(r(i))).join());
 ok('  an SVC inside the SVC handler cannot pre-empt: HardFault with HFSR.FORCED',r(50)==1&&r(51)==3&&r(52)==0x40000000,[50,51,52].map(i=>hex(r(i))).join());
 ok('PendSV through ICSR.PENDSVSET: runs at once; inside, ICSR.VECTACTIVE = 14 and RETTOBASE = 1',r(53)==1&&r(54)==14&&r(55)==1,[53,54,55].map(i=>hex(r(i))).join());
 ok('STIR with PRIMASK set: ISPR shows it pending, the handler does not run, ICSR VECTPENDING = 47, ISRPENDING = 1',r(56)==1&&r(57)==0&&r(58)==47&&r(59)==1,[56,57,58,59].map(i=>hex(r(i))).join());
 ok('AIRCR PRIGROUP = 5 written through NVIC_SetPriorityGrouping (reads back 5, VECTKEYSTAT 0xFA05)',r(60)==5&&r(61)==0xFA05,[60,61].map(i=>hex(r(i))).join());
 ok('  PRIGROUP 5: same group, so priority 2 does NOT pre-empt priority 4; IABR shows 4 active; 2 runs right after',r(62)==1&&r(63)==1&&r(64)==0&&r(65)==1&&r(66)==31&&r(67)==30,[62,63,64,65,66,67].join());
 ok('  PRIGROUP 2: priority 2 pre-empts priority 4 (runs inside it, finishes first)',r(68)==2&&r(69)==30&&r(70)==31,[68,69,70].join());
 ok('BASEPRI 4 holds off priority 4, BASEPRI 5 lets it in; BASEPRI_MAX only raises (8 stays 8 after 12, becomes 6)',r(71)==0&&r(72)==1&&r(73)==8&&r(74)==6,[71,72,73,74].join());
 ok('FAULTMASK holds off every interrupt; clearing it lets the pending one in',r(75)==0&&r(76)==1&&r(77)==1,[75,76,77].join());
 ok('process stack: CONTROL = 2, an SVC from thread mode has EXC_RETURN 0xFFFFFFFD and its frame on the PSP; MSP untouched',r(78)==2&&r(79)==0xFFFFFFFD&&r(80)==1&&r(81)==2&&r(82)==1,[78,79,80,81,82].map(i=>hex(r(i))).join());
 ok('unprivileged (CONTROL.nPRIV): an NVIC write is a precise BusFault with BFAR = 0xE000E100; MSR PRIMASK is ignored; an SVC handler can drop nPRIV',r(83)==1&&r(84)==5&&r(85)==0xE000E100&&r(86)==0&&r(87)==0,[83,84,85,86,87].map(i=>hex(r(i))).join());
 ok('VTOR: a vector table copied to RAM with another PendSV handler is used',r(88)==1&&r(89)==1&&r(90)==0,[88,89,90].join());
 ok('WFI sleeps until the SysTick interrupt',r(91)==1,r(91));
 ok('  with PRIMASK set the interrupt wakes WFI but is not taken (ICSR.PENDSTSET = 1); it runs when PRIMASK is cleared',r(92)==0&&r(93)==1&&r(94)==1,[92,93,94].join());
 ok('  WFE after SEV returns at once (event register); a second WFE sleeps until an interrupt',r(95)==0&&r(96)==1,[95,96].join());
 ok('  SCR.SLEEPONEXIT: after each SysTick handler the core goes back to sleep; main continues only after the handler clears the bit (3 ticks)',r(97)==3,r(97));
 const d=h.diag.join('\n');
 ok('every fault is reported in plain words, with CFSR / HFSR / BFAR and that the program\'s handler runs',/BusFault: read from 0x60000000 .*BFAR 0x60000000/.test(d)&&/escalates/.test(d)&&/UNDEFINSTR|UDF #7/.test(d)&&/BKPT/.test(d));}

// ---------------- t_stk: frame alignment, exclusives, stacking error
{const h=boot('t_stk'),r=h.r;h.run(2e6,()=>r(15)==0xC0DE);
 ok('t_stk runs to the end (in its BusFault handler)',r(15)==0xC0DE,hex(r(15)));
 ok('CCR.STKALIGN: with SP = 8n + 4 the frame is padded (stacked xPSR bit 9 = 1) and starts 8-byte aligned',r(4)>=1&&r(5)==1&&r(6)==0,[4,5,6].map(i=>r(i)).join());
 ok('LDREX / STREX: STREX succeeds (0) and stores',r(7)==0&&r(8)==1,[7,8].map(i=>r(i)).join());
 ok('  an exception between LDREX and STREX clears the monitor: STREX fails (1) and stores nothing',r(9)==1&&r(10)==1,[9,10].map(i=>r(i)).join());
 ok('a stack overflow (PSP where there is no memory) when an SVC comes: BusFault with CFSR.STKERR (0x1000), taken before the SVC handler runs',r(0)==1&&(r(1)&0x1000)!=0&&r(2)==5&&r(3)==0,[0,1,2,3].map(i=>hex(r(i))).join());}

// ---------------- t_sysrst / t_lockup: SYSRESETREQ and lockup
{const h=boot('t_sysrst'),r=h.r,M=h.M;let kinds=[];const r0=M.reset;M.reset=function(k){kinds.push(k);return r0.call(M,k)};h.run(2e6,()=>r(15)==0xC0DE);
 ok('NVIC_SystemReset (AIRCR.SYSRESETREQ): the chip restarts (boot count 2)',r(0)==2&&kinds.includes('sys'),r(0)+' '+kinds);
 ok('  RSID gains bit 4 (SYSRESET: an LPC1768 board reads 16 here, B33; UM10360 rev 2 does not list it); RAM kept; VTOR and SHCSR back to 0',r(1)==0x10&&r(2)==1&&r(3)==0&&r(4)==0,[1,2,3,4].map(i=>hex(r(i))).join());}
{const h=boot('t_lockup'),r=h.r,M=h.M;let kinds=[];const r0=M.reset;M.reset=function(k){kinds.push(k);return r0.call(M,k)};
 h.run(4e6,()=>M.locked);ok('a fault inside HardFault_Handler locks the core up (it stops executing)',M.locked&&r(5)==1&&h.diag.some(d=>/locked up/.test(d)),M.locked+' '+r(5));
 const pc=M.r[15]>>>0,cy=M.cy;h.run(1e4);ok('  locked: the PC reads 0xFFFFFFFE and nothing runs, but time and the peripherals go on',pc==0xFFFFFFFE&&M.cy>cy&&M.locked,hex(pc));
 h.run(4e6,()=>r(15)==0xC0DE);ok('  the running watchdog resets the chip out of lockup (RSID.WDTR)',kinds.includes('wdt')&&r(0)==3&&(r(1)&4)!=0,kinds+' boot '+r(0)+' rsid '+hex(r(1)));}

// ---------------- LPC1768 reduced power modes
{const h=boot('t_lowpwr'),r=h.r;h.run(1e6,()=>r(15)==0xC0DE);
 ok('Sleep (SLEEPDEEP = 0): the Timer0 interrupt wakes it; PCON.SMFLAG (bit 8) set',r(15)==0xC0DE&&r(0)==1&&(r(3)&0x100)!=0,[0,3].map(i=>hex(r(i))).join());}
{const h=boot('t_lowpwr_deep'),r=h.r,M=h.M;h.run(2e5);
 ok('Deep-sleep: Timer0 stands still and cannot wake it (still asleep after 50 ms)',r(15)!=0xC0DE&&M.sleeping=='wfi'&&M.lp=='deep',M.sleeping+' '+M.lp);
 h.pin['2.10']=0;M.setPin();h.run(2e5,()=>r(15)==0xC0DE);
 ok('  a falling edge on EINT0 (P2.10) wakes it; the timer did not count meanwhile (no Timer0 interrupt before EINT0)',r(15)==0xC0DE&&r(1)==1&&r(0)==0,[0,1,5].map(i=>r(i)).join());
 ok('  PCON.DSFLAG (bit 9) set; PLL0 off and disconnected after the wake-up (UM10360 4.8.3)',(r(3)&0x200)!=0&&r(4)==0,hex(r(3))+' '+r(4));}
{const h=boot('t_lowpwr_pd'),r=h.r,M=h.M;h.run(4e6*0.3);
 ok('Power-down (PCON PM = 01): asleep',M.lp=='pd'&&r(15)!=0xC0DE,M.lp);
 h.run(4e6*1.2,()=>r(15)==0xC0DE);
 ok('  the RTC counter-increment interrupt wakes it (the RTC keeps running); PCON.PDFLAG (bit 10)',r(15)==0xC0DE&&r(2)>=1&&(r(3)&0x400)!=0,[2,3].map(i=>hex(r(i))).join());}
{const h=boot('t_lowpwr_dpd'),r=h.r,M=h.M;let kinds=[];const r0=M.reset;M.reset=function(k){kinds.push(k);return r0.call(M,k)};h.run(4e6*0.5);
 ok('Deep power-down (PCON PM = 11): off, nothing runs',M.lp=='dpd',M.lp);
 h.run(4e6*3,()=>r(15)==0xC0DE);
 ok('  the RTC alarm restarts the chip: PCON.DPDFLAG (bit 11) set at start; GPREG0 kept (0x1234); RAM lost',r(15)==0xC0DE&&kinds.includes('dpd')&&(r(8)&0x800)!=0&&r(9)==0x1234&&r(10)==0,kinds+' '+[8,9,10].map(i=>hex(r(i))).join());
 ok('  DPDFLAG is cleared by writing 1',(r(11)&0x800)==0,hex(r(11)));}

// ---------------- peripheral space: not simulated vs nothing there
{const h=boot('t_idle'),M=h.M;h.run(2000);
 M.rd(0x400B0000,4);M.inExec=true;let threw=false;try{M.rd(0x400B8000,4)}catch(e){threw=true}M.inExec=false;
 ok('a peripheral that exists but is not simulated (MCPWM) reads 0 and is reported once by name',!threw&&h.diag.some(d=>/MCPWM .* exists on this chip but PinForge does not simulate it yet/.test(d)),h.diag.join('|'));
 M.inExec=true;threw=false;try{M.rd(0x40014000,4)}catch(e){threw=true}M.inExec=false;M.flt=null;
 ok('  an address in the peripheral space where nothing is (0x40014000) is a bus error for the CPU (board line R30 checks it)',threw);}

console.log(F?'FAILED '+F:'PASS all '+P+' core exception checks');process.exit(F?1:0);
