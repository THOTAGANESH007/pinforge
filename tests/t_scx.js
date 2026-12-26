// LPC1768 step-3 registers with real firmware (tests/fw/lpc/t_scx.c): CANSLEEPCLR / CANWAKEFLAGS, IRCTRIM, USBIntSt, CLKOUTCFG and the CLKOUT pin,
// I2CPADCFG (Fast-mode Plus on I2C0), I2DATA_BUFFER. The test is an I2C slave at 0xA0 that acks everything and answers 0xC3.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {LPC1768}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768}')();
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>parseInt(cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'))[1],16);
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const hex=v=>'0x'+(v>>>0).toString(16).toUpperCase();
const N='t_scx',pw=[],dg=[],i2d=[],ops=[];let M;
M=new LPC1768({readPin:(p,i,cnf,odr)=>cnf==2?odr:1,diag:m=>dg.push(m),serial(){},uartTx(){},pwm:(p,i,v)=>pw.push({pin:p+'.'+i,v}),pwmEdge(){},
 i2c:(k,op,x,hz)=>{ops.push({k,op,x,hz});return op=='read'?0xC3:true},i2cEv:o=>{if(o.ev=='diag')i2d.push(o.msg)}});
M.load(new Uint8Array(fs.readFileSync(out(N)+'.bin')));M.reset();
const A=sym(N,'res'),PH=sym(N,'phase'),GO=sym(N,'go'),r=i=>M.rd(A+4*i,4)>>>0;
const until=n=>{for(let i=0;i<3e6&&!M.halted&&(M.rd(PH,4)>>>0)!==n;i++)M.step();return (M.rd(PH,4)>>>0)===n};
const cont=n=>M.wr(GO,4,n);
const lv=k=>{const l=pw.filter(e=>e.pin==k);return l.length?l[l.length-1].v:undefined};
ok('phase 1 reached',until(1),M.rd(PH,4));
ok('reset values: CANSLEEPCLR 0, CANWAKEFLAGS 0, IRCTRIM 0x97 (one LPC1768 board, N2: each chip has its own factory trim), USBIntSt 0x80000000, CLKOUTCFG 0, I2CPADCFG 0',
 r(1)==0&&r(2)==0&&r(3)==0x97&&r(4)==0x80000000&&r(5)==0&&r(6)==0,[1,2,3,4,5,6].map(i=>hex(r(i))).join());
ok('USBIntSt: only EN_USB_INTS (bit 31) is writable',r(7)==0&&r(8)==0x80000000,hex(r(7))+' '+hex(r(8)));
ok('CANSLEEPCLR / CANWAKEFLAGS: writing 1 clears; nothing sets them without CAN',r(9)==0,hex(r(9)));
ok('IRCTRIM stores the value and the write is reported (not in the manual)',r(10)==0x55&&dg.some(d=>/IRCTRIM \(0x400FC1A4\) was written/.test(d)),hex(r(10)));
ok('CLKOUTCFG = 0x132 reads 0x332 (CLKOUT_ACT); IRC / 4 = 1 MHz on P1.27 (shown at 50 %)',r(11)==0x332&&M.clkoutHz()==1e6&&lv('1.27')===0.5,hex(r(11))+' '+M.clkoutHz()+' '+lv('1.27'));
cont(1);until(2);
ok('CLKOUT_EN cleared: reads 0x032, the pin is low',r(12)==0x32&&lv('1.27')===0&&M.clkoutHz()==0,hex(r(12))+' '+lv('1.27'));
cont(2);until(3);
ok('a reserved CLKOUTSEL is reported',dg.some(d=>/CLKOUTSEL = 5 is reserved/.test(d)));
cont(3);until(4);
ok('CLKOUT from the main oscillator while it is off is reported; the pin stays low',dg.some(d=>/CLKOUT is enabled but its source \(the main oscillator\) is not running/.test(d))&&lv('1.27')===0);
cont(4);until(5);
ok('I2CPADCFG keeps bits 3:0',r(13)==0xF,hex(r(13)));
ok('I2DATA_BUFFER is 0 after reset',r(14)==0,hex(r(14)));
ok('I2C0 transfer at 500 kHz: START 0x08, SLA+W 0x18, data 0x28, repeated START 0x10, SLA+R 0x40, last byte 0x58 / 0xC3',
 r(15)==8&&r(16)==0x18&&r(18)==0x28&&r(20)==0x10&&r(21)==0x40&&r(22)==0x58&&r(23)==0xC3,[15,16,18,20,21,22,23].map(i=>hex(r(i))).join());
ok('I2DATA_BUFFER follows the bus: 0xA0 after the address, 0x5A after the data byte, 0xC3 after the received byte',r(17)==0xA0&&r(19)==0x5A&&r(24)==0xC3,[17,19,24].map(i=>hex(r(i))).join());
ok('500 kHz on I2C0 without the Fast-mode Plus pad bits is reported, naming I2CPADCFG',i2d.some(m=>/500 kHz is above the 400 kHz I2C maximum.*I2CPADCFG/.test(m)),i2d.join(' | '));
{const n=i2d.length;cont(5);until(6);
 ok('with SDADRV0 and SCLDRV0 set (I2CPADCFG = 5) 500 kHz is allowed: no new report; the transfer works',i2d.length==n&&r(25)==8&&r(26)==0x18,i2d.slice(n).join(' | '));}
cont(6);for(let i=0;i<2e5&&r(0)!==0xC0DE;i++)M.step();
ok('I2C use with the glitch filter turned off (SDAI2C0 / SCLI2C0) is reported',i2d.some(m=>/glitch filter and slew-rate control of P0\.27 \/ P0\.28 are off/.test(m)));
ok('firmware runs to the end',r(0)==0xC0DE&&r(27)==8,hex(r(0))+' '+hex(r(27)));
console.log(F?'FAILED '+F:'PASS all '+P+' SC / I2C extra checks');process.exit(F?1:0);
