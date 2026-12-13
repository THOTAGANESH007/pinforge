// LPC1768: mistakes that work in a too-kind simulator but not on a board (found by tools/lpc-audit, 12 Dec 2026). Page level, with real circuits.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),cp=require('child_process');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>{const m=cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'));return parseInt(m[1],16)};
const pick=(T,id)=>T.ev(`$('ex').value=EXS.findIndex(e=>e.id=="${id}");$('ex').onchange()`);
const upto=(T,t)=>{for(let i=0;i<80000&&T.ev('simT')<t&&!T.ev('M.halted');i++)T.ev('fwTick()')};
const loadBin=(T,f)=>{const b=fs.readFileSync(out(f)+'.bin');T.ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${f}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`)};
(async()=>{
 const T=await load();T.ev('setBoard("lpc1768")');
 // ---- ADC and the pin's pull resistor: pot (10 kOhm, middle: 2.5 kOhm source) on P1.31, nothing on P1.30
 pick(T,'lpc_adc');T.ev('part("pot1").val=2048');loadBin(T,'t_adcpull');T.ev('doRun();clearInterval(fwTimer)');upto(T,0.2);
 const ra=sym('t_adcpull','res'),r=i=>T.ev(`M.rd(${ra+4*i},4)>>>0`),v=[0,1,2,3,4,5,6,7].map(r);
 ck('ADC: the pot circuit is wired as expected (pot on P1.31) and the program ran',v[7]>3&&T.ev('BRD.adcPin(5)')=='P1.31',JSON.stringify(v));
 ck('  no pull (PINMODE 10, the correct setting): the pot in the middle reads 2048',v[2]===2048,v[2]);
 ck('  pull-up left on (the reset value): the 2.5 kOhm source is pulled up, about +97 counts (2145)',Math.abs(v[0]-2145)<=2,v[0]);
 ck('  pull-down: pulled down about 98 counts (1950)',Math.abs(v[5]-1950)<=2,v[5]);
 ck('  an input with nothing connected reads 4095 with the pull-up, 0 with the pull-down',v[1]===4095&&v[6]===0,v[1]+' '+v[6]);
 ck('  an open input without a pull reads arbitrary values (not a clean 0)',v[3]!==v[4]&&(v[3]||v[4]),v[3]+' '+v[4]);
 T.ev('stopSim()');
 T.ev('part("pot1").val=0');T.ev('doRun();clearInterval(fwTimer)');upto(T,0.2);
 ck('  pot at an end (0 ohm source): the pull has no effect, 0 with any pull',r(0)===0&&r(2)===0&&r(5)===0,[r(0),r(2),r(5)]);
 T.ev('stopSim()');
 // ---- legacy SPI (SPI0) through the real 74HC595 circuit of lpc_spi_595, on the same pins as SSP0 but PINSEL function 3
 T.ev('if(run)stopSim()');pick(T,'lpc_spi_595');loadBin(T,'t_spi0_595');T.ev('doRun();clearInterval(fwTimer)');
 const seen=[];for(let i=0;i<4000&&T.ev('simT')<0.45;i++){T.ev('fwTick()');const q=T.ev('devOf(part("hc1")).q');if(seen[seen.length-1]!==q)seen.push(q)}
 ck('legacy SPI drives the 74HC595: the latched outputs go 0xA5, 0x3C, 0x81 (MSB first, mode 0)',seen.filter(v=>v).join()==[0xA5,0x3C,0x81].join(),seen.join());
 const sck=JSON.parse(T.ev('JSON.stringify(LA["P0.15"]||[])')),rises=sck.filter((e,i)=>e[1]===1&&sck[i-1]&&sck[i-1][1]===0),per=rises.slice(1,8).map((e,i)=>e[0]-rises[i][0]);
 ck('  the analyzer shows SCK at PCLK / 8 = 125 kHz (8 us per bit) and labels it SPI',per.length==7&&per.every(d=>Math.abs(d-8e-6)<2e-7)&&/SPI SCK/.test(T.ev('LANAME["P0.15"]||""')),JSON.stringify(per)+' '+T.ev('LANAME["P0.15"]'));
 ck('  no warnings',!/⚠/.test(T.ev('$("con").textContent')),T.ev('$("con").textContent').slice(-200));
 T.ev('stopSim()');
 console.log(fails?'FAIL lpc strict: '+fails:'PASS all '+P+' LPC1768 strictness checks');process.exit(fails?1:0);
})().catch(e=>{console.log('FAIL e2e_lpc_strict crashed: '+e.stack);process.exit(1)});
