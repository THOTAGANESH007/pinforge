// Differential test: frozen v1 emulator (tests/ref/cm3_ref.js) vs the modular one built into public/simulator/index.html.
// Both run the same firmware in lockstep with identical stimuli; every step compares CPU state, NVIC/SysTick and all host callbacks.
const fs=require('fs'),path=require('path');
// The frozen reference (tests/ref/cm3_ref.js) is never edited. Two intentional corrections since it was frozen are applied to it here, so that this test keeps proving that nothing ELSE changed:
//  1. a level-sensitive interrupt is not re-pended while its own handler runs (see mk() below);
//  2. the 16-bit shift-by-immediate instructions no longer change the carry flag inside an IT block (found with libgcc soft-float comparisons).
//  3. (12 Dec 2026) the STM32 USART became realistic (transmit timing, clock / pin / overrun checks): the new emulator gets the frozen old USART
//     (tests/ref/usart_v1_legacy.js) for this comparison; the new USART has its own tests.
//  4. (12 Dec 2026) RAM now powers on with a seeded random pattern, as real SRAM does; the frozen reference starts with zeros, so the new
//     emulator is set to start with zeros too (M.ramZero) for this comparison. tests/e2e_ram.js checks the random start.
//  5. (13 Dec 2026) WFI / WFE now put the core to sleep until an interrupt (the frozen reference treated them as NOP), so the new emulator's
//     T.sleep is switched off for this comparison; tests/t_core_exc.js checks sleep.
//  7. (19 Dec 2026) a pending interrupt now stays in the NVIC (ISPR shows it) until it is taken; the frozen reference moves it at once into its
//     own queue (T.pend). Both are the same interrupt waiting, so the comparison uses the set of waiting interrupts from both places. It shows
//     when two interrupts arrive together and one has to wait for the other's handler (motor_bench: EXTI1 and EXTI9_5 on the same edge).
//  9. (27 Dec 2026) instruction timing was corrected from LPC1768 board measurements (branches, load / store pipelining, LDM / STM, MLA,
//     UDIV, flash wait states: tests/hw-validation parts 3 and 4); the new emulator runs here with its old timing (M.legacyTiming, no flash
//     timing model) so that this test keeps proving that nothing else changed. The new timing has its own tests (t_timing.js).
//  8. (19 Dec 2026) the frozen reference has no UMLAL / SMLAL (64-bit multiply-accumulate, which gcc uses for uint64_t sums; gate_monitor's sum of
//     squares). The new core has them, their results checked against Unicorn by tools/core-diff, at 4 cycles. They are added to the reference
//     below (written separately, same 4 cycles), so the comparison runs through such programs.
const REF=(()=>{let src=fs.readFileSync(path.join(__dirname,'ref/cm3_ref.js'),'utf8');
 const mull="if((h&0xFFF0)==0xFBA0||(h&0xFFF0)==0xFB80){";   // note 8: UMLAL / SMLAL, RdHi:RdLo += Rn * Rm
 if(!src.includes(mull))throw new Error('reference changed: UMLAL patch does not apply');
 src=src.replace(mull,"if(((h&0xFFF0)==0xFBE0||(h&0xFFF0)==0xFBC0)&&(h2&0xF0)==0){const lo=(h2>>12)&15,s=(h&0xFFF0)==0xFBC0,m=s?BigInt(r[rn])*BigInt(r[rm]):BigInt(r[rn]>>>0)*BigInt(r[rm]>>>0),"+
  "t=BigInt.asUintN(64,BigInt.asUintN(64,(BigInt(r[rd]>>>0)<<32n)+BigInt(r[lo]>>>0))+BigInt.asUintN(64,m));r[lo]=Number(t&0xFFFFFFFFn)|0;r[rd]=Number(t>>32n)|0;return 4}"+mull);
 const bad="if(im)T.C=sc}else if(t==1){v=shift(r[rm],1,im||32,T.C);T.C=sc}else{v=shift(r[rm],2,im||32,T.C);T.C=sc}",good="if(im&&S)T.C=sc}else if(t==1){v=shift(r[rm],1,im||32,T.C);if(S)T.C=sc}else{v=shift(r[rm],2,im||32,T.C);if(S)T.C=sc}";
 if(!src.includes(bad))throw new Error('reference changed: IT-flag patch does not apply');
 const m={exports:{}};new Function('module',src.replace(bad,good))(m);return m.exports})();
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const html=fs.readFileSync(HTML,'utf8');
//  6. (13 Dec 2026) the Blue Pill peripherals were rebuilt from RM0008 (RCC, GPIO, AFIO, EXTI, TIM1-4, ADC1/2; tests/t_bp.js checks them): the new
//     emulator runs here with the frozen old Blue Pill chip (tests/ref/bp_legacy.js, which includes the frozen USART of note 3), so that this test
//     keeps proving that the shared Cortex-M3 core did not change.
const NEW=new Function(html.match(/<script>\n([\s\S]*?)<\/script>/)[1]+';'+fs.readFileSync(path.join(__dirname,'ref/usart_v1_legacy.js'),'utf8').replace('module.exports=','void ')+';'+fs.readFileSync(path.join(__dirname,'ref/bp_legacy.js'),'utf8')+';return CM3L')();
const {mockBus}=require('./harness_bus.js');
function mk(C){const log=[],B=mockBus(),h=B.host;let lvl=0;
 const host={gpio:(p,i,q)=>log.push('gpio '+p+i+JSON.stringify(q)),pwm:(p,i,d)=>log.push('pwm '+p+i+d),pwmEdge:(p,i,v)=>log.push('pe '+p+i+v),
  uartTx:(k,c,b)=>log.push('tx'+k+c+':'+b),serial:(k,c)=>log.push('ser'+k+c),analog:ch=>(ch*313+7)&0xFFF,
  readPin:(p,i,c,o)=>((p*7+i*3+(M_cy()>>11))&1),i2c:(k,op,x,hz)=>{const r=h.i2c(k,op,x);log.push('i2c'+k+op+x+':'+r);return r},i2cEv:o=>log.push('ev'+JSON.stringify(o))};
 let M;const M_cy=()=>M?M.cy:0;M=new C(host);
 // The one intentional behaviour change since the frozen reference: a level-sensitive interrupt is not re-pended while its own handler runs (it re-pends on exception return).
 // The oracle gets the same guard so that this test keeps proving that nothing else changed.
 if(C===REF){const oi=M.irq;M.irq=function(n){if(M.act.indexOf(16+n)>=0)return;return oi.call(M,n)}}
 if(C===NEW){M.ramZero=true;M.sleep=function(){};M.legacyTiming=true;M.ifl=null}   // note 9
 return{M,log}}
