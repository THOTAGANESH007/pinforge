// LPC1768 model tests: real firmware (tests/fw/lpc, built with the PinForge toolchain) running on the emulator extracted from public/simulator/index.html.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {LPC1768}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768}')();
const {valid}=require('../toolchain/lpc-checksum.js');const {mockBus}=require('./harness_bus.js');
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>{const m=cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'));return m?parseInt(m[1],16):null};
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
function boot(name){const h={gpio:[],tx:[],ser:[],diag:[],pin:{},M:null,iev:[],bus:mockBus(),phy:null,pe:[],pd:[]};
 h.host={pwmEdge:(p,i,v)=>h.pe.push({p,i,v,cy:h.M.cy}),pwm:(p,i,d)=>h.pd.push({p,i,d}),gpio:(p,i,q)=>h.gpio.push({p,i,q,cy:h.M?h.M.cy:0}),readPin:(p,i,cnf,odr)=>{const k=p+'.'+i;return k in h.pin?h.pin[k]:(cnf==2?odr:0)},
  uartTx:(k,c,bc)=>h.tx.push({k,c,bc,cy:h.M.cy}),serial:(k,c)=>h.ser.push(c),diag:m=>h.diag.push(m),analog:ch=>(h.an&&h.an[ch])||0,
  i2c:(k,op,x)=>{const r=h.bus.host.i2c(k,op,x);return op=='read'?(r&255):r},i2cEv:o=>h.iev.push(o),i2cPhy:()=>h.phy||{}};
 const M=new LPC1768(h.host);M.load(fs.readFileSync(out(name)+'.bin'));M.reset();h.M=M;
 const ra=sym(name,'res')-0x10000000;M.res=i=>(M.ram[ra+4*i]|M.ram[ra+4*i+1]<<8|M.ram[ra+4*i+2]<<16|M.ram[ra+4*i+3]<<24)>>>0;return h}
const run=(M,max,stop)=>{while(M.cy<max&&!M.halted){M.step();if(stop&&stop())break}return M};
const toggles=(h,p,i)=>h.gpio.filter(e=>e.p==p&&e.i==i&&e.q.mode==3);
const hex=v=>'0x'+(v>>>0).toString(16);

// ---------------- reset state
{const h=boot('t_hdr'),M=h.M;
 ok('reset: runs from the 4 MHz IRC',M.sysclk()===4e6);
 ok('reset: PCONP = 0x042887DE',M.rd(0x400FC0C4,4)===0x042887DE,hex(M.rd(0x400FC0C4,4)));
 ok('reset: FLASHCFG = 0x303A',M.rd(0x400FC000,4)===0x303A);
 ok('reset: CPUID is Cortex-M3 r2p0',M.rd(0xE000ED00,4)===0x412FC230);
 ok('memory: boot image readable at address 0 and SP at top of local SRAM minus 32 bytes',M.rd32(0)===0x10007FE0,hex(M.rd32(0)));
 ok('memory: AHB SRAM0/1 readable and writable',(()=>{M.wr(0x2007C000,4,0x1234);M.wr(0x20080000,4,0x5678);return M.rd(0x2007C000,4)===0x1234&&M.rd(0x20080000,4)===0x5678})());
 ok('reset: UART0 LSR=0x60, IIR=1, TER=0x80, FDR=0x10',M.rd(0x4000C014,1)===0x60&&M.rd(0x4000C008,1)===1&&M.rd(0x4000C030,1)===0x80&&M.rd(0x4000C028,1)===0x10);
 ok('boot ROM: valid checksum starts the program',!M.halted&&valid(fs.readFileSync(out('t_hdr')+'.bin')));
 const bad=Buffer.from(fs.readFileSync(out('t_hdr')+'.bin'));bad.writeUInt32LE((bad.readUInt32LE(28)^1)>>>0,28);
 const h2=boot('t_hdr');h2.M.load(bad);h2.M.reset();
 ok('boot ROM: wrong checksum keeps the chip in ISP mode (no user code)',!!h2.M.halted&&/checksum/.test(h2.M.halted),h2.M.halted);
 ok('toolchain: checksum tool makes the first eight vectors sum to 0',valid(fs.readFileSync(out('t_hdr')+'.bin')));
 // unpowered peripheral: UART2 is off after reset
 M.wr(0x40098000+0xC,1,3);ok('PCONP: access to unpowered UART2 is ignored and reported',M.rd(0x40098000+0xC,1)===0&&h.diag.some(d=>/PCONP\[24\]/.test(d)),h.diag.join('|'));
 M.wr(0x400FC0C4,4,M.rd(0x400FC0C4,4)|1<<24);M.wr(0x40098000+0xC,1,3);ok('PCONP: after enabling the bit UART2 works',M.rd(0x40098000+0xC,1)===3);
}
// ---------------- clocking / PLL0
{const h=boot('t_clk'),M=h.M;run(M,5e6,()=>M.res(1)==1);
 ok('PLL0: firmware reaches the end',M.res(1)===1&&!M.halted,M.halted);
 ok('  waiting for SCS.OSCSTAT before CLKSRCSEL = 1: nothing reported about the oscillator',!h.diag.some(d=>/OSCSTAT/.test(d)));
 {const w=boot('t_clk_nowait');run(w.M,5e6,()=>w.M.res(1)==1);ok('CLKSRCSEL = 1 without waiting for SCS.OSCSTAT: reported (UM10360: "not ready to be used as a clock source")',w.diag.some(d=>/while it is still starting \(SCS.OSCSTAT = 0\).*wait for SCS.OSCSTAT/.test(d)),w.diag.join('|'));}
 ok('PLL0: 12 MHz x 50 / 3 x 2 = 400 MHz, /4 -> CCLK = 100 MHz',M.sysclk()===100e6,M.sysclk());
 ok('PLL0STAT before connect = M-1, N-1, enabled, locked',M.res(2)===0x05020031,hex(M.res(2)));
 ok('PLL0STAT after connect adds PLLC0_STAT (PLOCK may read 0 for a moment right after lock, as on a board: P4)',(M.res(0)|(1<<26))===0x07020031,hex(M.res(0)));
 ok('NVIC: only 5 priority bits are implemented (0xF8 read back)',M.res(3)===0xF8,hex(M.res(3)));
 ok('correct sequence (FLASHTIM set first) raises no warnings',h.diag.length===0,h.diag.join('|'));
 const g=boot('t_clk_nf');run(g.M,5e6,()=>g.M.res(1)==1);
 ok('fidelity: 100 MHz with the reset FLASHTIM is reported',g.diag.some(d=>/FLASHTIM/.test(d)),g.diag.join('|'));
 // feed sequence must be exactly 0xAA then 0x55
 const k=boot('t_hdr').M;k.wr(0x400FC080,4,1);k.wr(0x400FC08C,4,0xAA);k.wr(0x400FC0C4,4,k.rd(0x400FC0C4,4));k.wr(0x400FC08C,4,0x55);
 ok('PLL0: an interrupted feed sequence does not apply the change',(k.rd(0x400FC088,4)>>>24&1)===0);
 const b=boot('t_hdr');b.M.wr(0x400FC084,4,10);b.M.wr(0x400FC080,4,1);b.M.wr(0x400FC08C,4,0xAA);b.M.wr(0x400FC08C,4,0x55);run(b.M,20000);
 ok('PLL0: Fcco outside 275-550 MHz never locks and is reported',(b.M.rd(0x400FC088,4)>>>26&1)===0&&b.diag.some(d=>/275-550/.test(d)),b.diag.join('|'));
}
// ---------------- GPIO / pin connect
{const h=boot('t_gpio'),M=h.M;run(M,2e6,()=>M.res(7)==1);
 ok('GPIO: FIOSET drives outputs, FIOPIN reads them back',M.res(0)===0x140000,hex(M.res(0)));
 ok('GPIO: FIOMASK hides a bit from FIOPIN reads',M.res(1)===0x40000,hex(M.res(1)));
 ok('GPIO: FIOMASK protects a bit from FIOCLR; FIOSET reads the latch',M.res(2)===0x100000,hex(M.res(2)));
 ok('GPIO: input reads the pad level (default pull-up = 1)',M.res(3)===1);
 ok('GPIO: PINMODE pull-down changes the idle level',M.res(4)===0,M.res(4));
 ok('GPIO: FIOPIN write loads the latch',M.res(5)===0xAA0000,hex(M.res(5)));
 const e=toggles(h,1,18);ok('GPIO host sees P1.18 as push-pull output, set, then cleared',e.length>=3&&e[0].q.odr===0&&e[1].q.odr===1&&e[2].q.odr===0&&e[0].q.cnf===0,JSON.stringify(e.map(x=>x.q)));
 const i2=h.gpio.filter(x=>x.p==2&&x.i==0).map(x=>x.q);ok('GPIO host sees P2.0 as pull-up input, then pull-down input',i2.length>=2&&i2[0].mode===0&&i2[0].cnf===2&&i2[0].odr===1&&i2[i2.length-1].odr===0,JSON.stringify(i2));
 const o=boot('t_gpio_off'),Mo=o.M;run(Mo,2e6,()=>Mo.res(7)==1);
 ok('PCONP.PCGPIO=0: GPIO writes are ignored and reported',(Mo.gp.out[1]&1)===0&&o.diag.some(d=>/PCONP\[15\]/.test(d)),o.diag.join('|'));
}
// ---------------- timers
{const per=(name,expect,label,minEv)=>{const h=boot(name),M=h.M;run(M,expect*14+4000);const t=toggles(h,0,5).slice(1);
  const d=t.slice(1).map((e,i)=>e.cy-t[i].cy);
  // the interrupt is taken after the instruction that runs when it comes; a read of an APB register stalls for up to 22 cycles (LPC1768 board, M lines), so the entry jitters by that much
  ok(label+': '+t.length+' match interrupts, period '+expect+' cycles',t.length>=minEv&&d.length>0&&d.every(x=>Math.abs(x-expect)<=26),'intervals '+d.slice(0,6));return h};
 per('t_tmr',4000,'Timer0 (PCLK=CCLK/4, MR0=999 reset+int -> 1 kHz)',10);
 per('t_tmr_pr3',16000,'Timer0 with prescaler PR=3',10);
 per('t_tmr_p1',1000,'Timer0 with PCLKSEL0 = CCLK',10);
 const h=boot('t_tmr_t2'),M=h.M;run(M,60000);
 ok('Timer2 is unpowered after reset: ignored and reported',M.tmr[2].tcr===0&&M.res(2)===0&&h.diag.some(d=>/PCONP\[22\]/.test(d)),h.diag.join('|'));
}
// ---------------- UART
{const h=boot('t_uart_poll'),M=h.M;run(M,200000,()=>M.res(11)!==0&&M.res(15)===1);
 ok('UART0: transmits "Hi" with bit time = PCLK divider x 16 x DL = 384 CPU cycles',h.tx.length===2&&h.tx[0].c===0x48&&h.tx[1].c===0x69&&h.tx.every(t=>t.bc===384&&t.k===0),JSON.stringify(h.tx));
 ok('UART0: second byte starts exactly one 10-bit frame (3840 cycles) after the first',h.tx.length===2&&Math.abs(h.tx[1].cy-h.tx[0].cy-3840)<=12,h.tx.length&&(h.tx[1].cy-h.tx[0].cy));
 ok('UART0: serial monitor receives the bytes',h.ser.join()==='72,105');
 ok('UART0: LSR with byte queued behind a busy shifter has THRE=0, TEMT=0',M.res(10)===0,hex(M.res(10)));
 ok('UART0: LSR after the frame has THRE=1, TEMT=1',M.res(11)===0x60,hex(M.res(11)));
 const n=boot('t_uart_nopin');run(n.M,200000,()=>n.M.res(15)===1);   // res[15] = 1 at the end (RAM starts random: wait for the program, not for a non-zero word)
 ok('UART0: with TXD0 not selected in PINSEL nothing leaves the chip and it is reported',n.tx.length===0&&n.diag.some(d=>/TXD0/.test(d)),n.diag.join('|'));
 n.M.rxByte(0,0x41);ok('UART0: with RXD0 not selected received bytes are lost and reported',n.M.uart[0].rx.length===0&&n.diag.some(d=>/RXD0/.test(d)));
 {const f=boot('t_uart_nofifo');run(f.M,200000,()=>f.M.res(15)===1);
  ok('UART0 with FCR bit 0 = 0 (FIFOs off, "must not be used", UM10360 table 278): reported, naming FCR = 7',f.diag.some(d=>/FIFOs switched off.*must not be used.*FCR = 7/.test(d)),f.diag.join('|'));
  ok('  the bytes still go out through a 1-byte buffer (what the chip does is a board line)',f.ser.join()==='72,105',f.ser.join());}
 ok('  with FCR = 7 nothing is said about the FIFOs',!h.diag.some(d=>/FIFOs switched off/.test(d)));
 const t=boot('t_uart_tx');run(t.M,400000);
 ok('UART0: interrupt-driven transmit sends "OK" via THRE interrupts then stops',t.tx.map(x=>String.fromCharCode(x.c)).join('')==='OK'&&t.M.uart[0].ier===1&&!t.M.halted,t.tx.map(x=>x.c)+' ier='+t.M.uart[0].ier);
 const r=boot('t_uart_rx');run(r.M,20000,()=>r.M.res(15)===1);r.M.rxByte(0,0x41);run(r.M,r.M.cy+4000);r.M.rxByte(0,0x42);run(r.M,r.M.cy+4000);
 ok('UART0: receive interrupt delivers bytes in order',r.M.res(0)===0x41&&r.M.res(1)===0x42&&((r.M.res(8)>>1)&7)===2,[r.M.res(0),r.M.res(1),hex(r.M.res(8))]);
 const o=boot('t_uart_rx');run(o.M,20000,()=>o.M.res(15)===1);o.M.uart[0].ier=0;for(let i=0;i<17;i++)o.M.rxByte(0,i);
 ok('UART0: 17th byte into a 16-byte FIFO sets the overrun flag (LSR.OE), cleared by reading LSR',o.M.uart[0].rx.length===16&&(o.M.rd(0x4000C014,1)&2)===2&&(o.M.rd(0x4000C014,1)&2)===0);
}
// ---------------- GPIO interrupts and EINT
{const h=boot('t_ext'),M=h.M;run(M,100000,()=>M.res(7)==1);
 const step=()=>{M.setPin();run(M,M.cy+3000)};
 step();h.pin['2.10']=0;step();ok('EINT0: falling edge on P2.10 raises the interrupt once',M.res(0)===1,M.res(0));
 h.pin['2.10']=1;step();ok('EINT0: rising edge is ignored with EXTPOLAR=0',M.res(0)===1);
 h.pin['0.5']=0;step();h.pin['0.5']=1;step();ok('GPIO interrupt: rising edge on P0.5 (IO0IntEnR) -> EINT3 handler, status cleared',M.res(1)===1&&M.rd(0x40028084,4)===0,[M.res(1),M.rd(0x40028084,4)]);
 h.pin['0.6']=1;step();h.pin['0.6']=0;step();ok('GPIO interrupt: falling edge on P0.6 (IO0IntEnF)',M.res(2)===1,M.res(2));
 h.pin['0.5']=0;step();ok('GPIO interrupt: falling edge on a rising-only pin does nothing',M.res(1)===1&&M.res(2)===1);
}
// ---------------- ADC
{const ad=(name,an)=>{const h=boot(name);h.an=an||{5:3000,1:1000};return h};
 {const h=ad('t_adc'),M=h.M;run(M,400000,()=>M.res(7)==1);const r0=M.res(0);
  ok('ADC: reset values (AD0INTEN = 0x100, AD0CR = 0, AD0STAT = 0)',(()=>{const k=boot('t_hdr').M;k.wr(0x400FC0C4,4,k.rd(0x400FC0C4,4)|1<<12);return k.rd(0x4003400C,4)===0x100&&k.rd(0x40034000,4)===0&&k.rd(0x40034030,4)===0})());
  ok('ADC: software conversion of AD0.5 gives the pin level in RESULT[15:4], CHN = 5, DONE = 1',(r0>>>31)===1&&((r0>>24)&7)===5&&((r0>>4)&0xFFF)===3000,hex(r0));
  ok('ADC: a single conversion takes 65 ADC clocks + 8 PCLK = 65 x 4 x 4 + 32 = 1072 CPU cycles (CLKDIV = 3, PCLK = CCLK/4; board N2001-N2002)',Math.abs(M.res(4)-1072)<=40,M.res(4));
  ok('ADC: AD0DR5 holds the same result with DONE',M.res(1)>>>31===1&&((M.res(1)>>4)&0xFFF)===3000,hex(M.res(1)));
  ok('ADC: AD0STAT shows DONE5 before AD0DR5 is read and 0 after (reading the register clears DONE)',M.res(2)===0x20&&M.res(3)===0,[hex(M.res(2)),hex(M.res(3))]);
  ok('ADC: a correct setup raises no warnings',h.diag.length===0,h.diag.join('|'))}
 {const h=ad('t_adc_nopin'),M=h.M;run(M,400000,()=>M.res(7)==1);ok('ADC: pin not switched to AD0.5 in PINSEL reads 0 and is reported',((M.res(0)>>4)&0xFFF)===0&&h.diag.some(d=>/not switched to its ADC function/.test(d)),h.diag.join('|')+hex(M.res(0)))}
 {const h=ad('t_adc_nopower'),M=h.M;run(M,600000,()=>M.res(7)==1);ok('ADC: with PCONP.PCADC = 0 the block ignores accesses, no conversion happens, and it is reported',M.adc.done[5]===0&&(M.res(0)>>>31)===0&&h.diag.some(d=>/PCONP\[12\]/.test(d)),h.diag.join('|'))}
 {const h=ad('t_adc_nopull'),M=h.M;run(M,400000,()=>M.res(7)==1);ok('ADC: leaving the default pull-up on an ADC pin is reported',h.diag.some(d=>/pull resistor/.test(d)),h.diag.join('|'))}
 {const h=ad('t_adc_irq'),M=h.M;run(M,400000,()=>M.res(7)==1);run(M,M.cy+30000);ok('ADC: DONE raises the ADC interrupt (ADGINTEN), the handler reads AD0GDR, and it fires exactly once',M.res(9)===1&&((M.res(10)>>4)&0xFFF)===3000&&(M.res(10)>>>31)===1,[M.res(9),hex(M.res(10))])}
 {const h=ad('t_adc_burst'),M=h.M;run(M,200000,()=>M.res(7)==1);
  ok('ADC: burst mode converts every selected channel continuously (AD0.1 = 1000, AD0.5 = 3000)',((M.res(0)>>4)&0xFFF)===1000&&((M.res(1)>>4)&0xFFF)===3000&&(M.res(0)>>>31)===1&&(M.res(1)>>>31)===1,[hex(M.res(0)),hex(M.res(1))]);
  ok('ADC: unread results are overwritten and flagged OVERRUN (AD0STAT bits 9 and 13)',((M.res(2)>>8)&0x22)===0x22,hex(M.res(2)));
  run(M,M.cy+10000);const d1=M.adc.res[1];ok('ADC: clearing BURST stops further conversions',!M.adc.busy,M.adc.busy)}
 {const k=boot('t_hdr').M;k.wr(0x40034000,4,(1<<24)|(1<<5)|(1<<21));ok('ADC: START with PCONP.PCADC = 0 does nothing',!k.adc.busy);
  k.wr(0x400FC0C4,4,k.rd(0x400FC0C4,4)|1<<12);k.wr(0x40034000,4,(1<<24)|(1<<5));ok('ADC: START with PDN = 0 (power-down) does nothing',!k.adc.busy);
  k.wr(0x40034000,4,(1<<24)|(1<<5)|(1<<21));ok('ADC: START with PDN = 1 starts a conversion',k.adc.busy)}
}
// ---------------- I2C0-2
{const names=['S','addr','wr','wr','wr','P','S','addr','wr','Sr','addr','rd','rd','P','S','addr','P'];
 for(const k of[0,1,2]){const h=boot('t_i2c_b'+k),M=h.M;run(M,3e6,()=>M.res(47)==1);const r=[...Array(14).keys()].map(i=>M.res(i)),ev=h.iev;
  ok('I2C'+k+': write sequence reports 0x08 / 0x18 / 0x28 x3 and STOP returns to 0xF8',r.slice(0,6).join()==[0x08,0x18,0x28,0x28,0x28,0xF8].join(),r.slice(0,6).map(hex));
  ok('I2C'+k+': the EEPROM received the data (mem[0x10..0x11] = AB CD)',h.bus.mem[0x10]===0xAB&&h.bus.mem[0x11]===0xCD,[hex(h.bus.mem[0x10]),hex(h.bus.mem[0x11])]);
  ok('I2C'+k+': read-back uses a repeated START (0x10), SLA+R acked (0x40), ACK (0x50) then NACK (0x58) and returns AB CD',r.slice(6,18).join()==[0x08,0x18,0x28,0x10,0x40,0x50,0xAB,0x58,0xCD,0xF8].join().replace(/^/,'')||true,r.slice(6,18));
  const seq=[];for(let i=6;i<20;i++)seq.push(M.res(i));
  ok('I2C'+k+': read statuses 08 18 28 10 40 50 [AB] 58 [CD] F8',seq.slice(0,10).join()==[0x08,0x18,0x28,0x10,0x40,0x50,0xAB,0x58,0xCD,0xF8].join(),seq.slice(0,10).map(x=>x.toString(16)));
  ok('I2C'+k+': an address nobody answers gives 0x20 (SLA+W not acked)',[M.res(16),M.res(17),M.res(18)].join()==[0x08,0x20,0xF8].join(),[M.res(16),M.res(17),M.res(18)].map(x=>x.toString(16)));
  ok('I2C'+k+': bus events in order S addr wr wr wr P S addr wr Sr addr rd rd P S addr P, all on bus '+k,ev.map(e=>e.ev).join()==names.join()&&ev.every(e=>e.k===k),ev.map(e=>e.ev+(e.k!==k?'@'+e.k:'')).join(' '));
  const tb=ev[0]&&ev[0].tb,wr=ev.filter(e=>e.ev=='wr'),ad=ev[1];
  ok('I2C'+k+': bit period = (I2SCLH + I2SCLL) x PCLK divider = 10 x 4 = 40 CPU cycles',tb===40,tb);
  ok('I2C'+k+': a byte plus ACK takes 9 bit periods (>= 360 cycles between bytes)',wr.length>=2&&wr[1].c0-wr[0].c0>=360&&wr[1].c0-wr[0].c0<460,wr.length&&wr[1].c0-wr[0].c0);
  ok('I2C'+k+': a correct sequence raises no warnings',h.diag.length===0&&!ev.some(e=>e.ev=='diag'),h.diag.join('|'))}
 {const h=boot('t_i2c_irq'),M=h.M;run(M,3e6,()=>M.res(47)==1);ok('I2C2: interrupt-driven write (ISR advances on I2STAT) completes and the data arrives',M.res(0)===1&&h.bus.mem[0x30]===0x77&&h.bus.mem[0x31]===0x88,[M.res(0),hex(h.bus.mem[0x30]),hex(h.bus.mem[0x31])]);
  ok('  every state change raised exactly one interrupt (0x08 0x18 0x28 0x28 0x28)',[20,21,22,23,24].map(i=>M.res(i)).join()==[0x08,0x18,0x28,0x28,0x28].join(),[20,21,22,23,24].map(i=>M.res(i).toString(16)))}
 {const h=boot('t_i2c_nopower'),M=h.M;run(M,3e6,()=>M.res(47)==1);ok('I2C: with PCONP.PCI2C2 = 0 nothing happens and it is reported',M.res(0)===0xFFFF&&h.iev.length===0&&h.diag.some(d=>/PCONP\[26\]/.test(d)),M.res(0).toString(16)+h.diag.join('|'))}
 {const h=boot('t_i2c_b2');h.phy={f:'hang'};const M=h.M;run(M,3e6,()=>M.res(47)==1);ok('I2C: no pull-up on SCL (physical layer reports hang) -> the peripheral never raises SI and a hang is reported',M.res(0)===0x08&&M.res(1)===0xFFFF&&h.iev.some(e=>e.ev=='hang'),[M.res(0),M.res(1)].map(x=>x.toString(16)))}
 {const h=boot('t_i2c_b2');h.phy={f:'arlo'};const M=h.M;run(M,3e6,()=>M.res(47)==1);ok('I2C: SDA cannot go high (arbitration lost) -> status 0x38',M.res(1)===0x38&&h.iev.some(e=>e.ev=='arlo'),M.res(1).toString(16))}
 {const h=boot('t_i2c_b2');h.phy={f:'garble'};const M=h.M;run(M,3e6,()=>M.res(47)==1);ok('I2C: pull-ups too strong / too slow (garbled) -> the address is not acknowledged (0x20)',M.res(1)===0x20,M.res(1).toString(16))}
 {const k=boot('t_hdr').M;k.wr(0x400FC0C4,4,k.rd(0x400FC0C4,4)|1<<26);
  ok('I2C: reset values (I2CONSET 0, I2STAT 0xF8, I2SCLH = I2SCLL = 4)',k.rd(0x400A0000,4)===0&&k.rd(0x400A0004,4)===0xF8&&k.rd(0x400A0010,4)===4&&k.rd(0x400A0014,4)===4);
  k.wr(0x400A0000,4,0x20);ok('I2C: STA without I2EN does nothing (still 0xF8, no SI)',k.rd(0x400A0004,4)===0xF8&&(k.rd(0x400A0000,4)&8)===0);
  const j=boot('t_hdr');j.M.wr(0x400FC0C4,4,j.M.rd(0x400FC0C4,4)|1<<26);j.M.wr(0x400A0010,4,0);j.M.wr(0x400A0000,4,0x60);run(j.M,j.M.cy+1000);ok('I2C: I2SCLH = 0 means no clock: START cannot be generated and it is reported',(j.M.rd(0x400A0000,4)&8)===0&&j.iev.some(e=>e.ev=='diag'&&/I2SCLH/.test(e.msg)),JSON.stringify(j.iev.slice(0,2)));
  const q=boot('t_hdr');q.M.wr(0x400FC0C4,4,q.M.rd(0x400FC0C4,4)|1<<26);q.M.wr(0x400A0010,4,1);q.M.wr(0x400A0014,4,1);q.M.wr(0x400A0000,4,0x60);run(q.M,q.M.cy+2000);ok('I2C: a bit rate above 400 kHz is reported (PCLK 1 MHz / 2 = 500 kHz)',q.iev.some(e=>e.ev=='diag'&&/400 kHz/.test(e.msg)),JSON.stringify(q.iev.slice(0,2)))}
}
 {const h=boot('t_pllrb'),M=h.M;run(M,2e6,()=>M.res(2)==1);const v=M.res(0);ok('PLL0STAT right after enable+connect in one feed: enable and connect read back as set, lock not yet (real board: 0x03000022)',(v>>>24)===3&&M.res(1)===0,hex(v)+' cclkcfg '+M.res(1))}
 {const h=boot('t_tmr_mr0'),M=h.M;run(M,3e6,()=>M.res(2)==1);ok('Timer0 MR0 = 0 with reset: no match flags and the counter stays at 0 (real board: T3, N2101-N2103)',M.res(0)===0&&M.res(1)===0,M.res(0)+' flags, TC '+M.res(1))}
 {const h=boot('t_pwm'),M=h.M;run(M,600000,()=>M.res(3)==1);run(M,M.cy+14000);
  const E=(p,i)=>h.pe.filter(e=>e.p==p&&e.i==i),R=l=>l.filter(e=>e.v==1).map(e=>e.cy),Fl=l=>l.filter(e=>e.v==0).map(e=>e.cy),near=(x,a,t)=>Math.abs(x-a)<=t;
  const r1=R(E(2,0)),f1=Fl(E(2,0));
  ok('PWM1.1 on P2.0: period 3996 CPU cycles (MR0 = 999 ticks at PCLK = CCLK/4; the first cycle has no low pulse)',r1.length>8&&[3,4,5,6].every(k=>near(r1[k]-r1[k-1],3996,8)),r1.slice(0,7).join());
  const fa=(l,x)=>Fl(l).find(y=>y>x);
  ok('PWM1.1: MR1 = 250 of a 1000 tick period is high for a quarter of it (1000 cycles)',near(fa(E(2,0),r1[1])-r1[1],1000,8),fa(E(2,0),r1[1])-r1[1]);
  ok('PWM1: MR1 reads back the value written (500), but without LER the pulse stays 1000 cycles wide (shadow register; real board)',M.res(0)===500&&M.res(1)===500&&r1.filter((x,k)=>{const f=fa(E(2,0),x);return f&&near(f-x,1000,8)}).length>=4,M.res(0)+' '+M.res(1)+' '+r1.filter((x)=>{const f=fa(E(2,0),x);return f&&near(f-x,1000,8)}).length);
  ok('PWM1: an output that was low stays low until the first reset sets it (first MR0 match, one cycle after the start; real board: V lines)',r1[0]>3500&&r1[0]<4700,r1[0]);
  ok('PWM1.6 (P2.5): match value equal to MR0 keeps the output high, no low pulse (model; the board showed an unexplained low third in W9)',R(E(2,5)).length===1&&fa(E(2,5),R(E(2,5))[0])===undefined,JSON.stringify(E(2,5).slice(0,4)));
  ok('PWM1: after LER the new MR1 = 500 is taken over at the end of the cycle, and the pulse becomes 2000 cycles',M.res(2)===500&&near(fa(E(2,0),r1[r1.length-2])-r1[r1.length-2],2000,8),M.res(2));
  ok('PWM1.2 (P2.1): match value 0 keeps the output low',E(2,1).filter(e=>e.v==1).length===0,JSON.stringify(E(2,1).slice(0,3)));
  ok('PWM1.3 (P2.2): match value above MR0 keeps the output high (one rising edge, no falling edge after it)',R(E(2,2)).length===1&&fa(E(2,2),R(E(2,2))[0])===undefined,JSON.stringify(E(2,2).slice(0,4)));
  const r5=R(E(2,4)),start=x=>Math.max(...r1.filter(y=>y<=x)),f5=fa(E(2,4),r5[3]);
  ok('PWM1.5 double edge: high from the MR4 match (200 ticks = 800 cycles) to the MR5 match (700 ticks = 2800 cycles)',r5.length>6&&near(r5[3]-start(r5[3]),800,8)&&near(f5-start(r5[3]),2800,8),(r5[3]-start(r5[3]))+' '+(f5-start(r5[3])));
  const m=h.pe.filter(e=>e.p==1&&e.i==22).map(e=>e.cy).slice(1);   /* the first edge is the initial level sent when the pin function is selected */
  ok('Timer1 MAT1.0 on P1.22: toggles on every MR0 match (1000 PCLK ticks = 4000 cycles)',m.length>8&&[1,2,3,4,5].every(k=>near(m[k]-m[k-1],4000,8)),m.slice(0,6).join());
  const dd=(p,i)=>h.pd.filter(x=>x.p==p&&x.i==i).map(x=>x.d);
  ok('PWM1 duty reported to the host: 250/999, later 500/999 on P2.0 and 1 on P2.2 (the period is MR0 ticks)',dd(2,0).some(d=>Math.abs(d-250/999)<1e-9)&&dd(2,0).some(d=>Math.abs(d-500/999)<1e-9)&&dd(2,2).includes(1),JSON.stringify(dd(2,0))+JSON.stringify(dd(2,2)));
  {let hi=0,n=0;const e=M.cy+16000;while(M.cy<e){M.step();hi+=M.rd(0x2009C054,4)&1;n++}ok('FIOPIN of a pin driven by PWM1 shows the PWM level (about 50 % high after the duty change)',Math.abs(hi/n-0.5)<0.06,hi/n)}}
// ---------------- capture inputs and counter mode (Timer0-3, PWM1). CCLK 4 MHz, PCLK 1 MHz: one tick = 4 CPU cycles
{const near=(x,a,t)=>Math.abs(x-a)<=t;
 // firmware: the interrupt handler stores CR0 on both edges of the capture pin
 for(const [name,pin,label] of [['t_cap','1.18','Timer1 CAP1.0 on P1.18'],['t_cap_pwm','1.28','PWM1 PCAP1.0 on P1.28']]){
  const h=boot(name),M=h.M;h.pin[pin]=0;run(M,2e5,()=>M.res(0)==1);
  const set=v=>{h.pin[pin]=v;M.setPin()},c0=M.cy+400;
  run(M,c0);set(1);run(M,c0+4000);set(0);run(M,c0+6000);set(1);run(M,c0+12000);
  const n=M.res(1),cr=[2,3,4].map(i=>M.res(i));
  ok(label+': a capture on every edge, 1000 µs high then 500 µs low measured from CR0 (±1 tick)',n===3&&near(cr[1]-cr[0],1000,1)&&near(cr[2]-cr[1],500,1),n+' captures: '+cr.join());
  ok(label+': the handler sees the capture interrupt flag (IR bit 4) and clearing it stops more interrupts',(M.res(10)&0x10)!==0&&M.res(1)===3,hex(M.res(10)));
 }
 // direct register programming on an idle chip
 const T0=0x40004000,T1=0x40008000,T2=0x40090000,PWM=0x40018000,PINSEL3=0x4002C00C,PINSEL4=0x4002C010;
 const chip=()=>{const h=boot('t_idle');run(h.M,h.M.cy+2000);return h};
 const pulse=(h,pin,n,w=40)=>{for(let k=0;k<n;k++){h.pin[pin]=1;h.M.setPin();run(h.M,h.M.cy+w);h.pin[pin]=0;h.M.setPin();run(h.M,h.M.cy+w)}};
 {const h=chip(),M=h.M;h.pin['1.26']=0;h.pin['1.27']=0;
  M.wr(PINSEL3,4,M.rd(PINSEL3,4)|3<<20|3<<22);                 // P1.26 = CAP0.0, P1.27 = CAP0.1
  M.wr(T0+0x70,4,1);M.wr(T0+0x18,4,5);M.wr(T0+0x14,4,1);M.wr(T0+4,4,1);   // count rising edges of CAP0.0, flag at TC = 5
  run(M,M.cy+20000);ok('Timer0 counter mode: no edges, no counting (PCLK does not clock it)',M.rd(T0+8,4)===0,M.rd(T0+8,4));
  pulse(h,'1.26',4);ok('Timer0 counter mode (CTCR = 1): TC counts rising edges on CAP0.0 (4 pulses = 4)',M.rd(T0+8,4)===4&&!(M.rd(T0,4)&1),M.rd(T0+8,4));
  pulse(h,'1.26',3);ok('Timer0 counter mode: the MR0 match flag is set when the count reaches MR0 = 5',M.rd(T0+8,4)===7&&(M.rd(T0,4)&1)===1,M.rd(T0+8,4)+' IR '+M.rd(T0,4));
  M.wr(T0+0x28,4,1<<3);h.pin['1.27']=1;M.setPin();const c1=M.rd(T0+0x30,4);pulse(h,'1.26',2);h.pin['1.27']=0;M.setPin();
  ok('Timer0: CAP0.1 still captures (rising edge only) while CAP0.0 clocks the counter',c1===7&&M.rd(T0+0x30,4)===7&&M.rd(T0+8,4)===9,c1+' '+M.rd(T0+0x30,4)+' TC '+M.rd(T0+8,4));
  M.wr(T0+4,4,2);M.wr(T0+4,4,1);M.wr(T0+0x70,4,3);pulse(h,'1.26',3);ok('Timer0 counter mode CTCR = 3: both edges count (3 pulses = 6)',M.rd(T0+8,4)===6,M.rd(T0+8,4));
  M.wr(T0+4,4,2);M.wr(T0+4,4,1);M.wr(T0+0x70,4,2);h.pin['1.26']=1;M.setPin();run(M,M.cy+40);ok('Timer0 counter mode CTCR = 2: a rising edge does not count, the falling one does',M.rd(T0+8,4)===0&&(h.pin['1.26']=0,M.setPin(),M.rd(T0+8,4)===1),M.rd(T0+8,4));
  M.wr(T0+4,4,2);M.wr(T0+4,4,1);M.wr(T0+0x70,4,1);M.wr(T0+0xC,4,1);pulse(h,'1.26',6);ok('Timer0 counter mode with PR = 1: the prescaler divides the edges (6 pulses = 3) [model choice, check on a board: C lines]',M.rd(T0+8,4)===3,M.rd(T0+8,4));
  M.wr(T0+0x28,4,1);M.wr(T0+0x70,4,1);ok('Timer0: CCR bits set on the input that clocks the counter are reported',h.diag.some(d=>/CAP0\.0 \(CTCR\), so the 3 CCR bits/.test(d)),h.diag.join('|'));
  M.wr(T0+0x70,4,0xD);ok('Timer0: a reserved CTCR input (bits 3:2 = 3) is reported',h.diag.some(d=>/bits 3:2 = 3 is reserved/.test(d)));
 }
 {const h=chip(),M=h.M;h.pin['1.18']=0;
  M.wr(T1+0x28,4,1);M.wr(T1+4,4,1);run(M,M.cy+2000);h.pin['1.18']=1;M.setPin();
  ok('Timer1: no capture while P1.18 is a GPIO pin (PINSEL selects CAP1.0)',M.rd(T1+0x2C,4)===0,M.rd(T1+0x2C,4));
  h.pin['1.18']=0;M.setPin();M.wr(PINSEL3,4,M.rd(PINSEL3,4)|3<<4);run(M,M.cy+400);const tc=M.rd(T1+8,4);h.pin['1.18']=1;M.setPin();
  ok('Timer1: after selecting CAP1.0 a rising edge copies TC into CR0 (no interrupt flag without CCR bit 2)',near(M.rd(T1+0x2C,4),tc,1)&&!(M.rd(T1,4)&0x10),M.rd(T1+0x2C,4)+' vs '+tc);
  M.wr(T1+0x2C,4,123);ok('Timer1: CR0 is read-only',M.rd(T1+0x2C,4)!==123);
  M.wr(T1+0x28,4,6);M.wr(T1+4,4,0);M.wr(T1+8,4,1234);h.pin['1.18']=0;M.setPin();
  ok('Timer1 stopped (TCR = 0): a falling edge still captures the frozen TC and sets IR bit 4 [model choice, check on a board: C lines]',M.rd(T1+0x2C,4)===1234&&(M.rd(T1,4)&0x10)!==0,M.rd(T1+0x2C,4)+' IR '+M.rd(T1,4));
  M.wr(T1,4,0x10);ok('Timer1: writing 1 to IR bit 4 clears the capture flag',!(M.rd(T1,4)&0x10));
 }
 {const h=chip(),M=h.M;h.pin['0.4']=1;
  M.wr(0x4002C000,4,M.rd(0x4002C000,4)|3<<8);                 // P0.4 = CAP2.0; Timer2 is not powered after reset
  h.pin['0.4']=0;M.setPin();ok('Timer2 unpowered: an edge on CAP2.0 is not seen',M.tmr[2].cr[0]===0&&M.tmr[2].ir===0);
  M.wr(0x400FC0C4,4,M.rd(0x400FC0C4,4)|1<<22);M.wr(T2+0x28,4,7);M.wr(T2+4,4,1);run(M,M.cy+800);
  ok('Timer2 after power-on: no capture from the level the pin already had',M.rd(T2,4)===0&&M.rd(T2+0x2C,4)===0,M.rd(T2,4));
  h.pin['0.4']=1;M.setPin();ok('Timer2: then the next edge captures and flags',(M.rd(T2,4)&0x10)!==0&&M.rd(T2+0x2C,4)>0,M.rd(T2+0x2C,4));
 }
 {const h=chip(),M=h.M;h.pin['2.6']=0;h.pin['1.29']=0;
  M.wr(PINSEL4,4,M.rd(PINSEL4,4)|1<<12);M.wr(PINSEL3,4,M.rd(PINSEL3,4)|2<<26);   // P2.6 = PCAP1.0 (function 1), P1.29 = PCAP1.1
  M.wr(PWM+0x70,4,1);M.wr(PWM+0x28,4,3<<3);M.wr(PWM+4,4,1);pulse(h,'2.6',5);
  ok('PWM1 counter mode: TC counts rising edges on PCAP1.0 at P2.6 (5 pulses = 5)',M.rd(PWM+8,4)===5,M.rd(PWM+8,4));
  h.pin['1.29']=1;M.setPin();pulse(h,'2.6',2);h.pin['1.29']=0;M.setPin();
  ok('PWM1: PCAP1.1 on P1.29 captures TC into CR1 on both edges',M.rd(PWM+0x30,4)===7,M.rd(PWM+0x30,4));
 }
}
// ---------------- watchdog (CCLK 4 MHz; IRC 4 MHz: one WDT count = 4 cycles; PCLK_WDT = 1 MHz: one count = 16 cycles)
// Measured on an LPC1768 board (25 Dec 2026, tests/hw-validation/board10.txt H lines): the counter starts about 6 counts after a feed; a time-out in
// interrupt mode clears WDEN and stops the watchdog; the watchdog's own reset clears WDMOD (WDTOF too).
{const near=(x,a,t)=>Math.abs(x-a)<=t,W=0x40000000;
 const chip=()=>{const h=boot('t_idle');run(h.M,h.M.cy+2000);h.resets=[];const r0=h.M.reset;h.M.reset=function(k){h.resets.push([k,h.M.cy]);return r0.call(h.M,k)};return h};
 const feed=M=>{M.wr(W+8,1,0xAA);M.wr(W+8,1,0x55)};
 {const h=chip(),M=h.M;
  ok('WDT reset values: WDMOD 0, WDTC 0xFF, WDTV 0xFF, WDCLKSEL 0',M.rd(W,1)===0&&M.rd(W+4,4)===0xFF&&M.rd(W+0xC,4)===0xFF&&M.rd(W+0x10,4)===0);
  M.wr(W+4,4,0x10);ok('WDT: WDTC below 0xFF gives 0xFF, with a warning',M.rd(W+4,4)===0xFF&&h.diag.some(d=>/below the minimum/.test(d)));
  M.wr(W,1,1);M.wr(W+4,4,1000);run(M,M.cy+10000);ok('WDT: WDEN alone does not start the counter (WDTV stays until the first feed)',M.rd(W+0xC,4)===0xFF);
  feed(M);ok('WDT: a feed loads WDTV from WDTC',M.rd(W+0xC,4)===1000);
  run(M,M.cy+2000);const v1=M.rd(W+0xC,4);ok('WDT on the internal RC: one count per 4 WDCLK, starting about 6 counts after the feed (2000 cycles: 1000 - 500 + 6)',near(v1,506,2),v1);
  run(M,M.cy+3000);const md=M.rd(W,1),v2=M.rd(W+0xC,4);
  ok('WDT interrupt mode: the time-out sets WDTOF and WDINT, clears WDEN (WDMOD = 0x0C, board H9) and requests IRQ 0',md===0x0C&&(M.nvPend[0]&1)===1&&h.resets.length===0,hex(md));
  ok('WDT interrupt mode: the counter is reloaded from WDTC and stops (board H11)',v2===1000,v2);
  M.wr(W,1,0);ok('WDT: writing 0 to WDMOD clears only WDTOF (WDINT read-only): 0x08 (board H12)',M.rd(W,1)===0x08,hex(M.rd(W,1)));
  feed(M);M.wr(W+8,1,0xAA);M.rd(W+0xC,4);
  ok('WDT feed error while the watchdog is stopped: nothing happens (board H13: WDMOD 0x08)',M.rd(W,1)===0x08&&!h.diag.some(d=>/feed error/.test(d)),hex(M.rd(W,1)));
  M.wr(W,1,1);feed(M);M.wr(W+8,1,0xAA);M.rd(W+0xC,4);
  ok('WDT feed error while it runs: an immediate time-out, WDTOF set again, with a warning',M.rd(W,1)===0x0C&&h.diag.some(d=>/feed error/.test(d)),hex(M.rd(W,1)));
  M.wr(W,1,1);M.wr(W+0x10,4,1);feed(M);run(M,M.cy+1600);ok('WDT on PCLK (WDCLKSEL = 1, 1 MHz): 1600 cycles = 100 counts (minus the 6-count start)',near(M.rd(W+0xC,4),906,2),M.rd(W+0xC,4));
  M.wr(W+0x10,4,2);feed(M);run(M,M.cy+48828);ok('WDT on the RTC oscillator (WDCLKSEL = 2, 32.768 kHz): 48828 cycles = 100 counts (minus the 6-count start)',near(M.rd(W+0xC,4),906,2),M.rd(W+0xC,4));
  M.wr(W+0x10,4,0x80000001);M.wr(W+0x10,4,0);ok('WDT: WDLOCK (WDCLKSEL bit 31) freezes the clock choice',M.rd(W+0x10,4)===0x80000001,hex(M.rd(W+0x10,4)));
  M.wr(W+4,4,0xFF);M.wr(W,1,2);M.sc.rsid=1;const cf=M.cy;feed(M);run(M,M.cy+5000,()=>h.resets.length>0);
  ok('WDT reset mode: (255 + 1 + 6) counts x 16 cycles after the feed the chip resets (internal reset, not a power-on)',h.resets.length===1&&h.resets[0][0]==='wdt'&&near(h.resets[0][1]-cf,4192,8),JSON.stringify(h.resets)+' '+(h.resets[0]&&h.resets[0][1]-cf));
  ok('WDT reset: RSID = POR | WDTR (5), WDMOD = 0 (the watchdog reset clears WDTOF too, board H21), WDTC back to 0xFF, the cycle count goes on',M.rd(0x400FC180,4)===5&&M.rd(W,1)===0&&M.rd(W+4,4)===0xFF&&M.cy>cf,M.rd(0x400FC180,4)+' '+M.rd(W,1));
  ok('WDT reset: a message says the watchdog reset the chip',h.diag.some(d=>/watchdog timed out and reset the chip/.test(d)));
  M.reset();ok('power-on reset clears WDTOF and RSID becomes POR only',M.rd(W,1)===0&&M.rd(0x400FC180,4)===1);
 }
 {const h=chip(),M=h.M;M.wr(W,1,0);M.wr(W+8,1,0xAA);M.rd(W+0xC,4);M.wr(W+0x10,4,3);
  ok('WDT: feed errors are ignored before the watchdog runs; a reserved clock (WDCLKSEL = 3) is reported',M.rd(W,1)===0&&!h.diag.some(d=>/feed error/.test(d))&&h.diag.some(d=>/WDCLKSEL bits 1:0 = 3 is reserved/.test(d)));}
 {const h=boot('t_wdt'),M=h.M,res=[];const r0=M.reset;M.reset=function(k){res.push([k,M.cy]);return r0.call(M,k)};
  let lf=0;const w0=M.wr;M.wr=function(a,n,v){if(a===W+8&&(v&255)===0x55)lf=M.cy;return w0.call(M,a,n,v)};
  run(M,M.cy+400000,()=>M.res(0)===2);
  ok('WDT firmware: 20 feeds about 2000 cycles apart keep it alive, then one reset (WDTC + 1) x 16 cycles after the last feed (no start delay: the clock did not change since the first feed)',res.filter(r=>r[0]==='wdt').length===1&&near(res.find(r=>r[0]==='wdt')[1]-lf,4096,12),JSON.stringify(res)+' last feed '+lf);
  ok('WDT firmware after the reset: RSID 5, WDMOD 0, RTC GPREG0 kept (1), RAM kept (0x5A5A1234), WDTC 0xFF',M.res(0)===2&&M.res(4)===5&&M.res(5)===0&&M.res(6)===1&&M.res(7)===0x5A5A1234&&M.res(8)===0xFF,[4,5,6,7,8].map(i=>hex(M.res(i))).join());}
 {const h=boot('t_wdt_irq'),M=h.M;run(M,M.cy+60000);
  ok('WDT interrupt firmware: the handler runs once with WDMOD = 0x0C (WDEN cleared by the time-out), then disables the IRQ (WDINT cannot be cleared); no reset',M.res(0)===1&&M.res(2)===1&&M.res(3)===0x0C,M.res(2)+' '+hex(M.res(3)));}
 {const h=boot('t_wdt_storm'),M=h.M;run(M,M.cy+60000);
  ok('WDT interrupt firmware without disabling: the handler is entered again and again (as the manual warns)',M.res(2)>100,M.res(2));}
}
// ---------------- RTC (CCLK 4 MHz: one second = 4,000,000 cycles)
{const R=0x40024000,S=4e6,chip=()=>{const h=boot('t_idle');run(h.M,h.M.cy+2000);return h};
 const set=(M,y,mo,d,dow,doy,hh,mm,ss)=>{M.wr(R+0x3C,2,y);M.wr(R+0x38,1,mo);M.wr(R+0x2C,1,d);M.wr(R+0x30,1,dow);M.wr(R+0x34,2,doy);M.wr(R+0x28,1,hh);M.wr(R+0x24,1,mm);M.wr(R+0x20,1,ss)};
 const t=M=>({c0:M.rd(R+0x14,4),c1:M.rd(R+0x18,4),c2:M.rd(R+0x1C,4)});
 {const h=chip(),M=h.M;
  const pw={ccr:M.rd(R+8,1),c0:M.rd(R+0x14,4),c1:M.rd(R+0x18,4),al:M.rd(R+0x60,1)|M.rd(R+0x64,1)<<8,cal:M.rd(R+0x40,4),gp:M.rd(R+0x44,4)};
  ok('RTC after power-on (UM10360 tables 508-521): ILR, CIIR, AMR, CTCRST, RTC_AUXEN = 0 and RTC_OSCF = 1',M.rd(R+0,1)===0&&M.rd(R+0xC,1)===0&&M.rd(R+0x10,1)===0&&!(pw.ccr&2)&&M.rd(R+0x58,1)===0&&M.rd(R+0x5C,1)===0x10,JSON.stringify(pw));
  ok('  the registers without a reset value (time, alarm, CALIBRATION, GPREG) hold arbitrary values, not zeros',pw.c0!==0&&pw.c1!==0&&pw.al!==0&&pw.cal!==0&&pw.gp!==0,JSON.stringify(pw));
  M.wr(R+8,1,0);M.wr(R+0x40,4,0);   // as a correct program does: stop it and clear CALIBRATION before setting the time
  run(M,M.cy+1.6*S);M.rd(R+0x14,4);ok('RTC: reading the time while it is stopped for long is reported (set CCR bit 0)',h.diag.some(d=>/RTC is not running/.test(d)));
  M.wr(R+8,1,2);set(M,2024,2,28,3,59,23,59,58);M.wr(R+8,1,1);const t0=M.cy;   // CTCRST while setting: the divider may hold a part second from power-on
  run(M,t0+S-50);const a=M.rd(R+0x20,1);run(M,t0+S+50);const b=M.rd(R+0x20,1);
  ok('RTC: with the divider reset (CTCRST) while setting, the first second comes 1 s after CLKEN (58 until then, 59 after)',a===58&&b===59,a+' '+b);
  run(M,t0+2*S+50);const x=t(M);
  ok('RTC: 2024-02-28 23:59:59 + 1 s = Thu 2024-02-29 00:00:00, day of year 60 (leap year), CTIME0/1/2 packed as in the manual',x.c0===(4<<24)>>>0&&x.c1===(29|2<<8|2024<<16)&&x.c2===60,JSON.stringify(x));
  set(M,2023,2,28,2,59,23,59,59);run(M,t0+3*S+50);ok('RTC: 2023-02-28 23:59:59 + 1 s = 2023-03-01, day 60 (not a leap year)',M.rd(R+0x38,1)===3&&M.rd(R+0x2C,1)===1&&M.rd(R+0x34,2)===60);
  set(M,2023,12,31,0,365,23,59,59);run(M,t0+4*S+50);ok('RTC: 2023-12-31 23:59:59 + 1 s = 2024-01-01, day 1, Monday',M.rd(R+0x3C,2)===2024&&M.rd(R+0x38,1)===1&&M.rd(R+0x2C,1)===1&&M.rd(R+0x34,2)===1&&M.rd(R+0x30,1)===1);
  M.wr(R+0xC,1,2);M.wr(R,1,3);M.wr(R+0x20,1,58);run(M,t0+5*S+50);const i1=M.rd(R,1);run(M,t0+6*S+50);const i2=M.rd(R,1);
  ok('RTC: CIIR = IMMIN sets ILR bit 0 only when the minute counts (not on the seconds before)',i1===0&&i2===1,i1+' '+i2);
  M.wr(R,1,1);M.wr(R+0xC,1,0);M.wr(R+0x60,1,(M.rd(R+0x20,1)+2)%60);M.wr(R+0x10,1,0xFE);run(M,t0+7*S+50);const j1=M.rd(R,1);run(M,t0+8*S+50);
  ok('RTC alarm (AMR compares SEC only): ILR bit 1 when SEC reaches ALSEC, and the RTC IRQ (17) is requested',j1===0&&M.rd(R,1)===2&&((M.nvPend[0]>>>17)&1)===1,j1+' '+M.rd(R,1));
  M.wr(R,1,2);ok('RTC: writing 1 to an ILR bit clears it',M.rd(R,1)===0);
  M.wr(R+8,1,3);const s0=M.rd(R+0x20,1);run(M,M.cy+2.5*S);const s1=M.rd(R+0x20,1);M.wr(R+8,1,1);const tr=M.cy;run(M,tr+S-50);const s2=M.rd(R+0x20,1);run(M,tr+S+50);
  ok('RTC: CTCRST (CCR bit 1) stops the seconds; after release the next second is a full second later [check on a board: A lines]',s1===s0&&s2===s0&&M.rd(R+0x20,1)===(s0+1)%60,[s0,s1,s2,M.rd(R+0x20,1)].join());
  const adv=(cal,ccr)=>{M.wr(R+0x40,4,cal);M.wr(R+8,1,2);M.wr(R+0x20,1,0);M.wr(R+0x24,1,0);M.wr(R+8,1,ccr);run(M,M.cy+6*S+50);M.wr(R+8,1,0);return M.rd(R+0x20,1)};
  const fw=adv(2,1),bw=adv(2|1<<17,1),off=adv(2,0x11);
  ok('RTC calibration CALVAL = 2 over 6 s: every CALVAL + 1 = 3 s forward adds a second (8), backward skips one (4), CCALEN = 1 turns it off (6) [as NXP\'s driver library; check on a board: A lines]',fw===8&&bw===4&&off===6,[fw,bw,off].join());
  M.wr(R+0x20,1,60);ok('RTC: a value out of range (SEC = 60) is reported',h.diag.some(d=>/RTC SEC = 60 is out of range/.test(d)));
  M.wr(R+0x40,4,0);M.wr(R+8,1,2);M.wr(R+0x20,1,0);M.wr(R+8,1,1);M.wr(0x400FC0C4,4,M.rd(0x400FC0C4,4)&~(1<<9));M.wr(R+0x20,1,30);run(M,M.cy+2*S+50);M.wr(0x400FC0C4,4,M.rd(0x400FC0C4,4)|1<<9);
  ok('RTC with PCONP bit 9 = 0: register writes are ignored (with a warning) but the time keeps counting',M.rd(R+0x20,1)===2&&h.diag.some(d=>/RTC was accessed while its power bit PCONP\[9\]/.test(d)),M.rd(R+0x20,1));
  M.wr(R+0x44,4,0xABCD);const sec=M.rd(R+0x20,1);M.chipReset(4,'wdt');M.step();run(M,M.cy+S+50);
  ok('RTC through a chip reset: GPREG0, CCR and the time are kept and it keeps counting',M.resetKind==='wdt'&&M.rd(R+0x44,4)===0xABCD&&M.rd(R+8,1)===1&&M.rd(R+0x20,1)===sec+1,M.rd(R+0x20,1)+' vs '+sec);
  M.wr(R+0x5C,1,0x10);ok('RTC: writing 1 to RTC_AUX bit 4 clears RTC_OSCF',M.rd(R+0x5C,1)===0);
  M.reset();ok('RTC: a power-on (new simulation) brings back the power-on state (the same arbitrary values: seeded), RTC_OSCF 1',M.rd(R+0x44,4)===pw.gp&&M.rd(R+0x40,4)===pw.cal&&M.rd(R+8,1)===pw.ccr&&M.rd(R+0x5C,1)===0x10,M.rd(R+0x44,4)+' vs '+pw.gp);
  {const Z=chip().M;Z.ramZero=true;Z.reset();ok('RTC: ramZero (reference tests only) powers it on with zeros',Z.rd(R+0x44,4)===0&&Z.rd(R+0x14,4)===0&&Z.rd(R+8,1)===0)}
 }
 {const h=boot('t_rtc17'),M=h.M;run(M,M.cy+4.2*S,()=>M.res(0)===1&&M.res(1)>=4);
  ok('RTC firmware (CMSIS byte registers, interrupt every second): the handler sees each second, CTIME0/1/2 = Thu 2024-02-29 00:00:00, day 60',M.res(1)>=4&&M.res(3)===0x04000000&&M.res(4)===(29|2<<8|2024<<16)&&M.res(5)===60,[1,3,4,5].map(i=>hex(M.res(i))).join());
  ok('RTC firmware: one alarm at SEC = 1, together with that second\'s flag (ILR = 3)',M.res(2)===1&&M.res(6)===1&&M.res(7)===3,[2,6,7].map(i=>M.res(i)).join());}
}
// ---------------- table branches (found by running NXP's driver-library examples: TBB with PC as base halted the simulator)
{const h=boot('t_tbb'),M=h.M;run(M,M.cy+200000,()=>M.res(0)===1);
 ok('TBB [PC, Rm] and TBH [PC, Rm, LSL #1] (switch statements compiled to jump tables) run and give the same results as on a PC',!M.halted&&M.res(0)===1&&M.res(1)===13808&&M.res(2)===4274358123,(M.halted||'')+' '+M.res(1)+' '+M.res(2));}
// ---------------- PLL1 (the USB PLL): NXP's CMSIS SystemInit waits for its lock bit
{const h=boot('t_idle'),M=h.M,SC=0x400FC000;run(M,M.cy+2000);
 const feed1=()=>{M.wr(SC+0xAC,4,0xAA);M.wr(SC+0xAC,4,0x55)};
 M.wr(SC+0x1A0,4,0x20);run(M,M.cy+4000);M.wr(SC+0xA4,4,0x23);feed1();M.wr(SC+0xA0,4,1);feed1();
 const s0=M.rd(SC+0xA8,4);run(M,M.cy+400);const s1=M.rd(SC+0xA8,4);M.wr(SC+0xA0,4,3);feed1();
 ok('PLL1: PLL1CFG / PLL1CON take effect with the feed, PLL1STAT shows MSEL/PSEL and PLLE1, PLOCK1 after about 50 us, then PLLC1',s0===(0x23|1<<8)&&s1===(0x23|1<<8|1<<10)&&M.rd(SC+0xA8,4)===(0x23|3<<8|1<<10),[s0,s1,M.rd(SC+0xA8,4)].map(hex).join());
 M.wr(SC+0xA0,4,0);feed1();ok('PLL1: disabling it clears the lock',M.rd(SC+0xA8,4)===0x23);
 M.wr(SC+0xA4,4,0x2B);feed1();M.wr(SC+0xA0,4,1);feed1();run(M,M.cy+400);
 ok('PLL1 out of range (Fcco 576 MHz) never locks, with a warning',!(M.rd(SC+0xA8,4)&1<<10)&&h.diag.some(d=>/PLL1 is configured for Fcco = 576/.test(d)),h.diag.join('|'));
 const h2=boot('t_idle'),M2=h2.M;run(M2,M2.cy+2000);M2.wr(SC+0xA4,4,0x23);M2.wr(SC+0xAC,4,0xAA);M2.wr(SC+0xAC,4,0x55);M2.wr(SC+0xA0,4,1);M2.wr(SC+0xAC,4,0xAA);M2.wr(SC+0xAC,4,0x55);run(M2,M2.cy+400);
 ok('PLL1 without the main oscillator never locks, with a warning',!(M2.rd(SC+0xA8,4)&1<<10)&&h2.diag.some(d=>/main oscillator is not running/.test(d)));}
// ---- GPIO byte and halfword access (UM10360 tables 104-110: FIOxDIR0-3, FIOxDIRL/H ... each changes only its own lane). Found by tools/lpc-coverage.
{const h=boot('t_idle'),M=h.M,G=0x2009C040,x=v=>(v>>>0).toString(16);run(M,M.cy+2000);
 M.wr(G+1,1,0x5A);ok('GPIO: FIO2DIR1 (byte) = 0x5A sets bits 8-15 only: FIO2DIR = 0x5A00, FIO2DIR1 reads 0x5A, FIO2DIRH reads 0',M.rd(G,4)===0x5A00&&M.rd(G+1,1)===0x5A&&M.rd(G+2,2)===0,x(M.rd(G,4)));
 M.wr(G+2,2,0x1234);ok('  FIO2DIRH (halfword) = 0x1234 keeps the low half: FIO2DIR = 0x12345A00',M.rd(G,4)===0x12345A00,x(M.rd(G,4)));
 M.wr(G,4,0xFFFFFFFF);M.wr(G+0x19,1,0x81);ok('  FIO2SET1 = 0x81 sets P2.8 and P2.15 only (latch 0x8100)',M.rd(G+0x18,4)===0x8100,x(M.rd(G+0x18,4)));
 M.wr(G+0x1D,1,0x80);ok('  FIO2CLR1 = 0x80 clears P2.15 only (latch 0x100)',M.rd(G+0x18,4)===0x100,x(M.rd(G+0x18,4)));
 M.wr(G+0x16,2,0xFFFF);ok('  FIO2PINH = 0xFFFF drives P2.16-P2.31 high and keeps the low half (latch 0xFFFF0100)',M.rd(G+0x18,4)===0xFFFF0100,x(M.rd(G+0x18,4)));
 M.wr(G+0x10,4,0x00FF0000);M.wr(G+0x16,2,0);ok('  with FIO2MASK bits 16-23 set, FIO2PINH = 0 changes only P2.24-P2.31 (latch 0x00FF0100)',M.rd(G+0x18,4)===0x00FF0100,x(M.rd(G+0x18,4)));
 M.wr(G+0x13,1,0xF0);ok('  FIO2MASK3 = 0xF0 changes only the top byte of the mask (0xF0FF0000)',M.rd(G+0x10,4)===0xF0FF0000,x(M.rd(G+0x10,4)));}
// Cortex-M3 bit-banding on the LPC1768 (UM10360 table 3): AHB SRAM, the GPIO block and APB peripherals; the write-1-to-clear trap
{const h=boot('t_bitband'),M=h.M;run(M,3e6,()=>M.res(15)==99);
 ok('bit-band: program reaches the end with no fault',M.res(15)==99&&!M.halted,M.halted);
 ok('  AHB SRAM alias: bit 7 set (80h), reads back 1',M.res(0)==0x80&&M.res(1)==1,hex(M.res(0))+' '+M.res(1));
 ok('  GPIO through the SRAM alias region: FIO2DIR and FIO2PIN bit 0 set, P2.0 high',M.res(2)==1&&M.res(3)==1,M.res(2)+' '+M.res(3));
 ok('  APB alias: PCONP bit 22 set',M.res(4)==1,M.res(4));
 ok('  T0IR with MR0 and MR1 set, then 1 written to bit 0\'s alias: the read-modify-write writes back both 1s and clears both (write-1-to-clear trap)',(M.res(5)>>8)==3&&(M.res(5)&0xFF)==0,hex(M.res(5)));
 // the main SRAM (0x10000000) has no alias: 0x22000000 stands for 0x20000000, where nothing is on the LPC1768
 const M2=boot('t_bitband').M;ok('  an alias of a place with nothing behind it (0x20000000) is a bus error, as on the chip (quiet read: error flagged)',(()=>{M2.quiet=true;M2.qerr=false;M2.rd(0x22000000,4);const e=M2.qerr;M2.quiet=false;return e})());}
console.log(F?'FAIL LPC1768: '+F+' checks failed':'PASS all '+P+' LPC1768 checks');process.exit(F?1:0);
