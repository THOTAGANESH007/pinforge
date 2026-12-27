// The NUCLEO-F411RE board runs (27 Dec 2026): tests/hw-validation/nucleo_validate.bin, nucleo_validate2.bin and nucleo_validate3.bin (the
// peripherals, no wires) ran on a real board (board_f411_1.txt, _2.txt, _3.txt). This runs the same three binaries on the simulated STM32F411 and checks every line against the board:
// values must match exactly, cycle counts within 2 % (at least 3 cycles). Lines the model does not reach yet are listed in KNOWN with the reason;
// they are printed as notes. A line that starts to match is reported too, so KNOWN can shrink.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),hv=path.join(__dirname,'hw-validation');
const {STM32F411}=new Function(fs.readFileSync(process.env.PF_HTML||path.join(root,'public/simulator/index.html'),'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {STM32F411}')();
const KNOWN={
 '1:Q15':'a C loop calling a function at 100 MHz, flash 3 WS, ART off: 17 cycles a call against 16',
 '1:Q25':'the same with the prefetch on',
 '2:A2':'ADC: the end-of-conversion time is fitted over all prescalers; the polling loop rounds it differently (4 cycles)',
 '2:A4':'ADC, prescaler 4: 10 cycles more than the board',
 '2:A6':'ADC, 10 bits: 5 cycles less',
 '2:G4':'a GPIO load that pipelines after a store, used by the next instruction: the board waits 1 more cycle (load-use), the model does not',
 '2:L25':'flash 3 WS, a loop across two lines: 1 cycle a pass less than the board','2:L55':'the same at 5 WS','2:L75':'the same at 7 WS',
 '2:L27':'flash 3 WS, three 32-bit instructions in a line: 1 cycle a pass less','2:L57':'the same at 5 WS','2:L77':'the same at 7 WS',
 '2:L29':'flash 3 WS, a forward branch into the next line: 1 cycle a pass more','2:L59':'the same at 5 WS','2:L79':'the same at 7 WS',
 '2:R2':'flash data loads at 7 WS, a new line each time: 7 % less than the board',
 '2:R3':'the same with the data cache on: 7 % more'};
// values that differ from chip to chip, marked [note] in the firmware after the board run
const NOTE={'3:A3':'an input-mode pin is cut off from the ADC: what it reads is chip noise (board 307 / 233)'};
const parse=t=>{const m={};for(const l of t.replace(/\r/g,'').split('\n')){const r=l.match(/^([A-Z]\d+) (.+?) = (0x[0-9A-F]+|\d+)$/);if(r)m[r[1]]={name:r[2],v:r[3].startsWith('0x')?parseInt(r[3],16)>>>0:+r[3],raw:r[3]}}return m};
let P=0,F=0,N=0;
for(const [part,bin,board] of [[1,'nucleo_validate.bin','board_f411_1.txt'],[2,'nucleo_validate2.bin','board_f411_2.txt'],[3,'nucleo_validate3.bin','board_f411_3.txt']]){
 let text='';
 const M=STM32F411({uartTx:(k,c)=>{if(k==0)text+=String.fromCharCode(c)},serial(){},gpio(){},pwm(){},pwmEdge(){},readPin:(p,i,cnf,odr)=>cnf==2?odr:0,diag(){},analog:()=>0,analogR:()=>Infinity,dieTemp:()=>25});
 M.load(fs.readFileSync(path.join(hv,bin)),0x08000000);M.reset();
 while(M.cy<2e9&&!M.halted&&!/END\r\n$/.test(text))M.step();
 if(!/END\r\n$/.test(text)){console.log('FAIL part '+part+' did not finish: '+(M.halted||'')+' '+text.slice(-200));F++;continue}
 const sim=parse(text),brd=parse(fs.readFileSync(path.join(hv,board),'utf8'));
 for(const id of Object.keys(brd)){const b=brd[id],s=sim[id],key=part+':'+id;
  if(!s){console.log('FAIL part '+part+' '+id+' missing in the simulator');F++;continue}
  if(/\[note\]/.test(b.name)||NOTE[key])continue;   // differs from chip to chip
  const tol=/\[cycles\]/.test(b.name)?Math.max(3,Math.round(b.v*0.02)):0,ok=Math.abs(b.v-s.v)<=tol;
  if(KNOWN[key]){N++;console.log((ok?'NOTE now matches (take it out of KNOWN): ':'note ')+'part '+part+' '+id+' '+b.name+': board '+b.raw+' sim '+s.raw+(ok?'':' ('+KNOWN[key]+')'));continue}
  if(ok)P++;else{F++;console.log('FAIL part '+part+' '+id+' '+b.name+': board '+b.raw+'  sim '+s.raw)}}
}
console.log((F?'FAIL':'PASS')+' NUCLEO-F411RE board runs: '+P+' lines match, '+F+' differ, '+N+' known differences');
process.exit(F?1:0);
