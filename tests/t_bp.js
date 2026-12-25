// STM32F103 (Blue Pill) chip tests: real firmware (tests/fw/bp, built with the PinForge toolchain) on the emulator extracted from
// public/simulator/index.html, checked against RM0008 and the STM32F103x8 data sheet. Step 1 of the Blue Pill work (13 Dec 2026):
// RCC, GPIO, AFIO, EXTI, TIM1-4, ADC1/2 (and the register-level checks of tools/f1-coverage).
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {CM3}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {CM3}')();
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>{const m=cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'));return m?parseInt(m[1],16):null};
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const hex=v=>'0x'+(v>>>0).toString(16);
function boot(name){const h={gpio:[],tx:[],diag:[],notes:[],pin:{},an:{},ar:{},pe:[],pd:{},spi:[],spiEnds:[],i2c:[],i2cN:0,i2cev:[],M:null};
 h.host={pwmEdge:(p,i,v)=>h.pe.push({p,i,v,cy:h.M.cy}),pwm:(p,i,d)=>{h.pd[p+'.'+i]=d},gpio:(p,i,q)=>h.gpio.push({p,i,q,cy:h.M?h.M.cy:0}),
  readPin:(p,i,cnf,odr)=>{const k=p+'.'+i;return k in h.pin?h.pin[k]:(cnf==2?odr:0)},uartTx:(k,c,bc)=>h.tx.push({k,c,bc,cy:h.M.cy}),serial(){},
  diag:(m,note)=>(note?h.notes:h.diag).push(m),analog:ch=>h.an[ch]||0,analogR:ch=>ch in h.ar?h.ar[ch]:100,
  i2cRise:()=>h.rise||0,i2cEv:o=>h.i2cev.push(o),i2c:(k,op,x)=>{h.i2c.push({k,op,x});if(op=='addr')return (x>>1)==0x50;if(op=='read')return 0x41+(h.i2cN++);return true},
  spiXfer:(k,o)=>{h.spi.push({k,...o});return h.spiReply?h.spiReply(k,o):undefined},spiEnd:(k,o)=>h.spiEnds.push({k,cy:o.cy})};
 const M=new CM3(h.host);M.load(fs.readFileSync(out(name)+'.bin'));M.reset();h.M=M;
 const ra=sym(name,'res')-0x20000000;M.res=i=>(M.ram[ra+4*i]|M.ram[ra+4*i+1]<<8|M.ram[ra+4*i+2]<<16|M.ram[ra+4*i+3]<<24)>>>0;
 h.word=s=>{const a=sym(name,s)-0x20000000;return (M.ram[a]|M.ram[a+1]<<8|M.ram[a+2]<<16|M.ram[a+3]<<24)>>>0};
 h.st=[];h.run=(max,stop)=>{let last=-1;while(M.cy<max&&!M.halted){M.step();const s=M.res(31);if(s!==last){h.st.push({s,cy:M.cy,clk:M.sysclk()});last=s}if(stop&&stop())break}return h};
 h.at=s=>{const e=h.st.find(x=>x.s===s);return e?e.cy:-1};
 h.setPin=(p,i,v)=>{h.pin[p+'.'+i]=v;M.setPin()};
 return h}
const run=(M,max,stop)=>{while(M.cy<max&&!M.halted){M.step();if(stop&&stop())break}return M};

// ---------------- RCC
{const h=boot('bp_rcc'),M=h.M;h.run(4e6,()=>M.res(31)==99);
 ok('RCC: CR after reset = 0x....83 (HSION, HSIRDY, HSITRIM = 16; HSICAL is factory data)',(M.res(0)&0xFFFF00FF)==0x83,hex(M.res(0)));
 ok('RCC: CFGR after reset = 0, AHBENR = 0x14 (SRAM, FLITF)',M.res(1)==0&&M.res(3)==0x14,hex(M.res(1))+' '+hex(M.res(3)));
 ok('RCC: CSR after power-on = 0x0C000000 (PORRSTF + PINRSTF)',M.res(2)==0x0C000000,hex(M.res(2)));
 ok('RCC: HSERDY is not set at once',M.res(4)==0);
 const hse=(h.at(2)-h.at(1))/8e6*1e3;ok('RCC: the HSE takes its start-up time (data sheet tSU(HSE) 2 ms)',hse>1.9&&hse<2.2,hse.toFixed(3)+' ms');
 const pll=(h.at(4)-h.at(3))/8e6*1e6;ok('RCC: the PLL locks in about 200 us (data sheet tLOCK: at most 200 us)',pll>150&&pll<260,pll.toFixed(1)+' us');
 ok('RCC: SW = PLL before PLLRDY: SWS still shows the HSI',M.res(5)==0,hex(M.res(5)));
 ok('RCC: after lock SWS = PLL and the CPU runs at 72 MHz',M.res(6)==8&&h.st.find(x=>x.s==5).clk==72e6,hex(M.res(6))+' '+h.st.find(x=>x.s==5).clk);
 ok('RCC: PLLMUL cannot change while the PLL runs (still x9)',M.res(7)==7,M.res(7));
 ok('RCC: the HSE cannot be stopped while it feeds the PLL in use',M.res(8)==((1<<16)|(1<<17)),hex(M.res(8)));
 ok('RCC: the HSI can be stopped once it is not in use',M.res(9)==0);
 ok('RCC: HSE and PLL ready interrupts (RCC_IRQn) with HSERDYF / PLLRDYF',M.res(10)==2,M.res(10)+' '+hex(M.res(11)));
 ok('RCC: a peripheral without its clock ignores writes and reads 0',M.res(12)==0);
 ok('RCC: with TIM2EN the register works',M.res(13)==1234,M.res(13));
 ok('RCC: APB1RSTR.TIM2RST puts TIM2 back to its reset state (ARR = 0xFFFF)',M.res(14)==0xFFFF,hex(M.res(14)));
 ok('RCC: AHBENR keeps only its implemented bits (DMA1EN, SRAMEN, FLITFEN, CRCEN)',M.res(15)==0x55,hex(M.res(15)));
 ok('RCC: SYSRESETREQ sets SFTRSTF + PINRSTF and keeps PORRSTF until RMVF',(M.res(20)>>>24)==0x1C,hex(M.res(20)));
 ok('RCC: RAM survives a system reset',M.res(21)==0xC0FFEE,hex(M.res(21)));
 ok('RCC: RMVF clears the reset flags',(M.res(22)>>>24)==0,hex(M.res(22)));
 ok('RCC: after the reset the chip runs from the HSI again (8 MHz)',M.sysclk()==8e6,M.sysclk())}

// ---------------- GPIO, AFIO, EXTI
{const h=boot('bp_gpio'),M=h.M;h.pin['0.0']=1;h.pin['0.1']=1;h.pin['0.2']=0;
 const pb3=()=>{const g=h.gpio.filter(e=>e.p==1&&e.i==3);return g.length?g[g.length-1].q:null};
 h.run(2e6,()=>M.res(31)==1);const q1=pb3();
 h.run(2e6,()=>M.res(31)==2);const q2=pb3();
 h.run(4e6,()=>M.res(31)==3);const c3=M.cy;run(M,c3+200000);const slept=M.res(31)==3&&!!M.sleeping;
 h.setPin(0,1,0);run(M,M.cy+2000,()=>M.res(31)==4);
 ok('AFIO: without RCC_APB2ENR.AFIOEN a write to EXTICR is lost (reads 0 then, and still 0 with the clock on)',M.res(0)==0&&M.res(1)==0,M.res(0)+' '+M.res(1));
 ok('AFIO: the lost write is reported',h.diag.some(m=>/AFIO was written while its clock is off/.test(m)));
 ok('GPIO IDR: analog pin 0, input = pin, open-drain released = the bus level, push-pull = own level',M.res(2)==0xA,hex(M.res(2)));
 ok('GPIO IDR: open-drain driving low and push-pull low read 0',M.res(3)==0,hex(M.res(3)));
 ok('GPIO BSRR: a pin set and reset in the same write ends up set (BSx has priority, RM0008 9.2.5)',M.res(18)==1,M.res(18));
 ok('GPIO LCKR: the key sequence locks (LCKK reads 1)',M.res(4)==((1<<16)|(1<<13)),hex(M.res(4)));
 ok('GPIO LCKR: a locked pin keeps its CRH nibble',M.res(5)==2,M.res(5));
 ok('GPIO LCKR: an unlocked pin of the same port can still change',M.res(6)==2,M.res(6));
 ok('GPIO: PB3 set as output after reset still shows the JTAG pin (input), not the GPIO output',q1&&q1.mode==0,JSON.stringify(q1));
 ok('GPIO: the program is told that PB3 still belongs to JTAG',h.diag.some(m=>/PB3 is set as an output, but it still belongs to the JTAG/.test(m)));
 ok('GPIO: after SWJ_CFG = 010 PB3 is the GPIO output (high)',q2&&q2.mode==2&&q2.odr==1,JSON.stringify(q2));
 ok('AFIO: SWJ_CFG reads back the value written (undefined per RM0008; ST LL examples poll it)',M.res(7)==0x02000000,hex(M.res(7)));
 ok('AFIO: EXTICR2 holds the port of EXTI5 (PB)',M.res(8)==0x10,hex(M.res(8)));
 ok('EXTI: a rising edge on an output pin (PB5) fires its line, as on the chip',M.res(9)==100&&M.res(20)==0x20,M.res(9)+' '+hex(M.res(20)));
 ok('EXTI: SWIER reads back and sets PR (IMR on)',M.res(10)==1&&M.res(11)==1,M.res(10)+' '+M.res(11));
 ok('EXTI: clearing PR clears the SWIER bit',M.res(12)==0,M.res(12));
 ok('EXTI: SWIER on a line masked in IMR does not set PR',M.res(13)==0,hex(M.res(13)));
 ok('EXTI: the interrupt request is the pending bit (RM0008 fig. 21): a handler that clears IMR but not PR is entered again until PR is cleared',M.res(16)==3&&M.res(17)==0,M.res(16)+' '+M.res(17));
 ok('EXTI event mode: WFE sleeps until the edge',slept);
 ok('EXTI event mode: the edge wakes the core without setting PR or calling a handler',M.res(31)==4&&M.res(14)==0&&M.res(15)==M.res(9),M.res(31)+' '+M.res(14)+' '+M.res(15))}

// ---------------- TIM2-4: time base and outputs
{const h=boot('bp_tim'),M=h.M;h.run(6e6,()=>M.res(31)==999);
 const t=s=>h.at(s),us=c=>c/8;
 ok('TIM: PSC is preloaded: the first period still runs at the old prescaler (125 us + the interrupt entry), the next ones at 1 MHz (1 ms)',Math.abs(us(t(101)-t(50))-129)<4&&Math.abs(us(t(102)-t(101))-1000)<3&&Math.abs(us(t(103)-t(102))-1000)<3,[us(t(101)-t(50)),us(t(102)-t(101)),us(t(103)-t(102))].map(x=>x.toFixed(1)).join(' '));
 ok('TIM: UG with URS = 1 does not set UIF, restarts the counter',M.res(0)==0&&M.res(1)<5,M.res(0)+' '+M.res(1));
 ok('TIM: UG with URS = 0 sets UIF',M.res(2)==1,M.res(2));
 ok('TIM: ARPE: an ARR change applies from the next period (1 ms, then 0.5 ms)',Math.abs(us(t(202)-t(201))-1000)<3&&Math.abs(us(t(203)-t(202))-500)<3,[us(t(202)-t(201)),us(t(203)-t(202))].map(x=>x.toFixed(1)).join(' '));
 ok('TIM: down-counting from ARR: CNT decreases, underflow every 1 ms',M.res(4)<M.res(3)&&M.res(3)<1000&&M.res(3)>900&&Math.abs(us(t(301)-t(204))-0)>=0&&Math.abs(us(t(302)-t(301))-1000)<3,M.res(3)+' '+M.res(4)+' '+us(t(302)-t(301)));
 ok('TIM: one-pulse mode stops the counter at the update (CEN = 0)',M.res(5)==0,hex(M.res(5)));
 const win=(pin,a,b)=>h.pe.filter(e=>e.p==0&&e.i==pin&&e.cy>=a&&e.cy<b);
 const hiLo=(ev)=>{let hi=[],lo=[];for(let k=1;k<ev.length;k++){const d=ev[k].cy-ev[k-1].cy;(ev[k-1].v?hi:lo).push(d)}return {hi:hi.slice(1),lo:lo.slice(1)}};
 const e1=win(1,t(500),t(501)),r1=hiLo(e1);
 ok('TIM: PWM mode 1, ARR 99, CCR 25: high 25 and low 75 timer clocks on PA1',r1.hi.length>3&&r1.hi.every(x=>x==25)&&r1.lo.every(x=>x==75),JSON.stringify(r1).slice(0,120));
 const e0=win(0,t(500),t(501)),r0=hiLo(e0);
 ok('TIM: PWM mode 2 with CC1P = 1 (inverted twice) on PA0: high 25, low 75',r0.hi.length>3&&r0.hi.every(x=>x==25)&&r0.lo.every(x=>x==75),JSON.stringify(r0).slice(0,120));
 const e2=win(2,t(500),t(501)),r2=hiLo(e2);
 ok('TIM: toggle mode on CH3 (PA2): the level changes once per period (100 clocks high, 100 low)',r2.hi.length>2&&r2.hi.every(x=>x==100)&&r2.lo.every(x=>x==100),JSON.stringify(r2).slice(0,120));
  const e3=win(1,t(600),t(601)),r3=hiLo(e3);
 ok('TIM: center-aligned mode: period 2 x ARR = 198 clocks, high 2 x CCR = 50',r3.hi.length>3&&r3.hi.every(x=>Math.abs(x-50)<=1)&&r3.lo.every(x=>Math.abs(x-148)<=1),JSON.stringify(r3).slice(0,120));
 ok('TIM: the timer clock is 2 x PCLK1 when APB1 is divided (PCLK1 2 MHz, 1000 counts = 250 us)',Math.abs(us(t(702)-t(701))-250)<3,us(t(702)-t(701)));
 ok('TIM: CCxS cannot be changed while the channel is on',M.res(8)==0,hex(M.res(8)));
 ok('TIM: forced active / inactive drive the pin at once (IDR reads it)',M.res(9)==1&&M.res(10)==0,M.res(9)+' '+M.res(10))}

// ---------------- TIM inputs, master / slave, TIM1
{const h=boot('bp_tim2'),M=h.M;const drive=(p,i,list)=>{M.evq=M.evq.filter(e=>!e.ext);for(const [dt,v] of list){const at=M.cy+dt;M.schedExt(at,()=>{h.pin[p+'.'+i]=v;M.setPin()})}};
 h.pin['0.6']=0;h.run(2e6,()=>M.res(31)==1);
 drive(0,6,[1,2,3,4,5,6].flatMap(n=>[[n*1000-500,1],[n*1000,0]]));h.run(4e6,()=>M.res(31)==3);
 const caps=[0,1,2,3].map(i=>h.word('caps')||0);const ca=sym('bp_tim2','caps')-0x20000000,cap=i=>(M.ram[ca+4*i]|M.ram[ca+4*i+1]<<8|M.ram[ca+4*i+2]<<16|M.ram[ca+4*i+3]<<24)>>>0;
 const d=[1,2,3].map(i=>cap(i)-cap(i-1));
 ok('TIM capture: CCR1 takes CNT at each rising edge (1000 cycles at 8 MHz = 125 counts at 1 MHz)',d.every(x=>x==125),d.join(' '));
 h.setPin(0,6,0);drive(0,6,[[300,1],[800,0],[1300,1]]);h.run(6e6,()=>M.res(31)==4);
 ok('TIM capture: a second capture before CCR1 is read sets CC1OF',(M.res(0)&0x200)!=0,hex(M.res(0)));
 ok('TIM capture: reading CCR1 clears CC1IF (capture mode)',M.res(2)==0,M.res(2));
 h.pin['0.6']=1;M.setPin();const c4=M.cy;drive(0,6,[[200,0],[204,1],[2000,0]]);h.run(8e6,()=>M.res(31)==5);
 const fc=(M.res(4)-M.res(3))&0xFFFF;
 ok('TIM input filter (IC1F = 0011: 8 samples at 8 MHz): a 4-clock glitch is ignored, the real edge is captured 8 clocks later',fc>=245&&fc<=256,fc);
 h.run(9e6,()=>M.res(31)==14);h.setPin(0,6,0);const c14=M.cy;drive(0,6,[1,2,3,4].flatMap(n=>[[n*1000-500,1],[n*1000,0]]));
 h.run(12e6,()=>M.res(31)==15);
 ok('TIM capture prescaler (IC1PSC = 01): the capture comes at the second rising edge',M.res(31)==15&&Math.abs(((M.res(12)*8)&0x7FFFF)-((c14+1500)&0x7FFFF))<2000,M.res(12));
 h.pin['1.6']=0;h.pin['1.7']=0;M.setPin();h.run(14e6,()=>M.res(31)==6);
 const Q=[[1,0],[1,1],[0,1],[0,0]];let k=0;const fw=[],bw=[];for(let n=0;n<8;n++){const [a,b]=Q[n%4];fw.push([200*(n+1),a,b])}
 for(const [dt,a,b] of fw)M.schedExt(M.cy+dt,()=>{h.pin['1.6']=a;h.pin['1.7']=b;M.setPin()});
 h.run(16e6,()=>M.res(31)==7);
 const QB=[[0,1],[1,1],[1,0]];QB.forEach(([a,b],n)=>M.schedExt(M.cy+200*(n+1),()=>{h.pin['1.6']=a;h.pin['1.7']=b;M.setPin()}));
 h.run(18e6,()=>M.res(31)==8);
 ok('TIM encoder mode 3: two forward quadrature cycles count 8, DIR = 0',M.res(5)==8&&M.res(6)==0,M.res(5)+' '+M.res(6));
 ok('TIM encoder mode 3: three edges backwards count down to 5, DIR = 1',M.res(7)==5&&M.res(8)==0x10,M.res(7)+' '+hex(M.res(8)));
 h.run(20e6,()=>M.res(31)==10);const t9=h.at(9),t10=h.at(10),exp=Math.floor((t10-t9)/100);
 ok('TIM master / slave: TIM3 (external clock mode 1, ITR1) counts TIM2 update events (TRGO)',Math.abs(M.res(10)-exp)<=2&&M.res(9)<=1,M.res(10)+' vs about '+exp);
 h.run(22e6,()=>M.res(31)==99);
 const on=h.at(12)-h.at(11);
 ok('TIM gated mode: TIM3 stands still while TIM2 is stopped, counts while it runs (TIF set)',M.res(13)==0&&Math.abs(M.res(14)-on)<40&&M.res(15)==0x40,M.res(13)+' '+M.res(14)+' (about '+on+') '+hex(M.res(15)));
 const pa8=(a,b)=>h.pe.filter(e=>e.p==0&&e.i==8&&e.cy>=a&&e.cy<b&&e.v==1).length;
 ok('TIM1: no PWM on PA8 while BDTR.MOE = 0 (a classic surprise)',pa8(h.at(20),h.at(21))==0,pa8(h.at(20),h.at(21)));
 ok('TIM1: with MOE = 1 the PWM appears',pa8(h.at(21),h.at(22))>=10,pa8(h.at(21),h.at(22)));
 const a=h.pe.filter(e=>e.p==0&&e.i==8&&e.cy>=h.at(22)+300&&e.cy<h.at(23)),b=h.pe.filter(e=>e.p==1&&e.i==13&&e.cy>=h.at(22)+300&&e.cy<h.at(23));
 const gap=[];for(const r of a.filter(e=>e.v==1)){const f=b.filter(e=>e.v==0&&e.cy<=r.cy).pop();if(f)gap.push(r.cy-f.cy)}
 const gap2=[];for(const r of b.filter(e=>e.v==1)){const f=a.filter(e=>e.v==0&&e.cy<=r.cy).pop();if(f)gap2.push(r.cy-f.cy)}
 ok('TIM1 complementary outputs: CH1 and CH1N never high together, 10 clocks of dead time before each rising edge',gap.length>3&&gap.every(x=>x==10)&&gap2.every(x=>x==10),gap.join(',')+' / '+gap2.join(','));
 ok('TIM1 repetition counter: the update comes after RCR + 1 overflows',M.res(16)==1)}

// ---------------- ADC
{const h=boot('bp_adc'),M=h.M;h.an={0:2000,1:1000,2:3000};h.ar={0:100,1:100,2:100e3};h.run(2e7,()=>M.res(31)==99);
 ok('ADC: SWSTART without EXTTRIG and EXTSEL = 111 converts nothing (RM0008 11.12.3) and stays set',M.res(1)==0&&M.res(2)==(1<<22),M.res(1)+' '+hex(M.res(2)));
 ok('ADC: the program is told why SWSTART did nothing',h.diag.some(m=>/SWSTART was set, but it only starts a conversion when EXTTRIG = 1/.test(m)));
 const tc=h.at(2)-h.at(1);ok('ADC: a second ADON write converts, in (1.5 + 12.5) ADC clocks = 3.5 us at 4 MHz',tc>=28&&tc<=50,tc+' cycles (28 + the polling loop)');
 ok('ADC: the result is the input (ch0 = 2000) and reading DR clears EOC',M.res(3)==2000&&M.res(4)==0,M.res(3)+' '+M.res(4));
 ok('ADC: EXTTRIG + EXTSEL = SWSTART + SWSTART converts (ch1 = 1000)',M.res(5)==1000,M.res(5));
 ok('ADC: 100 kOhm source with 1.5 cycles of sampling reads low (sample capacitor not charged)',M.res(6)<2500&&M.res(6)>1200,M.res(6));
 ok('ADC: the same source with 239.5 cycles reads right (3000)',M.res(7)==3000,M.res(7));
 const ts=h.at(4)-h.at(3);ok('ADC scan of 3 channels: EOC at the end of the group (3 x 252 ADC clocks), DR = the last channel',M.res(8)==3000&&ts>=3*252*2&&ts<3*252*2+40,M.res(8)+' after '+ts+' cycles');
 ok('ADC injected (JL = 0: only JSQ4, result in JDR1): JDR1 = conversion - JOFR1 (1000 - 3000 = -2000, sign-extended 16 bits)',M.res(9)==0xF830,hex(M.res(9)));
 ok('ADC: left alignment shifts the result by 4 (1000 -> 16000)',M.res(10)==16000,M.res(10));
 ok('ADC analog watchdog: ch0 = 2000 above HTR = 1000 sets AWD; an unwatched channel does not',M.res(11)==1&&M.res(19)==0,M.res(11)+' '+M.res(19));
 ok('ADC: temperature sensor (ch16) at 25 C reads V25 = 1.43 V',Math.abs(M.res(12)-1775)<=1,M.res(12));
 ok('ADC: VREFINT (ch17) reads 1.20 V',Math.abs(M.res(13)-1489)<=1,M.res(13));
 ok('ADC2 without calibration reads off (offset)',M.res(14)!=2000&&Math.abs(M.res(14)-2000)<40,M.res(14));
 const tt=(h.at(6)-h.at(5))/8000;ok('ADC: TIM3 TRGO (update every 1 ms) triggers conversions (5 in about 5 ms)',tt>4.5&&tt<5.5,tt.toFixed(2)+' ms');
 const tcn=(h.at(8)-h.at(7))/8;ok('ADC continuous mode: 10 conversions of 63 us back to back',tcn>620&&tcn<660,tcn.toFixed(1)+' us');
 ok('ADC JAUTO + CONT: the injected group follows every regular conversion, and the regular one starts again (5 JEOC; EOC is set by both groups, so about 10 EOC)',M.res(16)==5&&M.res(15)>=9&&M.res(15)<=11,M.res(16)+' JEOC, '+M.res(15)+' EOC')}

// ---------------- the shared Cortex-M3 core on the Blue Pill (README said BASEPRI / PRIGROUP / WFI were missing: they come from the core)
{const h=boot('bp_core'),M=h.M;h.run(2e6,()=>M.res(21)==0xF00D);let sleptCy=0;
 ok('core: 4 priority bits (NVIC_SetPriority(2) stores 0x20; the low nibble reads 0)',M.res(0)==0x20&&M.res(1)==0xF0,hex(M.res(0))+' '+hex(M.res(1)));
 ok('core: BASEPRI 4 holds off a priority-5 interrupt',M.res(2)==0,M.res(2));
 ok('core: after BASEPRI = 0 it runs, and a more urgent one (2) preempts it',M.res(3)==3&&M.res(4)==1&&M.res(5)==0&&M.res(6)==10,[M.res(4),M.res(5),M.res(6)].join(','));
 ok('core: PRIGROUP = 7 (no preemption bits): the priority-2 interrupt waits for the running one',M.res(7)==7&&M.res(8)==1&&M.res(9)==10&&M.res(10)==0,[M.res(8),M.res(9),M.res(10)].join(','));
 const t=(h.at(2)-h.at(1))/8000;ok('core: SysTick with CLKSOURCE = 0 runs at HCLK / 8 (5 ticks of 1 ms)',t>4.9&&t<5.2,t.toFixed(3)+' ms');
 ok('core: the UsageFault handler runs with CFSR.DIVBYZERO',(M.res(20)&(1<<25))!=0,hex(M.res(20)));
 ok('core: SysTick CALIB = 0x2328 (TENMS 9000: 1 ms at 9 MHz, RM0008 10.1.1)',M.res(12)==0x2328,hex(M.res(12)))}
{const h=boot('bp_core'),M=h.M;let sl=0,tot=0;h.run(2e6,()=>M.res(31)==1);const c0=M.cy;while(M.res(31)==1&&M.cy<c0+80000){M.step();if(M.sleeping)sl++;tot++}
 ok('core: WFI sleeps between SysTick interrupts (most steps asleep)',sl/tot>0.9,(sl/tot*100).toFixed(1)+' %')}

// ---------------- flash interface
{const h=boot('bp_flash'),M=h.M;h.run(4e6,()=>M.res(31)==99);
 ok('FLASH: ACR resets to 0x30 (prefetch on), CR locked',M.res(0)==0x30&&M.res(1)==0x80,hex(M.res(0))+' '+hex(M.res(1)));
 ok('FLASH: CR ignores writes while locked',(M.res(2)&1)==0);
 ok('FLASH: the two keys unlock it',M.res(3)==0);
 const er=(h.at(2)-h.at(1))/8000;ok('FLASH: a page erase takes 20 ms (data sheet tERASE) and the CPU waits',er>19.9&&er<20.5,er.toFixed(2)+' ms');
 ok('FLASH: EOP after the erase, the page reads 0xFFFF',(M.res(4)&0x20)!=0&&M.res(5)==0xFFFF,hex(M.res(4))+' '+hex(M.res(5)));
 const pg=(h.at(4)-h.at(3))/8;ok('FLASH: programming a half-word takes 52.5 us and writes it',M.res(6)==0x1234&&pg>52&&pg<60,hex(M.res(6))+' in '+pg.toFixed(1)+' us');
 ok('FLASH: programming a location that is not erased: PGERR, unchanged',M.res(7)==4&&M.res(8)==0x1234,M.res(7)+' '+hex(M.res(8)));
 ok('FLASH: a 32-bit write with PG = 1 does not program (reported)',M.res(9)==0xFFFFFFFF&&h.diag.some(m=>/only half-word/.test(m)),hex(M.res(9)));
 ok('FLASH: LOCK locks it again',M.res(10)==0x80);
 ok('system memory: F_SIZE = 64 KB, option bytes RDP = 0xA5 (no read protection)',M.res(11)==64&&(M.res(12)&0xFFFF)==0x5AA5,M.res(11)+' '+hex(M.res(12)));
 ok('FLASH: 72 MHz with LATENCY = 0 is reported (2 wait states needed)',h.diag.some(m=>/LATENCY = 0 \(PM0075: 2 wait states/.test(m)),h.diag.join('|').slice(0,200))}

// ---------------- backup domain, RTC, Stop / Standby, IWDG, WWDG
{const h=boot('bp_rtc'),M=h.M;const rs=[];let ph=-1;
 h.run(4e8,()=>M.res(31)==9);const r1=[...Array(12).keys()].map(i=>M.res(i));const clk8=h.st.find(x=>x.s==8);
 h.run(6e8,()=>M.res(31)==11);const r2=[11,12,13].map(i=>M.res(i));h.run(1e9,()=>M.res(31)==15);
 ok('BKP: DR1 ignores writes while the backup domain is protected (PWR_CR.DBP = 0), then keeps them',r1[0]==0&&r1[1]==0xBEEF,hex(r1[0])+' '+hex(r1[1]));
 const lse=(h.at(3)-h.at(2))/8e6;ok('RCC: the LSE crystal takes its start-up time (2.5 s at 25 C, data sheet)',lse>2.45&&lse<2.6,lse.toFixed(3)+' s');
 ok('RTC: CNT written outside configuration mode is ignored; inside it lands only after CNF = 0',r1[2]==0&&r1[3]==0,r1[2]+' '+r1[3]);
 ok('RTC: RTOFF = 0 while the write lands, then CNT = 100',r1[4]==0&&r1[5]==100,r1[4]+' '+r1[5]);
 const s2=(h.at(5)-h.at(4))/8e6;ok('RTC: the second interrupt (SECF) comes every second from the LSE (PRL = 32767)',s2>1.95&&s2<2.05&&r1[6]==102,s2.toFixed(3)+' s, CNT '+r1[6]);
 ok('RTC: the alarm (EXTI line 17, RTC_Alarm_IRQn) comes at CNT = ALR',r1[7]==103,r1[7]);
 const sl=(h.at(8)-h.at(7))/72e6;ok('PWR Stop mode: the core stops until the RTC alarm (about 2 s)',sl>1&&sl<2.1,sl.toFixed(3)+' s');
 ok('PWR Stop mode: after the wake-up the HSI is the system clock and the PLL is off',r1[8]==0&&r1[9]==0&&clk8&&clk8.clk==8e6,hex(r1[8])+' '+hex(r1[9])+' '+(clk8&&clk8.clk));
 ok('IWDG: starting it turns the LSI on (LSION; LSIRDY follows 85 us later)',r1[10]==1,r1[10]);
 const iw=(h.at(10)-h.at(9))/8e6*1e3;ok('IWDG: without reloads the chip resets about 10 ms later (RLR 100, /4, LSI 40 kHz)',iw>9&&iw<11.5,iw.toFixed(2)+' ms');
 ok('RCC_CSR after the IWDG reset: IWDGRSTF + PINRSTF',((r2[0]>>>24)&0x24)==0x24,hex(r2[0]));
 ok('the backup domain survives the reset: BKP DR1 and the RTC counter (still counting)',r2[1]==0xBEEF&&r2[2]>=105&&r2[2]<130,hex(r2[1])+' CNT '+r2[2]);
 const sb=(h.at(13)-h.at(11))/8e6;ok('PWR Standby: the chip restarts at the RTC alarm, about 2 s later',sb>1&&sb<2.2,sb.toFixed(3)+' s');
 ok('PWR_CSR after Standby: SBF and WUF set; CSBF clears SBF',(M.res(14)&3)==3&&(M.res(16)&2)==0,hex(M.res(14))+' '+hex(M.res(16)));
 ok('WWDG: writing CR while the counter is above the window resets the chip (WWDGRSTF)',M.res(31)==15&&((M.res(17)>>>30)&1)==1,hex(M.res(17)))}

// ---------------- SPI
{const h=boot('bp_spi'),M=h.M;h.pin['0.4']=0;h.spiReply=(k,o)=>k==0?(o.out==0x80?0x80:0x3C):0xC3;h.run(4e6,()=>M.res(31)==99);
 const crc8=(d,p)=>{let c=0;for(let i=7;i>=0;i--){const b=((d>>i)&1)^((c>>7)&1);c=(c<<1)&255;if(b)c^=p}return c};
 ok('SPI: master with SSM = 0, SSOE = 0 and NSS low: mode fault (MODF), SPE and MSTR clear themselves',(M.res(0)&0x20)!=0&&M.res(1)==0,hex(M.res(0))+' '+hex(M.res(1)));
 ok('SPI: SCK / MOSI not set as alternate-function outputs: reported, nothing on the bus',h.diag.some(m=>/SPI1 sends, but PA5 \(SCK\) and PA7 \(MOSI\) must be alternate-function/.test(m))&&!h.spi.some(x=>x.out==0x55));
 const f=h.spi.find(x=>x.out==0xA5);
 ok('SPI1: 0xA5 goes out at PCLK2 / 8 (8 CPU cycles per bit), mode 0, and 0x3C comes back in DR',f&&f.bc==8&&f.cpol==0&&f.cpha==0&&f.bits==8&&M.res(3)==0x3C,f&&JSON.stringify({bc:f.bc,cpol:f.cpol})+' '+hex(M.res(3)));
 const tf=h.at(2)-h.at(1);ok('SPI1: the frame takes 8 bits x 8 cycles (+ the polling)',tf>=64&&tf<100,tf);
 ok('SPI: a frame that arrives while RXNE is set sets OVR; reading DR then SR clears it',M.res(4)==0x40&&M.res(5)==0,hex(M.res(4))+' '+hex(M.res(5)));
 ok('SPI: LSBFIRST sends 0x01 as 0x80 on the bus and reverses the reply',h.spi.some(x=>x.k==0&&x.out==0x80)&&M.res(6)==0x01,hex(M.res(6)));
 ok('SPI: DFF = 1 sends 16-bit frames',h.spi.some(x=>x.bits==16&&x.out==0x1234));
 ok('SPI CRC (CRCPR = 7): CRCNEXT sends the CRC-8 of the data after it, TXCRCR holds it',M.res(8)==crc8(0xAA,7)&&h.spi.some(x=>x.out==crc8(0xAA,7)),hex(M.res(8))+' vs '+hex(crc8(0xAA,7)));
 ok('SPI CRC: a received CRC that does not match sets CRCERR',M.res(9)==0x10,hex(M.res(9)));
 const f2=h.spi.find(x=>x.k==1);ok('SPI2 on PCLK1 (BR = /4: 4 cycles per bit), CPOL = CPHA = 1',f2&&f2.bc==4&&f2.cpol==1&&f2.cpha==1&&M.res(10)==0xC3,f2&&JSON.stringify({bc:f2.bc,cpol:f2.cpol,cpha:f2.cpha})+' '+hex(M.res(10)));
 const d=h.spi.filter(x=>x.k==0&&x.cy>=h.at(5)&&x.cy<h.at(6)).map(x=>x.out);ok('SPI + DMA1 channel 3 (SPI1_TX): four bytes from RAM go out, TCIF3, CNDTR = 0',d.join()=='17,34,51,68'&&M.res(11)==0,d.join()+' '+M.res(11));
 ok('SPI: BR changed while a frame is being sent (BSY = 1) gives a note (RM0008 25.5.1)',h.notes.some(m=>/SPI1: BR, CPOL, CPHA or LSBFIRST changed while a frame was being sent/.test(m)),JSON.stringify(h.notes))}

// ---------------- DMA1 and the USART additions
{const h=boot('bp_dma'),M=h.M;h.an={0:100,1:200,2:300};h.ar={0:100,1:100,2:100};const fr=12*69;   /* one 8N1 frame at 115200 (69 cycles per bit), with margin */
 const rx=(c,dt)=>M.schedExt(M.cy+dt,()=>M.rxByte(0,c));
 h.run(4e6,()=>M.res(31)==5);
 ok('DMA mem-to-mem: 8 words copied, CNDTR 0, TCIF6',M.res(0)==1+800&&M.res(1)==0,M.res(0)+' '+M.res(1));
 const mm=h.at(2)-h.at(1);ok('DMA mem-to-mem: about 5 cycles per transfer (estimate)',mm>=35&&mm<70,mm);
 ok('DMA: CNDTR cannot be written while the channel is on',M.res(2)==0,M.res(2));
 ok('DMA: an 8-bit source into a 32-bit destination is zero-extended (Table 79)',M.res(3)==0x84,hex(M.res(3)));
 ok('DMA: a transfer to an address nothing answers sets TEIF and turns the channel off',(M.res(4)&0x900000)==0x900000&&M.res(5)==0,hex(M.res(4))+' '+M.res(5));
 ok('DMA + USART1 TX (channel 4, CR3.DMAT): "HELLO" goes out',h.tx.map(x=>String.fromCharCode(x.c)).join('')=='HELLO',h.tx.map(x=>x.c).join());
 ok('DMA + ADC1 scan (channel 1, circular): half-transfer then transfer-complete interrupts',(M.res(6)&1)==1,M.res(6));
 ok('DMA + ADC1: the buffer holds ch0, ch1, ch2 twice; circular mode reloads CNDTR',(M.res(7)&0xFFFF)==100&&(M.res(7)>>>16)==300&&(M.res(8)&0xFFFF)==100&&(M.res(8)>>>16)==300&&M.res(9)==6,hex(M.res(7))+' '+hex(M.res(8))+' '+M.res(9));
 const g=h.gpio.filter(e=>e.p==0&&e.i<4&&e.q.mode&&e.cy>=h.at(4)&&e.cy<h.at(5)&&e.q.odr==1);const gt=[];for(let k=1;k<g.length;k++)gt.push(g[k].cy-g[k-1].cy);
 ok('DMA + TIM2 update (channel 2): the pattern steps through PA0..PA3 every 100 us',g.length>=6&&g.slice(0,4).map(e=>e.i).join()=='0,1,2,3'&&gt.every(x=>Math.abs(x-800)<=8),g.slice(0,6).map(e=>e.i).join()+' / '+gt.slice(0,5).join(','));
 h.run(5e6,()=>M.res(31)==6);rx(0x41,10);rx(0x42,10+fr);h.run(6e6,()=>M.res(31)==7);
 ok('USART: IDLE comes one frame after the last character (IDLEIE interrupt)',M.res(10)==1,M.res(10));
 h.run(7e6,()=>M.res(31)==8);rx(0x41,10);rx(0x85,10+fr);h.run(8e6,()=>M.res(31)==9);
 ok('USART mute mode (RWU, WAKE = address mark, ADD = 5): 0x41 is ignored, 0x85 wakes it and is received',M.res(11)==0x85&&M.res(12)==0,hex(M.res(11))+' '+M.res(12));
 h.run(9e6,()=>M.res(31)==10);[0x61,0x62,0x63,0x64].forEach((c,i)=>rx(c,10+i*fr));h.run(1e7,()=>M.res(31)==11);
 ok('USART RX by DMA (channel 5, CR3.DMAR): four characters land in RAM',M.res(13)==(0x61|(0x64<<8)),hex(M.res(13)));
 h.run(1.1e7,()=>M.res(31)==12);M.schedExt(M.cy+10,()=>M.rxByte(0,0,undefined,true));h.run(1.2e7,()=>M.res(31)==13);
 ok('USART LIN mode: a break (all-zero frame with a framing error) sets LBD',M.res(14)==1);
 h.pin['0.11']=1;M.setPin();const n0=h.tx.length;h.run(1.3e7,()=>M.res(31)==14);run(M,M.cy+5000);const held=h.tx.length==n0;
 h.setPin(0,11,0);h.run(1.4e7,()=>M.res(31)==99);
 ok('USART CTS flow control: the character waits while CTS (PA11) is high, goes out when it falls; the CTS flag is set',held&&h.tx.length==n0+1&&M.res(15)==0x200,held+' '+(h.tx.length-n0)+' '+hex(M.res(15)))}

// ---------------- CRC, DBGMCU, timer DMA burst, unmodelled blocks
{const h=boot('bp_misc'),M=h.M;run(M,2e6,()=>M.res(15)==99);
 let c=0xFFFFFFFF^0x12345678;for(let i=0;i<32;i++)c=(c&0x80000000)?((c<<1)^0x04C11DB7)>>>0:(c<<1)>>>0;
 ok('CRC: without its clock it does nothing; with it DR = CRC-32 (0x04C11DB7) of the word',M.res(0)==0&&M.res(1)==c>>>0,hex(M.res(1))+' vs '+hex(c));
 ok('CRC: IDR keeps 8 bits, CR.RESET sets DR back to 0xFFFFFFFF',M.res(2)==0xA5&&M.res(3)==0xFFFFFFFF,hex(M.res(2))+' '+hex(M.res(3)));
 ok('DBGMCU IDCODE reads 0 without a debugger (errata ES096)',M.res(4)==0);
 ok('TIM DMA burst (DCR.DBL = 1, DBA = CCR1): one update request writes CCR1 and CCR2 through DMAR',M.res(5)==111&&M.res(6)==222,M.res(5)+' '+M.res(6));
 ok('an access to a block PinForge does not simulate (CAN) is reported',h.diag.some(m=>/CAN \(at 0x40006400\) exists on this chip but PinForge does not simulate it/.test(m)))
 ok('TIM4 compare interrupt (CC1IE) is taken at the match (CNT 3000), not at the next update',M.res(12)>=3000&&M.res(12)<3040,M.res(12));
 {const B=0x40012C44,S=0x40012C10,moe=()=>(M.rd(B,4)>>15)&1,bif=()=>(M.rd(S,4)>>7)&1,m0=moe();h.pin['1.12']=0;M.setPin();run(M,M.cy+2000,()=>false);const m1=moe(),b1=bif();
  M.wr(S,4,0);M.wr(B,4,M.rd(B,4)|0x8000);const m2=moe(),b2=bif();h.pin['1.12']=1;M.setPin();run(M,M.cy+2000,()=>false);M.wr(S,4,0);const b3=bif(),m3=moe();M.wr(B,4,M.rd(B,4)|0x8000);
  ok('TIM1 break input (PB12, active low): MOE drops and BIF sets; while active MOE cannot be set and BIF cannot be cleared; afterwards both can',m0==1&&m1==0&&b1==1&&m2==0&&b2==1&&b3==0&&m3==0&&moe()==1,[m0,m1,b1,m2,b2,b3,m3,moe()].join(''))}
 ok('DWT: off (reads 0, the write is reported) until DEMCR.TRCENA; then CYCCNT counts core cycles, and stops with CYCCNTENA = 0',M.res(8)==0&&M.res(9)>300&&M.res(9)<2000&&M.res(10)==0&&M.res(11)==0x40000000&&h.diag.some(m=>/DWT .*TRCENA/.test(m)),M.res(8)+' '+M.res(9)+' '+M.res(10)+' '+hex(M.res(11)))}

// ---------------- I2C master sequences (RM0008 26.3.3): the firmware's mistakes are named
{const h=boot('bp_i2c'),M=h.M;h.rise=1e-6;h.run(4e7,()=>M.res(31)==1);
 ok('I2C: write at EV8_2 and the N > 2 read sequence: bytes in order, no warning',M.res(0)==0x434241&&!h.diag.length&&!h.notes.length&&h.i2c.filter(e=>e.op=='write').map(e=>e.x).join()==[0x10,0x11,0x12].join(),hex(M.res(0))+' '+JSON.stringify(h.diag.concat(h.notes)));
 ok('I2C: the last byte of a read is answered with NACK',h.i2c.filter(e=>e.op=='read').map(e=>e.x).join()=='1,1,0',h.i2c.filter(e=>e.op=='read').map(e=>e.x).join());
 h.run(4e7,()=>M.res(31)==2);
 ok('I2C: STOP set while the last byte still waits in DR (TxE = 0) is named',h.diag.some(m=>/I2C1: STOP was set while a byte was still waiting in DR/.test(m)),JSON.stringify(h.diag));
 h.run(4e7,()=>M.res(31)==3);
 ok('I2C: a read whose last byte is acknowledged (ACK never cleared) is named',h.diag.some(m=>/I2C1: the last byte before the STOP was acknowledged/.test(m)),JSON.stringify(h.diag));
 h.run(4e7,()=>M.res(31)==4);
 ok('I2C: writing CR1 while STOP is pending gives a note (RM0008 26.6.1); the START still follows the STOP',h.notes.some(m=>/I2C1: CR1 was written while START, STOP or PEC was still set/.test(m))&&M.res(31)==4,JSON.stringify(h.notes));
 const tb=b=>{const e=h.i2cev.find(o=>o.ev=='wr'&&o.b==b);return e?e.tb:-1};
 ok('I2C: TRISE = 9 covers a 1 us SCL rise: the clock stays 80 cycles (CCR = 40, 100 kHz; RM0008 26.3.3)',tb(0x10)==80,tb(0x10));
 h.run(4e7,()=>M.res(31)==5);
 ok('I2C: with TRISE = 2 the same rise makes every clock longer (86 cycles) and a note names TRISE',tb(0x40)==86&&h.notes.some(m=>/I2C1: TRISE is 2, but RM0008 \(26\.6\.9\) wants .* 9 here/.test(m)),tb(0x40)+' '+JSON.stringify(h.notes))}

// Cortex-M3 bit-banding (PM0056 2.2.5): SRAM and peripheral alias regions, byte access, read-modify-write of an rc_w0 register
{const h=boot('bp_bitband'),M=h.M;h.run(2e6,()=>M.res(15)==99);
 ok('bit-band: program reaches the end with no fault',M.res(15)==99&&!M.halted&&!h.notes.some(m=>/HardFault|BusFault|bus error/i.test(m)),M.halted+' '+h.notes.join('|'));
 ok('  SRAM alias write sets bit 5 (20h); alias reads give 1 for bit 5, 0 for bit 4',M.res(0)==0x20&&M.res(1)==1,hex(M.res(0))+' '+M.res(1));
 ok('  a byte access to the alias sets bit 3 (28h) and reads back 1',M.res(2)==0x28&&M.res(3)==1,hex(M.res(2))+' '+M.res(3));
 ok('  only bit 0 of the value counts: writing FFFFFFFEh clears bit 5 (08h)',M.res(4)==0x08,hex(M.res(4)));
 ok('  peripheral alias: GPIOA ODR bit 5 set, PA5 drives high',M.res(5)==0x20&&h.gpio.some(e=>e.p==0&&e.i==5&&e.q.mode==2&&e.q.odr==1),hex(M.res(5)));
 ok('  peripheral alias read: RCC CR HSIRDY = 1',M.res(6)==1,M.res(6));
 ok('  clearing UIF through its alias with UIF and CC1IF set: SR is rc_w0, the written-back 1 leaves CC1IF set (SR & 3 = 2)',M.res(7)==2,M.res(7));}
console.log(P+' passed, '+F+' failed');process.exit(F?1:0);
