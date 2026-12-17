// How fast every example runs: simulated seconds per real second (1.0 = real time; the page asks for 10 ms of simulated time every
// 10 ms and gives up after 8 ms of work, so below about 1.25 a program runs slower than real time in the browser), and CPU MIPS.
// node tools/bench.js [seconds per example] [example ids...]   (jsdom; the circuit is drawn every 12th tick, as the page does every 120 ms; DRAW=0 leaves it out)
process.env.PF_HTML=process.env.PF_HTML||require('path').join(__dirname,'../public/simulator/index.html');
const {load}=require('../tests/harness');
(async()=>{const T=await load();const ev=s=>T.ev(s);const secs=+process.argv[2]||1.5;let ids=process.argv.slice(3);
 if(!ids.length)ids=JSON.parse(ev('JSON.stringify([...new Set(EXS.map(e=>e.id))])'));const out=[];
 for(const id of ids){ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);ev('doRun()');if(!ev('run')){out.push([id,0,0,'did not start']);continue}
  ev('clearInterval(fwTimer)');const r=JSON.parse(ev(`(()=>{const w0=performance.now();let s0=simT,c0=M.cy,n=0;while(performance.now()-w0<${secs*1000}&&run){fwTick();if(${process.env.DRAW!=="0"}&&n%12==0)draw();n++}
   const w=(performance.now()-w0)/1000;return JSON.stringify({rtf:(simT-s0)/w,mips:(M?M.cy-c0:0)/w/1e6,ticks:n})})()`));
  out.push([id,r.rtf,r.mips]);process.stdout.write(id.padEnd(26)+' '+r.rtf.toFixed(2).padStart(7)+'x real time  '+r.mips.toFixed(1).padStart(6)+' M cycles/s\n')}
 ev('if(run)stopSim()');const slow=out.filter(x=>x[1]<1.25).sort((a,b)=>a[1]-b[1]);
 console.log('\n'+out.length+' examples; slower than the page needs (< 1.25x): '+(slow.length?slow.map(x=>x[0]+' '+x[1].toFixed(2)).join(', '):'none'));process.exit(0)})();
