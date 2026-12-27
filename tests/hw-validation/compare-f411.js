// Compares what the NUCLEO-F411RE printed (nucleo_validate.bin) with the simulator's expected output.
// usage: node tests/hw-validation/compare-f411.js board_f411.txt [expected_sim_f411.txt]
// "[note]" lines differ from chip to chip and are only reported. "[cycles]" lines may differ by 2 % (at least 3 cycles); everything else must match.
const fs=require('fs'),path=require('path');
const parse=f=>{const m={};for(const l of fs.readFileSync(f,'utf8').replace(/\r/g,'').split('\n')){const r=l.match(/^([A-Z]\d+) (.+?) = (0x[0-9A-F]+|\d+)$/);if(r)m[r[1]]={name:r[2],v:r[3].startsWith('0x')?parseInt(r[3],16)>>>0:+r[3],raw:r[3]}}return m};
const board=parse(process.argv[2]),sim=parse(process.argv[3]||path.join(__dirname,'expected_sim_f411.txt'));
let bad=0,note=0;
for(const id of Object.keys(sim).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))){
 const s=sim[id],b=board[id];
 if(!b){console.log('MISSING  '+id+' '+s.name+' (sim '+s.raw+')');bad++;continue}
 const tol=/\[cycles\]/.test(s.name)?Math.max(3,Math.round(s.v*0.02)):0;
 let verdict;
 if(Math.abs(b.v-s.v)<=tol)verdict='ok      ';else if(/\[note\]/.test(s.name)){verdict='note    ';note++}else{verdict='DIFFERS ';bad++}
 console.log(verdict+' '+id+' '+s.name+': board '+b.raw+'  sim '+s.raw+(tol&&verdict=='ok      '&&b.v!==s.v?'  (within '+tol+')':''));
}
console.log(bad?'\n'+bad+' line(s) differ: send this output back so the simulator can be corrected.':'\nboard and simulator agree'+(note?' ('+note+' chip note(s) above)':''));
process.exit(bad?1:0);
