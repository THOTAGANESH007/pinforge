// The Serial Monitor as a real terminal (12 Dec 2026): it has its own baud rate; the same rate (within 3 %) reads the text, another rate shows garbage as a
// real terminal would (with one note naming both rates); typed text goes out at the monitor's rate; each example sets the rate its program uses.
const {load}=require('./harness');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const exIdx=(T,id)=>T.ev(`EXS.findIndex(e=>e.id=="${id}")`);
const pick=(T,id)=>T.ev(`$('ex').value=${exIdx(T,id)};$('ex').onchange()`);
const upto=(T,t)=>{for(let i=0;i<40000&&T.ev('simT')<t&&!T.ev('M.halted');i++)T.ev('fwTick()')};
const run=T=>{T.ev('doRun()');T.ev('clearInterval(fwTimer)')};
const con=T=>T.ev('$("con").textContent');
(async()=>{
 const T=await load();
 // the decoder against frames worked out by hand: 'U' (0x55) sent at 9600 baud
 const dec=(c,rate)=>JSON.parse(T.ev(`(()=>{const r={fr:[{t:0,bit:1/9600,c:${c},e:10/9600}],pos:0},o=[];termRun(r,1/${rate},1,(v,fe)=>o.push([v,fe]));return JSON.stringify(o)})()`));
 ck('decoder: 0x55 sent at 9600 and read at 9600 is 0x55',JSON.stringify(dec(0x55,9600))==JSON.stringify([[0x55,false]]),JSON.stringify(dec(0x55,9600)));
 ck('decoder: 0x55 sent at 9600 and read at 19200 is 0x66 with a framing error, then 0xE6 (worked out bit by bit)',JSON.stringify(dec(0x55,19200))==JSON.stringify([[0x66,true],[0xE6,false]]),JSON.stringify(dec(0x55,19200)));
 ck('decoder: 3 % apart still reads (0x55 at 9600 read at 9888)',JSON.stringify(dec(0x55,9888))==JSON.stringify([[0x55,false]]),JSON.stringify(dec(0x55,9888)));
 // examples set the monitor to their rate
 T.ev('setBoard("lpc1768")');pick(T,'lpc_start');
 ck('LPC1768 examples set the monitor to 9600 (the select shows it)',T.ev('MONB')==9600&&T.ev('$("sbaud").value')=='9600');
 pick(T,'lpc_pll100');ck('  lpc_pll100 (UART0 at 115200) sets 115200',T.ev('MONB')==115200);
 pick(T,'lpc_start');run(T);upto(T,1.0);let c=con(T);
 ck('lpc_start at the matching rate (program 9615, monitor 9600: 0.2 % apart) prints clean text, no note',/PinForge LPC1768: blink \+ button \+ UART0/.test(c)&&!/⚠/.test(c),c.slice(0,160));
 T.ev('stopSim()');T.ev('setBaud(115200)');run(T);upto(T,1.0);c=con(T);
 ck('the monitor at 115200 for a 9600 program: no readable text, garbage instead, and a note naming both rates',!/PinForge/.test(c)&&/�/.test(c)&&/⚠ UART0 sends at 9615 baud but the Serial Monitor listens at 115200 baud/.test(c),c.slice(0,240));
 T.ev('stopSim()');T.ev('setBaud(9600)');
 // typing: at the matching rate the program receives it; at another rate it receives garbage
 pick(T,'lpc_dma_uart');run(T);upto(T,0.2);T.ev(`$('si').value='dmaWorks';sendSerial()`);upto(T,0.4);c=con(T);
 ck('typing at the matching rate: "you typed: dmaWorks" (the characters go out one character time apart)',/you typed: dmaWorks/.test(c),c.slice(-160));
 T.ev('stopSim()');pick(T,'lpc_dma_uart');run(T);upto(T,0.2);T.ev('setBaud(19200)');T.ev(`$('si').value='dmaWorks';sendSerial()`);upto(T,0.5);c=con(T);
 ck('typing at 19200 to a program at 9600: a note, and the program does not get "dmaWorks"',/⚠ UART0 listens at 9615 baud but the Serial Monitor sends at 19200 baud/.test(c)&&!/you typed: dmaWorks/.test(c),c.slice(-240));
 T.ev('stopSim()');
 // the select itself: a change is remembered per board
 T.ev(`$('sbaud').value='57600';$('sbaud').onchange()`);
 ck('choosing a rate in the select sets the monitor and is remembered for this board',T.ev('MONB')==57600&&T.ev('boardBaud()')==57600);
 T.ev('setBoard("bluepill")');ck('the Blue Pill starts at its own rate or the one remembered for it (115200 by default)',T.ev('MONB')==115200);
 pick(T,'scope_demo');ck('  a Blue Pill example at 9600 (scope_demo) sets 9600',T.ev('MONB')==9600);

 // ---- frame formats (13 Dec 2026): the monitor reads the line in its own format (8N1 unless chosen), like a real terminal
 const dec2=(c,sf,rf)=>JSON.parse(T.ev(`(()=>{const f=fmtOf("${sf}"),b=1/9600,r={fr:[{t:0,bit:b,c:${c},n:f.n,par:f.par,sb:f.sb,e:fBits(f)*b}],pos:0},o=[];termRun(r,b,1,(v,fe,pe)=>o.push([v,fe,pe]),"${rf}");return JSON.stringify(o)})()`));
 const js=x=>JSON.stringify(x);
 ck('decoder: "A" (0x41) sent 8E1 and read 8N1: the parity bit (0) sits where the stop bit is expected: framing error',js(dec2(0x41,'8E1','8N1'))==js([[0x41,true,false]]),js(dec2(0x41,'8E1','8N1')));
 ck('decoder: "C" (0x43) sent 8E1 and read 8N1: its parity bit is 1, so it reads clean (as on a real terminal, only some characters break)',js(dec2(0x43,'8E1','8N1'))==js([[0x43,false,false]]),js(dec2(0x43,'8E1','8N1')));
 ck('decoder: "C" sent 7E1 and read 8N1: the parity bit becomes bit 7: 0xC3',js(dec2(0x43,'7E1','8N1'))==js([[0xC3,false,false]]),js(dec2(0x43,'7E1','8N1')));
 ck('decoder: "A" sent 8N1 and read 8E1: the stop bit is taken as the parity bit: parity error',js(dec2(0x41,'8N1','8E1'))==js([[0x41,false,true]]),js(dec2(0x41,'8N1','8E1')));
 ck('decoder: 8N2 read as 8N1 is clean (the extra stop bit is idle line)',js(dec2(0x41,'8N2','8N1'))==js([[0x41,false,false]]),js(dec2(0x41,'8N2','8N1')));
 const fs=require('fs'),path=require('path'),cp=require('child_process');
 const out=n=>path.join(__dirname,'fw/out/'+n),sym=(n,name)=>parseInt(cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'))[1],16);
 const loadBin=(T,f)=>{const b=fs.readFileSync(out(f)+'.bin');T.ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${f}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`)};
 const res=(n,i)=>T.ev(`M.rd(${sym(n,'res')+4*i},4)>>>0`);
 const fresh=(f,fmt,baud)=>{T.ev('if(run)stopSim()');T.ev('$("con").textContent=""');loadBin(T,f);T.ev(`setBaud(${baud});$('sfmt').value='${fmt}';$('sfmt').onchange()`);run(T)};
 T.ev('setBoard("lpc1768")');
 fresh('t_fmt','8N1',9600);upto(T,0.1);c=con(T);
 ck('LPC1768 UART0 set to 8E1 (U0LCR = 0x1B), monitor 8N1: no "Hello FMT", and a note naming both formats',!/Hello FMT/.test(c)&&/⚠ UART0 sends 8E1 frames .* the Serial Monitor is set to 8N1/.test(c),c.slice(0,260));
 fresh('t_fmt','8E1',9600);upto(T,0.1);c=con(T);
 ck('  monitor set to 8E1 in the select: clean "Hello FMT", no note; the choice is remembered for the board',/Hello FMT/.test(c)&&!/⚠/.test(c)&&T.ev('boardFmt()')=='8E1',c.slice(0,160));
 T.ev(`$('si').value='Hi';sendSerial()`);upto(T,0.2);
 ck('  typing "Hi" at 8E1: the program gets H, i, newline with no parity / framing error',res('t_fmt',0)==3&&res('t_fmt',1)==0x48&&res('t_fmt',2)==0x69&&res('t_fmt',3)==0x0A,[0,1,2,3].map(i=>res('t_fmt',i).toString(16)).join());
 fresh('t_fmt','8N1',9600);upto(T,0.1);T.ev(`$('si').value='Hi';sendSerial()`);upto(T,0.2);
 {const n=res('t_fmt',0),w=[...Array(n)].map((_,i)=>res('t_fmt',1+i)),errs=w.filter(x=>x&0xC00).length,txt=w.map(x=>String.fromCharCode(x&255)).join('');
  ck('  typing "Hi" at 8N1 to the 8E1 program: it does not get "Hi" cleanly; LSR shows parity / framing errors (PE / FE), and a note says why',errs>0&&/⚠ UART0 expects 8E1 frames but the Serial Monitor sends 8N1/.test(con(T)),w.map(x=>x.toString(16)).join()+' '+JSON.stringify(txt));}
 T.ev('if(run)stopSim()');T.ev('setBoard("bluepill")');
 ck('the Blue Pill keeps its own format (8N1 unless chosen for it)',T.ev('MONF')=='8N1'&&T.ev('$("sfmt").value')=='8N1');
 fresh('t_ufmt','8N1',115200);upto(T,0.05);c=con(T);
 ck('Blue Pill USART1 with M = 1 and PCE = 1 (8 data bits + even parity), monitor 8N1: garbled, with a note',!/Hello FMT/.test(c)&&/⚠ USART1 sends 8E1 frames/.test(c),c.slice(0,200));
 fresh('t_ufmt','8E1',115200);upto(T,0.05);c=con(T);
 ck('  monitor 8E1: clean "Hello FMT"',/Hello FMT/.test(c)&&!/⚠/.test(c),c.slice(0,160));
 T.ev(`$('si').value='k';sendSerial()`);upto(T,0.1);
 ck('  typing "k" (0x6B, five 1 bits) at 8E1: DR = 0x16B (the parity bit stays in bit 8), no PE / FE',res('t_ufmt',0)==2&&res('t_ufmt',1)==0x16B&&res('t_ufmt',2)==0x00A,[0,1,2].map(i=>res('t_ufmt',i).toString(16)).join());
 fresh('t_ufmt','8N1',115200);upto(T,0.05);T.ev(`$('si').value='k';sendSerial()`);upto(T,0.1);
 ck('  typing "k" at 8N1: the next character starts where the chip expects the stop bit: SR.FE set',res('t_ufmt',0)>=1&&(res('t_ufmt',1)>>16&2)==2,[0,1,2].map(i=>res('t_ufmt',i).toString(16)).join());
 T.ev('if(run)stopSim()');
 console.log(fails?'FAIL terminal: '+fails:'PASS all '+P+' terminal checks');process.exit(fails?1:0);
})().catch(e=>{console.log('FAIL e2e_terminal crashed: '+e.stack);process.exit(1)});