// note 7: the interrupts waiting, whether in the NVIC's pending bits or already in the core's queue
function waiting(M){const w=M.nvPend.slice();for(const e of M.pend||[])if(e>=16)w[(e-16)>>5]|=1<<((e-16)&31);return w.map(x=>x>>>0).join()}
function lock(name,bin,steps){const a=mk(REF),b=mk(NEW);for(const x of[a,b]){x.M.load(bin);x.M.reset()}
 for(let s=0;s<steps;s++){
  if(s%4000==3999){a.M.setPin();b.M.setPin()}
  if(s%30000==29999){a.M.rxByte(0,0x41+(s>>15&7));b.M.rxByte(0,0x41+(s>>15&7))}
  a.M.step();b.M.step();
  const A=a.M,B=b.M;
  const sa=[A.cy,A.halted,A.N,A.Z,A.C,A.V,A.ipsr,A.act.join(),A.nvEn.join(),waiting(A),A.st.val,A.st.flag,...A.r].join();
  const sb=[B.cy,B.halted,B.N,B.Z,B.C,B.V,B.ipsr,B.act.join(),B.nvEn.join(),waiting(B),B.st.val,B.st.flag,...B.r].join();
  if(sa!==sb)return name+': CPU state diverged at step '+s+'\n ref '+sa+'\n new '+sb;
  if(a.log.length!==b.log.length||(a.log.length&&a.log[a.log.length-1]!==b.log[b.log.length-1]))return name+': host callbacks diverged at step '+s+'\n ref '+a.log.slice(-2)+'\n new '+b.log.slice(-2);
  if(A.halted)break}
 if(a.log.join('\n')!==b.log.join('\n'))return name+': callback logs differ';
 const ram=(M)=>Buffer.from(M.ram).toString('hex');if(ram(a.M)!==ram(b.M))return name+': RAM differs';
 return {ok:1,log:a.log.length,cy:a.M.cy}}
let bins=[];const out=path.join(__dirname,'fw/out');
const bpSrc=new Set(fs.readdirSync(path.join(__dirname,'fw/bp')).map(f=>f.replace(/\.c$/,'.bin')));   // the new Blue Pill chip tests need the new peripherals
// ard_*: the Arduino-library sensor programs (tests/fw/arduino) start the 72 MHz clock and use the DWT cycle counter, which the frozen old Blue Pill chip does not have; tests/e2e_sensor_libs.js runs them
if(fs.existsSync(out))for(const f of fs.readdirSync(out))if(f.endsWith('.bin')&&!bpSrc.has(f)&&!/^(f4|m4|ard)_/.test(f)){const b=fs.readFileSync(path.join(out,f));if(b.length>=4&&(b.readUInt32LE(0)>>>24)===0x20)bins.push([f,b])}   // STM32F103 images only (initial SP in 0x2000_0000 SRAM; f4_ / m4_ are Cortex-M4 / STM32F411 images: tests/t_m4core.js, tests/t_f411.js)
const exs=JSON.parse(html.match(/^const EXS=(\[.*\]);$/m)[1]);for(const e of exs.filter(e=>!e.board))bins.push(['ex:'+e.id,Buffer.from(e.b64,'base64')]);
let fail=0;for(const[n,bin]of bins){const r=lock(n,bin,300000);if(r.ok)console.log('PASS '+n+' ('+r.cy+' cycles, '+r.log+' host events identical)');else{fail++;console.log('FAIL '+r)}}
console.log(fail?'FAIL equivalence':'PASS all '+bins.length+' firmware images behave identically on the old and the new emulator');process.exit(fail?1:0)
