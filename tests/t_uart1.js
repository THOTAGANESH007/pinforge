// LPC1768 UART1 extras (UM10360 chapter 15) with real firmware (tests/fw/lpc/t_uart1.c): loopback, U1MSR and the modem interrupt, FIFOLVL,
// auto-CTS, modem input pins, DTR / RTS outputs, RS-485 (auto direction control, multidrop, auto address detect), parity errors, auto-RTS.
// The test plays the other side: it sets the modem input pins and sends frames with their 9th (parity) bit through M.rxByte(1, byte, bit9).
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {LPC1768}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768}')();
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>parseInt(cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'))[1],16);
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const hex=v=>'0x'+(v>>>0).toString(16).toUpperCase();
const N='t_uart1',L={'0.17':1,'0.18':1,'0.19':1,'0.21':1},pw=[],tx=[],dg=[];let M;
M=new LPC1768({readPin:(p,i,cnf,odr)=>{const k=p+'.'+i;return k in L?L[k]:(cnf==2?odr:1)},diag:m=>dg.push(m),serial(){},uartTx:(k,c,bc,p9)=>tx.push({k,c,bc,p9,cy:M.cy}),
 pwm:(p,i,v)=>pw.push({pin:p+'.'+i,v,cy:M.cy}),pwmEdge(){}});
M.load(new Uint8Array(fs.readFileSync(out(N)+'.bin')));M.reset();
const A=sym(N,'res'),PH=sym(N,'phase'),GO=sym(N,'go'),r=i=>M.rd(A+4*i,4)>>>0;
const until=n=>{for(let i=0;i<3e6&&!M.halted&&(M.rd(PH,4)>>>0)!==n;i++)M.step();return (M.rd(PH,4)>>>0)===n};
const cont=n=>M.wr(GO,4,n);
const pin=(k,v)=>{L[k]=v;M.setPin()};
const lv=k=>{const l=pw.filter(e=>e.pin==k);return l.length?l[l.length-1].v:undefined};
const edges=(k,from)=>pw.filter((e,i)=>i>=from&&e.pin==k);
const send=l=>l.forEach(([c,b])=>M.rxByte(1,c,b));

ok('phase 1 reached (auto-CTS holds the byte)',until(1),M.rd(PH,4));
ok('UART1 reset values: U1MSR 0, U1MCR 0, U1RS485CTRL / ADRMATCH / RS485DLY 0',r(1)==0&&r(2)==0&&r(3)==0,[1,2,3].map(i=>hex(r(i))).join());
ok('loopback: "ABC" comes back to the receiver; nothing reaches the TXD1 pin',r(4)==65&&r(5)==66&&r(6)==67&&!tx.some(e=>e.c>=0x40&&e.c<0x51||e.c<0x44),[4,5,6].map(i=>hex(r(i))).join());
ok('FIFOLVL with 3 bytes received: 0x003; reading it is reported (removed from the manual)',r(7)==3&&dg.some(d=>/UART1 FIFOLVL was read\. NXP removed this register/.test(d)),hex(r(7)));
ok('loopback with U1MCR = 0x10: U1MSR 0',r(8)==0,hex(r(8)));
ok('U1MCR = 0x1F in loopback reads 0x10 (DTR / RTS read 0 in loopback, the reserved bits 3:2 read 0: an LPC1768 board, L5)',r(9)==0x10,hex(r(9)));
ok('  U1MSR = 0xFB: CTS, DSR, RI, DCD from U1MCR bits 1, 0, 2, 3; deltas for CTS, DSR, DCD, none for RI going active',r(10)==0xFB,hex(r(10)));
ok('  read again: the deltas are cleared, 0xF0',r(11)==0xF0,hex(r(11)));
ok('  U1MCR back to 0x10: 0x0F (three deltas and the trailing edge of RI)',r(12)==0x0F,hex(r(12)));
ok('modem status interrupt from DTR -> DSR in loopback: one interrupt, IIR = 0xC0 (id 0), U1MSR 0x22',r(13)==1&&r(14)==0xC0&&r(15)==0x22,[13,14,15].map(i=>hex(r(i))).join());
ok('FIFOLVL after writing 17 bytes: TX level 16 (0x10 from bit 8: the field is wider than 4 bits, an LPC1768 board, L8), RX 0',r(16)==0x1000,hex(r(16)));
ok('  after all were received in loopback: RX level 16 (0x10, board L9), the 17th byte overran: LSR bits seen = 0x63 (OE among them)',r(17)==0x010&&r(18)==0x63,hex(r(17))+' '+hex(r(18)));
ok('  FCR resets both FIFOs: 0',r(19)==0,hex(r(19)));
ok('auto-CTS: with CTS1 (P0.17) high the byte is not sent: LSR = 0x00, TXD1 silent',r(20)==0&&!tx.some(e=>e.c==88),hex(r(20)));
{const c0=M.cy;pin('0.17',0);cont(1);
 ok('  CTS1 pulled low: the byte goes out',until(2)&&tx.some(e=>e.c==88&&e.cy>=c0),JSON.stringify(tx.slice(-1)));
 ok('  U1MSR then reads 0x11 (CTS active, delta CTS)',r(21)==0x11,hex(r(21)));}
ok('modem inputs DCD / DSR / RI selected and high: U1MSR 0x10 (only CTS active)',r(22)==0x10,hex(r(22)));
pin('0.18',0);pin('0.19',0);pin('0.21',0);cont(2);until(3);
ok('DCD, DSR, RI pulled low: U1MSR 0xFA (states, delta DSR, delta DCD)',r(23)==0xFA,hex(r(23)));
pin('0.21',1);cont(3);until(4);
ok('RI released (low to high): trailing-edge RI, U1MSR 0xB4',r(24)==0xB4,hex(r(24)));
ok('DTR1 (P0.20) and RTS1 (P0.22) selected with U1MCR = 0: both high (inactive)',lv('0.20')===1&&lv('0.22')===1,lv('0.20')+' '+lv('0.22'));
cont(4);until(5);
ok('U1MCR = 3: both low; FIOPIN shows the pin levels (0)',lv('0.20')===0&&lv('0.22')===0&&r(25)==0,lv('0.20')+' '+lv('0.22')+' '+r(25));
cont(5);until(6);
ok('U1MCR = 0: both high again (FIOPIN 3)',lv('0.20')===1&&lv('0.22')===1&&r(26)==3,r(26));
{const i0=pw.length;cont(6);until(7);const e=edges('0.22',i0),b=tx.filter(t=>t.c==0x55||t.c==0xAA);
 ok('RS-485 direction control on RTS: low when the bytes are written, high again 2 frames + 5 bit times later (1600 cycles, plus up to a bit until the first start bit: the transmitter starts on its bit clock)',e.length==2&&e[0].v===0&&e[1].v===1&&e[1].cy-e[0].cy>=1590&&e[1].cy-e[0].cy<=1600+64+10&&b.length==2,e.map(x=>x.v+'@'+x.cy).join(' '));}
{const i0=pw.length;cont(7);until(8);const e0=edges('0.22',i0);cont(8);until(9);const e=edges('0.22',i0);
 ok('  OINV = 1: idle low, high from the THR write until right after the stop bit (RS485DLY 0)',e0.length&&e0[e0.length-1].v===0&&e.length>=3&&e[e.length-2].v===1&&e[e.length-1].v===0&&(()=>{const w=e[e.length-1].cy-e[e.length-2].cy;return w>=620&&w<=640+64+20})(),e.map(x=>x.v+'@'+x.cy).join(' '));}   // the frame starts on the next edge of the bit clock (up to one bit after the THR write; LPC1768 board, M91)
{const i0=pw.length;cont(9);until(10);const r0=lv('0.22');cont(10);until(11);const e=edges('0.20',i0);
 ok('  SEL = 1: DTR is the direction pin (low then high), RTS back to U1MCR (high)',r0===1&&e.length>=2&&e[e.length-2].v===0&&e[e.length-1].v===1,e.map(x=>x.v+'@'+x.cy).join(' ')+' rts '+r0);}
cont(11);until(12);send([[0x11,0],[0x42,1],[0x22,0]]);cont(12);until(13);
ok('multidrop: data, address, data all stored; LSR before each read: 0xE1 (RXFE: an error is in the FIFO), 0xE5 (PE for the address), 0x61, then 0x60',
 r(27)==0xE1&&r(28)==0x11&&r(29)==0xE5&&r(30)==0x42&&r(31)==0x61&&r(32)==0x22&&r(33)==0x60,[27,28,29,30,31,32,33].map(i=>hex(r(i))).join());
send([[0x33,0],[0x55,1],[0x66,0]]);cont(13);until(14);
ok('  receiver off (RXDIS): only the address 0x55 is stored',r(34)==0xE5&&r(35)==0x55&&r(36)==0x60,[34,35,36].map(i=>hex(r(i))).join());
send([[0x10,0],[0x41,1],[0x42,1],[0x20,0],[0x43,1],[0x30,0]]);cont(14);until(15);
ok('auto address detect (ADRMATCH 0x42): 0x42 turns the receiver on, 0x20 stored, 0x43 turns it off again (RS485CTRL 0x07): FIFO 0x42, 0x20',
 r(37)==0x07&&r(38)==0x42&&r(39)==0x20&&r(40)==0,[37,38,39,40].map(i=>hex(r(i))).join());
send([[0x42,1],[0x21,0]]);cont(15);until(16);
ok('  receiver on, matching address then data: both stored, RS485CTRL stays 0x05',r(41)==0x05&&r(42)==0x42&&r(43)==0x21,[41,42,43].map(i=>hex(r(i))).join());
send([[0x77,0]]);cont(16);until(17);
ok('multidrop with no parity bit in the frame is reported',dg.some(d=>/RS-485 multidrop mode .* U1LCR has no parity bit/.test(d)));
send([[0x01,0],[0x03,0]]);cont(17);until(18);
ok('even parity, wrong parity bit: IIR id 6 (RX line status), LSR 0xE5, then IIR 1; the next byte has no error (LSR 0x61)',
 r(44)==6&&r(45)==0xE5&&r(46)==1&&r(47)==1&&r(48)==0x61&&r(49)==3,[44,45,46,47,48,49].map(i=>hex(r(i))).join());
send([[0x99,undefined]]);cont(18);until(19);
ok('RXDIS without multidrop: the byte is not stored',r(50)==0,r(50));
{ok('auto-RTS on, FIFO empty: RTS1 low, U1MCR reads 0x42',r(51)==0x42&&lv('0.22')===0,hex(r(51))+' '+lv('0.22'));
 const i0=pw.length;send([[1],[2],[3]].map(x=>[x[0],undefined]));const after3=lv('0.22');send([[4,undefined]]);const after4=lv('0.22');cont(19);until(20);
 ok('  RTS1 goes high when the 4th byte reaches the trigger level (4), not before',after3===0&&after4===1,after3+' '+after4);
 ok('  U1MCR bit 1 follows RTS1: 0x40 at 4 and at 2 bytes, 0x42 again at 1 byte (the previous trigger level); RTS1 low again',r(52)==0x40&&r(53)==0x40&&r(54)==0x42&&lv('0.22')===0,[52,53,54].map(i=>hex(r(i))).join());}
cont(20);for(let i=0;i<2e5&&r(0)!==0xC0DE;i++)M.step();
ok('firmware runs to the end; UART0 has no MCR / MSR (reads 0)',r(0)==0xC0DE&&r(55)==0,hex(r(0))+' '+r(55));
console.log(F?'FAILED '+F:'PASS all '+P+' UART1 checks');process.exit(F?1:0);
