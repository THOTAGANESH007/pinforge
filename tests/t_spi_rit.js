// LPC1768 legacy SPI (SPI0, UM10360 chapter 17) and Repetitive Interrupt Timer (chapter 22), with real firmware (tests/fw/lpc/t_spi0.c, t_rit.c).
// The SPI device here answers every frame with the complement of what it received; P0.16 (SSEL) reads low, for the mode-fault case.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {LPC1768}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768}')();
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>parseInt(cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'))[1],16);
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const hex=v=>'0x'+(v>>>0).toString(16).toUpperCase();
function boot(name){const h={dg:[],xf:[],gp:[]};let M;
 M=new LPC1768({gpio:(p,i,q)=>{if(p==2&&i==0)h.gp.push([M.cy,q.odr])},readPin:(p,i,cnf,odr)=>p==0&&i==16?0:(cnf==2?odr:1),diag:m=>h.dg.push(m),serial(){},uartTx(){},
  spiXfer:(k,o)=>{h.xf.push({k,bits:o.bits,out:o.out,cpol:o.cpol,cpha:o.cpha,bc:o.bc});return(~o.out)&((1<<o.bits)-1)}});
 M.load(new Uint8Array(fs.readFileSync(out(name)+'.bin')));M.reset();h.M=M;const a=sym(name,'res');h.r=i=>M.rd(a+4*i,4)>>>0;
 for(let i=0;i<4e6&&!M.halted&&h.r(0)!==0xC0DE;i++)M.step();return h}
{const h=boot('t_spi0'),r=h.r,x=h.xf;
 ok('SPI firmware runs to the end',r(0)==0xC0DE,hex(r(0)));
 ok('SPI reset values: S0SPCR, S0SPSR, S0SPCCR all 0',r(1)==0,hex(r(1)));
 ok('master transfer: the frame goes to the bus as SPI port 2, 8 bits, mode 0, 32 CPU cycles per bit (S0SPCCR 8 x PCLK/4)',x[0]&&x[0].k==2&&x[0].bits==8&&x[0].out==0xA5&&x[0].cpol==0&&x[0].cpha==0&&x[0].bc==32,JSON.stringify(x[0]));
 ok('  SPIF after 8 bit times (256 cycles + 7 PCLK start + the polling loop with its slower APB reads, as on a board: J11 = 318); S0SPDR reads the device answer 0x5A',r(2)>=256&&r(2)<340&&r(3)==0x5A,r(2)+' '+hex(r(3)));
 ok('  SPIF cleared by reading S0SPSR then S0SPDR',r(4)==0,hex(r(4)));
 ok('write collision: a second S0SPDR write while the first runs is ignored: S0SPSR = SPIF | WCOL (0xC0), the answer is to the first byte',r(5)==0xC0&&r(6)==0xEE&&r(7)==0&&x[1].out==0x11&&x[2].out==0x33,[5,6,7].map(i=>hex(r(i))).join());
 ok('a write to S0SPDR while SPIF from the last transfer is still set (S0SPSR not read) is a write collision: S0SPSR = SPIF | WCOL (0xC0), no second transfer (an LPC1768 board, J14)',r(8)==0xC0,hex(r(8)));
 ok('16-bit frames (BitEnable, BITS = 0)',x[3].bits==16&&r(9)==0xEDCB,hex(r(9)));
 ok('LSB first (LSBF): 0x01 goes out as 0x80 on the wire and the answer is turned round too',x[4].out==0x80&&r(10)==0xFE,hex(x[4].out)+' '+hex(r(10)));
 ok('CPOL = 1 CPHA = 1 reach the bus (mode 3)',x[5].cpol==1&&x[5].cpha==1&&r(11)==0x3C,JSON.stringify(x[5]));
 ok('SPIE: one SPI interrupt for the transfer; S0SPINT cleared by writing 1 in the handler',r(12)==1&&r(13)==0,r(12)+' '+r(13));
 ok('mode fault: P0.16 set to SSEL and low in master mode: MODF (0x10), MSTR cleared, reported; read S0SPSR + write S0SPCR clears it',r(14)==0x10&&r(15)==0&&r(16)==0&&h.dg.some(d=>/mode fault/.test(d)),[14,15,16].map(i=>hex(r(i))).join());
 ok('  with SPIE = 0 the mode fault does not set S0SPINT',r(17)==0,r(17));
 ok('the write collision is reported in words',h.dg.some(d=>/write collision \(WCOL\)/.test(d)));}
{const h=boot('t_rit'),r=h.r;const ed=h.gp.filter((e,i)=>i==0||e[1]!==h.gp[i-1][1]),per=ed.slice(3).map((e,i)=>e[0]-ed[i+2][0]);   // from the second interrupt on (the first interval holds the setup)
 ok('RIT firmware runs to the end',r(0)==0xC0DE,hex(r(0)));
 ok('RIT with its power bit off (PCONP bit 16, off after reset) reads 0 and is reported',r(1)==0&&h.dg.some(d=>/RIT was accessed while its power bit PCONP\[16\] is 0/.test(d)),r(1));
 ok('RIT reset values: RICOMPVAL 0xFFFFFFFF, RIMASK 0, RICTRL 0xC (RITEN, RITENBR), RICOUNTER counting from 0',r(2)==0xFFFFFFFF&&r(3)==0&&r(4)==0xC&&r(5)<40,[2,3,4,5].map(i=>hex(r(i))).join());
 ok('RICOMPVAL 999 with RITENCLR: an interrupt every 1000 PCLK = 4000 CPU cycles (period = RICOMPVAL + 1)',per.length>=3&&per.every(d=>Math.abs(d-4000)<=8)&&Math.abs(per.reduce((a,d)=>a+d,0)-4000*per.length)<=8,per.join());   // each period within the interrupt-entry jitter (the instruction it waits for), no drift
 ok('without RITENCLR the flag sets at the match and the counter runs on past it',r(6)==1&&r(7)==1,r(6)+' '+r(7));
 ok('RIMASK 0xFF leaves the low 8 bits out: RICOMPVAL 0x1234 matches from 0x1200',r(8)>=0x1200&&r(8)<0x1210,hex(r(8)));
 ok('RITEN = 0 stops the counter',r(9)==1,r(9));}
console.log(F?'FAILED '+F:'PASS all '+P+' SPI / RIT checks');process.exit(F?1:0);
