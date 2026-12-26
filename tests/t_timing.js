// Instruction and flash timing of the Cortex-M3 core on the LPC1768, against a real board (27 Dec 2026).
// Runs the validation firmware tests/hw-validation/hw_validate3.bin, hw_validate4.bin and hw_validate5.bin (sources next to them) on the simulated LPC1768 and
// compares every line with what an LPC1768 board printed (board3_1.txt, board4_1.txt, board5_1.txt). The rules behind the numbers are listed in
// tests/hw-validation/BOARD_CHECKLIST.md ("What changed in the model from parts 3 and 4"). Lines the board shows varying from run to run
// (PLL lock times, APB reads at 100 MHz) are not checked here.
const fs=require('fs'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {LPC1768}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768}')();
const HV=path.join(__dirname,'hw-validation');
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const parse=t=>{const m={};for(const l of t.replace(/\r/g,'').split('\n')){const r=l.match(/^(N\d+) (.+?) = (0x[0-9A-F]+|\d+)$/);if(r)m[r[1]]={name:r[2],v:r[3].startsWith('0x')?parseInt(r[3],16)>>>0:+r[3]}}return m};
const run=bin=>{let text='';const M=new LPC1768({serial:(k,c)=>{if(k==0)text+=String.fromCharCode(c)},uartTx:()=>{},gpio:()=>{},readPin:(p,i,cnf,odr)=>cnf==2?odr:0,diag:()=>{},analogR:()=>Infinity});
 M.load(fs.readFileSync(path.join(HV,bin)));M.reset();while(M.cy<4e8&&!M.halted&&!/END\r\n$/.test(text))M.step();return parse(text)};
const skip=id=>/^N7\d\d$/.test(id)||/^N50\d$/.test(id)||id=='N329';
// part 5 (hw_validate5.bin, board5_1.txt): the ADC, I2C and the fastest timer; the open-pin ADC readings (no wire on that run) are not compared,
// the I2C lines are polled through a slow APB register (about 28 cycles a poll), so they may differ by one poll
const skip5=id=>/^N202\d$/.test(id)||id=='N2104'||id=='N2105',tol5=id=>/^N220[135]$/.test(id)?32:0;
for(const [bin,board] of [['hw_validate3.bin','board3_1.txt'],['hw_validate4.bin','board4_1.txt'],['hw_validate5.bin','board5_1.txt']]){
 const s=run(bin),b=parse(fs.readFileSync(path.join(HV,board),'utf8'));let n=0,worst='',wr=0;const far=[];
 for(const id of Object.keys(b)){if(skip(id)||skip5(id))continue;const bv=b[id].v,sv=s[id]&&s[id].v;n++;
  if(sv===undefined){far.push(id+' missing');continue}
  const rel=Math.abs(sv-bv)/Math.max(bv,1);if(rel>wr){wr=rel;worst=id+' board '+bv+' sim '+sv}
  if(Math.abs(sv-bv)>Math.max(3,tol5(id))&&rel>0.1)far.push(id+' board '+bv+' sim '+sv)}
 ok(bin+': all '+n+' lines within 10 % (or 3 cycles) of the board ('+board+'); the farthest: '+worst,far.length==0,far.join('; '));
 if(bin=='hw_validate3.bin'){
  const ex=(id,what,tol)=>ok(what+' ('+id+' = '+b[id].v+(tol?', within '+tol:'')+')',s[id]&&Math.abs(s[id].v-b[id].v)<=(tol||0),s[id]&&s[id].v);
  ex('N100','two SysTick reads in a row differ by 1 cycle (loads pipeline, a load reads in its last cycle)');
  ex('N103','a 2-instruction loop runs 3 cycles a turn (a taken branch: 2)');
  ex('N106','32 taken branches to the next line at FLASHTIM 0: 2 cycles each');
  ex('N153','the same loop at FLASHTIM 5 stays at 3 cycles a turn (the line is kept)');
  ex('N301','16 loads from SRAM between two SysTick reads: 19');ex('N302','16 stores: 19');ex('N303','8 load + store pairs: 26 (a load after a store: 2)');
  ex('N304','16 dependent loads: 34');ex('N305','4 LDM of 4 words: 22 (1 + N)');ex('N600','GPDMA 64 single transfers: 397',4);
  ok('32-bit code at FLASHTIM 5 waits for the flash: N152 within 3 of 189',Math.abs(s.N152.v-189)<=3,s.N152.v);
  ok('32 branches to new lines at FLASHTIM 5 cost about 6 each: N156 within 8 of 184',Math.abs(s.N156.v-184)<=8,s.N156.v);
 }else if(bin=='hw_validate4.bin'){
  // code in RAM: the board is one cycle faster around the two SysTick reads than the model (fetch alignment, not modelled): within 1
  const ex=(id,what,tol)=>ok(what+' ('+id+' = '+b[id].v+(tol?', within '+tol:'')+')',s[id]&&Math.abs(s[id].v-b[id].v)<=(tol||0),s[id]&&s[id].v);
  ex('N902','BL + BX LR: 5 cycles a call',1);ex('N905','B to a word-aligned 32-bit instruction: 2',1);ex('N904','B to a 32-bit instruction mid-word, code in RAM: 3',1);
  ex('N911','LDR [Rn], #4 in a row: 2 each (the base comes from the load before)');ex('N912','UDIV 0xFFFFFFFF / 3: 12 cycles');ex('N913','UDIV 7 / 3: 5 cycles');
  ex('N915','CBZ taken: 3');ex('N943','plain C: a weighted sum with MLA (2 cycles on the M3)',2);
  ok('plain C: a volatile counter loop of 200 turns within 10 of 2413 (N941)',Math.abs(s.N941.v-2413)<=10,s.N941.v);
 }else if(bin=='hw_validate5.bin'){
  const ex=(id,what,tol)=>ok(what+' ('+id+' = '+b[id].v+(tol?', within '+tol:'')+')',s[id]&&Math.abs(s[id].v-b[id].v)<=(tol||0),s[id]&&s[id].v);
  ex('N2003','ADC burst: a result every 65 ADC clocks (10 results)',8);ex('N2005','ADC burst without reading: DONE and OVERRUN');
  ex('N2006','ADC hardware start on MAT0.1 (rising edge)',16);ex('N2007','ADC hardware start on MAT0.1 (falling edge)',16);ex('N2011','ADC MAT0.1 start with EMR doing nothing: never starts');
  ex('N2202','I2C START: status 0x08');ex('N2204','I2C address with nobody there: status 0x20');ex('N2206','I2C after STOP: status 0xF8');
  ex('N2101','MR0 = 0 with reset: MAT0.0 never toggles');ex('N2102','  TC stays 0');ex('N2103','  no match flag');ex('N2106','MR0 = 1 with reset: the match flag sets');
 }
}
console.log(`\n${P} passed, ${F} failed`);process.exit(F?1:0);
