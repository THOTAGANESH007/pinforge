// LPC1768 board run, part 6 (27 Dec 2026): tests/hw-validation/hw_validate6.bin (GPIO pulls, GPIO / external interrupts, SSP1, I2C1, UART3, MPU; no wires)
// ran on a real board (board6_1.txt). This runs the same binary on the simulated LPC1768 and checks every line against the board:
// values must match exactly, cycle counts within 2 % (at least 3 cycles). Lines the model does not reach are listed in KNOWN with the reason and printed as notes;
// a line that starts to match is reported, so KNOWN can shrink.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),hv=path.join(__dirname,'hw-validation');
const {LPC1768}=new Function(fs.readFileSync(process.env.PF_HTML||path.join(root,'public/simulator/index.html'),'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768}')();
// that board has something outside the chip holding P0.15, P0.16, P2.11 and P2.12 high (G1: P0.16 reads 1 with its pull-down; E1-E14: no edge from switching their pulls):
// the simulated pins get the same loads
const LOADS={'0.15':1,'0.16':1,'2.11':1,'2.12':1};
const KNOWN={
 'S2':'SSP at its fastest clock (CPSR 2, PCLK = CCLK): the first frame starts about 20 cycles later on the board; the first board run showed the same (Z1, Z2: about 20 cycles)',
 'S8':'the same SSP start time, 8 frames back to back: 4 cycles',
 'U1':'UART3: where its bit clock is when the byte is written; the board starts almost at once, the model waits 0.8 bit (the frame itself is the same length: U2 matches)'};
// differs from board to board
const NOTE={'S14':'MISO1 (P0.8) on that board has a part fitted to it that drives the line, so the pull-up / pull-down does not decide what is read'};
const parse=t=>{const m={};for(const l of t.replace(/\r/g,'').split('\n')){const r=l.match(/^([A-Z]\d+) (.+?) = (0x[0-9A-F]+|\d+)$/);if(r)m[r[1]]={name:r[2],v:r[3].startsWith('0x')?parseInt(r[3],16)>>>0:+r[3],raw:r[3]}}return m};
let P=0,F=0,N=0,text='';
const M=new LPC1768({serial:(k,c)=>{if(k==0)text+=String.fromCharCode(c)},uartTx:()=>{},gpio:()=>{},readPin:(p,i,cnf,odr)=>(p+'.'+i) in LOADS?LOADS[p+'.'+i]:cnf==2?odr:0,diag:()=>{},analogR:()=>Infinity});
M.load(fs.readFileSync(path.join(hv,'hw_validate6.bin')));M.reset();
while(M.cy<1.5e9&&!M.halted&&!/END\r\n$/.test(text))M.step();
if(!/END\r\n$/.test(text)){console.log('FAIL part 6 did not finish: '+(M.halted||'')+' '+text.slice(-200));process.exit(1)}
const sim=parse(text),brd=parse(fs.readFileSync(path.join(hv,'board6_1.txt'),'utf8'));
for(const id of Object.keys(brd)){const b=brd[id],s=sim[id];
 if(!s){console.log('FAIL '+id+' missing in the simulator');F++;continue}
 if(/\[note\]/.test(b.name)||NOTE[id])continue;
 const tol=/\[cycles\]/.test(b.name)?Math.max(3,Math.round(b.v*0.02)):0,ok=Math.abs(b.v-s.v)<=tol;
 if(KNOWN[id]){N++;console.log((ok?'NOTE now matches (take it out of KNOWN): ':'note ')+id+' '+b.name+': board '+b.raw+' sim '+s.raw+(ok?'':' ('+KNOWN[id]+')'));continue}
 if(ok)P++;else{F++;console.log('FAIL '+id+' '+b.name+': board '+b.raw+'  sim '+s.raw)}}
console.log((F?'FAIL':'PASS')+' LPC1768 board run 6: '+P+' lines match, '+F+' differ, '+N+' known differences');
process.exit(F?1:0);
