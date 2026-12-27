// STM32F411RE (NUCLEO-F411RE) chip tests: real firmware (tests/fw/f4, built with the PinForge toolchain: build_f4.sh) on the emulator
// extracted from public/simulator/index.html, checked against RM0383 and the data sheet DS10314. Step 2 of the F411RE work (23 Dec 2026).
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {STM32F411}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {STM32F411}')();
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>{const m=cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'));return m?parseInt(m[1],16):null};
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const hex=v=>'0x'+(v>>>0).toString(16);
function boot(name){const h={tx:'',diag:[],notes:[],pin:{},an:{0:1000,1:2000,4:3000},spi:[],i2c:[],pwm:{},M:null};
 h.host={pwmEdge(){},pwm:(p,i,d)=>{h.pwm['P'+'ABCDEFGH'[p]+i]=d},gpio(){},readPin:(p,i,cnf,odr)=>{const k='P'+'ABCDEFGH'[p]+i;return k in h.pin?h.pin[k]:(cnf==2?odr:0)},pinStamp:()=>h.M?h.M.cy:0,
  uartTx:(k,c,bc)=>{if(k==0){h.tx+=String.fromCharCode(c);h.bc=bc}},serial(){},diag:(m,note)=>(note?h.notes:h.diag).push(m),analog:ch=>h.an[ch]||0,analogR:()=>100,dieTemp:()=>25,
  i2c:(k,op,x)=>{h.i2c.push(op+(x!=null?':'+x.toString(16):''));if(op=='addr')return (x>>1)==0x50;return true},spiXfer:(k,o)=>{h.spi.push(o.out);return 0x3C},spiEnd(){}};
 const M=STM32F411(h.host);M.load(fs.readFileSync(out(name)+'.bin'),0x08000000);M.reset();h.M=M;
 const ra=sym(name,'res');h.res=i=>M.peek(ra+4*i)>>>0;
 h.run=(secs,each)=>{let t=0;while(t<secs&&!M.halted&&h.res(31)!==0xD0D0){const c0=M.cy,f=M.sysclk();M.setPin();for(let k=0;k<2000;k++){M.step();if(each)each(M)}t+=(M.cy-c0)/f}h.t=t;return h};
 return h}
{const h=boot('f4_chip');let pressAt=null;h.run(8,M=>{const s=h.res(31);if(s==4&&pressAt==null)pressAt=M.cy;h.pin.PC13=pressAt!=null&&M.cy>pressAt+20000&&M.cy<pressAt+40000?0:1});const r=h.res;
 ok('firmware finished',r(31)==0xD0D0,hex(r(31))+' at '+h.t.toFixed(3)+' s '+(h.M.halted||''));
 ok('reset: HSI on and ready, HSITRIM 16 (RCC_CR 0x83 + HSICAL)',(r(0)&0xFF)==0x83,hex(r(0)));
 ok('reset: PLLCFGR 0x24003010',r(1)==0x24003010,hex(r(1)));
 ok('reset: GPIOA MODER 0xA8000000 (PA13-15 debug), GPIOB PUPDR 0x100',r(2)==0xA8000000&&r(3)==0x100,hex(r(2))+' '+hex(r(3)));
 ok('PLL from the HSE bypass: 100 MHz, SWS = PLL, APB1 / 2',(r(4)&0x1C0C)==0x1008&&h.M.sysclk()==100e6,hex(r(4))+' '+h.M.sysclk());
 ok('PWR_CSR.VOSRDY with the PLL on',r(5)==0x4000,hex(r(5)));
 ok('PA5 output: an IDR read right after BSRR still shows the old level (board part 3 G3): 0 after the set, 0x20 after the reset',r(6)==0&&r(7)==0x20,r(6)+' '+r(7));
 ok('USART2 (OVER8, 115200 at 50 MHz) sends "Hello F411"',h.tx.startsWith('Hello F411\r\n'),JSON.stringify(h.tx));
 ok('USART2 bit time = 868 CPU cycles (100 MHz / 115200)',Math.abs(h.bc-868)<2,h.bc);
 ok('TIM2 is 32 bits: counts past 0xFFFFFFF0, wraps and sets UIF',r(8)<0x100&&r(9)==1,hex(r(8))+' '+r(9));
 ok('TIM3 CH1 PWM on PA6 (AF2): 25 %',h.pwm.PA6===0.25||h.pwmSeen,JSON.stringify(h.pwm));
 ok('SYSCFG_EXTICR4 selects port C for line 13',r(10)==0x20,hex(r(10)));
 ok('ADC1 scan + DMA2 stream 0 circular: PA0 / PA1 / PA4',r(11)==1000&&r(12)==2000&&r(13)==3000,[r(11),r(12),r(13)].join(' '));
 ok('DMA2 stream 0 transfer-complete interrupts keep coming (circular)',r(14)==1,r(14));
 ok('temperature sensor (channel 18) at 25 degC ~ 943, TS_CAL1 = 959',Math.abs(r(15)-943)<4&&r(16)==959,r(15)+' '+r(16));
 ok('SPI1 (PA5-PA7, AF5) sends 0xA5 and reads the answer',h.spi[0]==0xA5&&r(17)==0x3C,h.spi.join(',')+' '+hex(r(17)));
 ok('I2C1 (PB8 / PB9, AF4) addresses 0x50: ADDR + TXE, writes 0x42, stops',r(18)==0x82&&h.i2c.join(' ')=='addr:a0 write:42 stop',hex(r(18))+' '+h.i2c.join(' '));
 ok('DMA2 memory-to-memory: 8 words copied',r(19)==5&&r(20)==0xDDEEFF00,r(19)+' '+hex(r(20)));
 ok('FPU: harmonic sum H(2000) in single precision (8.17836) with a float ISR running',Math.abs(r(21)-817836)<30&&r(22)==1,r(21)+' '+r(22));
 ok('flash: sector 7 erased and a word programmed',r(23)==0x12345678&&r(24)==0xFFFFFFFF,hex(r(23))+' '+hex(r(24)));
 ok('RTC (LSE): 12:34:56 + 1 s = 12:34:57, date 26-12-23 Wednesday',r(25)==0x123457&&r(26)==0x267223,hex(r(25))+' '+hex(r(26)));
 ok('RTC alarm A at second 58 through EXTI line 17',r(27)==0x123458&&r(28)==1,hex(r(27))+' '+r(28));
 ok('EXTI13 on PC13: the button press was seen once',r(29)==1,r(29));
 ok('RTC backup register BKP0R',r(30)==0xCAFE,hex(r(30)));
 ok('the time: sector erase 1.1 s, the LSE start 0.125 s (the board\'s crystal, part 3 R2), the alarm 2 s more: ~3.2 s',h.t>3.1&&h.t<3.4,h.t);
 ok('no warnings on a correct program',h.diag.length==0,h.diag.join(' | '))}
{const h=boot('f4_chip_badlat').run(1);ok('100 MHz with LATENCY 0: reported',h.diag.some(m=>/LATENCY = 0/.test(m)&&/3 wait states/.test(m)),h.diag.join(' | '))}
{const h=boot('f4_chip_nobyp').run(1);ok('HSEON without HSEBYP on the Nucleo: HSERDY never comes, reported',!(h.res(4)&0x20000)&&h.diag.some(m=>/HSEBYP/.test(m)),hex(h.res(4))+' '+h.diag.join(' | '))}
{const h=boot('f4_chip_nosyscfg').run(0.05);ok('EXTICR written without the SYSCFG clock: ignored and reported',h.diag.some(m=>/SYSCFGEN/.test(m)),h.diag.join(' | '))}
console.log(P+' passed, '+F+' failed');process.exit(F?1:0);
