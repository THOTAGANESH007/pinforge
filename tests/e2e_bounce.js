// Button bounce (12 Dec 2026): a real push button opens and closes a few times for some milliseconds when pressed or released. The simulated button
// does the same (seeded, so every run is the same), so a program that counts every edge counts too many, as it would on a board, and a program that
// debounces counts one per press. The inspector's "none (ideal)" setting turns bounce off for that button.
const {load}=require('./harness');const fs=require('fs'),path=require('path');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const exIdx=(T,id)=>T.ev(`EXS.findIndex(e=>e.id=="${id}")`);
const pick=(T,id)=>T.ev(`$('ex').value=${exIdx(T,id)};$('ex').onchange()`);
const upto=(T,t)=>{for(let i=0;i<80000&&T.ev('simT')<t&&!T.ev('M.halted');i++)T.ev('fwTick()')};
const run=T=>{T.ev('doRun()');T.ev('clearInterval(fwTimer)')};
const con=T=>T.ev('$("con").textContent');
const btn=(T,d)=>T.ev(`part("btn1").down=${d};ver++`);
// press and release n times: 250 ms down, 250 ms up, starting at t0
const presses=(T,t0,n)=>{let t=t0;for(let i=0;i<n;i++){btn(T,true);upto(T,t+=0.25);btn(T,false);upto(T,t+=0.25)}return t};
const R=(T,i)=>T.ev(`M.rd(${0x2007C000+4*i},4)>>>0`);
const loadBin=(T,f)=>{const b=fs.readFileSync(path.join(__dirname,'fw/out',f));T.ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${f}",bytes:im,src:null,dirty:false,used:${b.length}})})()`)};
const count=(s,re)=>(s.match(re)||[]).length;
(async()=>{
 const T=await load();
 T.ev('setBoard("lpc1768")');pick(T,'lpc_start');
 // the same program counts edges three ways: naive polling, naive interrupt, debounced polling
 loadBin(T,'t_bounce.bin');run(T);upto(T,0.1);presses(T,0.1,3);
 const raw=[R(T,0),R(T,1),R(T,2)];
 ck('with bounce: 3 presses, the debounced count is 3',raw[2]==3,raw);
 ck('  a program that counts every falling edge (polling) counts more than 3, as on a board',raw[0]>3,raw);
 ck('  so does one that counts every GPIO falling-edge interrupt',raw[1]>3,raw);
 ck('  the bounce stays within real limits: at most 2 + 5 + 5 edges per press-and-release',raw[0]<=36&&raw[1]<=36,raw);
 T.ev('stopSim()');run(T);upto(T,0.1);presses(T,0.1,3);
 ck('  the same presses give the same counts on the next run (seeded, not random)',R(T,0)==raw[0]&&R(T,1)==raw[1]&&R(T,2)==3,[R(T,0),R(T,1),R(T,2)]+' vs '+raw);
 T.ev('stopSim()');T.ev('part("btn1").attrs.bounce="none"');run(T);upto(T,0.1);presses(T,0.1,3);
 ck('button set to "none (ideal)": every way counts exactly 3',R(T,0)==3&&R(T,1)==3&&R(T,2)==3,[R(T,0),R(T,1),R(T,2)]);
 T.ev('stopSim()');T.ev('delete part("btn1").attrs.bounce');
 T.ev('sel={k:"p",id:"btn1"};draw();bar()');const sb=T.ev('(()=>{const e=document.querySelector("select[data-a=bounce]");return e?[...e.options].map(o=>o.textContent).join("|")+"="+e.value:""})()');
 ck('selecting the button: the inspector offers bounce "real (about 5 ms)" (chosen) or "none (ideal)"',sb=='real (about 5 ms)|none (ideal)=real',sb);
 T.ev('(()=>{const e=document.querySelector("select[data-a=bounce]");e.value="none";e.dispatchEvent(new Event("input",{bubbles:true}))})()');
 ck('  choosing "none (ideal)" there stores it on the button',T.ev('part("btn1").attrs.bounce')=='none',T.ev('part("btn1").attrs.bounce'));
 T.ev('delete part("btn1").attrs.bounce;sel=null;draw()');
 // the examples debounce, so each counts one per press with bounce on
 pick(T,'lpc_start');run(T);upto(T,1.2);presses(T,1.2,3);let c=con(T);
 ck('lpc_start (debounced polling): 3 presses print count 1, 2, 3 and nothing more',/count = 3/.test(c)&&!/count = 4/.test(c)&&count(c,/button pressed/g)==3,c.slice(-200));
 T.ev('stopSim()');pick(T,'lpc_irq');run(T);upto(T,0.3);presses(T,0.3,3);c=con(T);
 ck('lpc_irq (interrupt + 20 ms check): 3 presses, count = 3, never 4',/button interrupt, count = 3/.test(c)&&!/count = 4/.test(c),c.slice(-200));
 T.ev('stopSim()');
 T.ev('setBoard("bluepill")');
 pick(T,'demo');run(T);upto(T,0.3);presses(T,0.3,3);c=con(T);
 ck('Blue Pill demo: 3 presses print "button pressed" 3 times and "button released" 3 times',count(c,/button pressed/g)==3&&count(c,/button released/g)==3,c.slice(-200));
 T.ev('stopSim()');pick(T,'irq');run(T);upto(T,0.3);presses(T,0.3,3);c=con(T);
 ck('Blue Pill irq: 3 presses, presses = 3, never 4',/presses = 3/.test(c)&&!/presses = 4/.test(c),c.slice(-200));
 T.ev('stopSim()');pick(T,'exti');run(T);upto(T,0.3);
 const led=()=>(T.ev('M.rd(0x4001080C,4)')>>5)&1;const l0=led(),seen=[];
 for(let i=0,t=0.3;i<3;i++){btn(T,true);upto(T,t+=0.25);btn(T,false);upto(T,t+=0.25);seen.push(led())}
 ck('Blue Pill exti: the LED toggles once per press (3 presses: on, off, on)',seen.join()==[1-l0,l0,1-l0].join(),l0+' then '+seen);
 T.ev('stopSim()');
 console.log(fails?'FAIL bounce: '+fails:'PASS all '+P+' bounce checks');process.exit(fails?1:0);
})().catch(e=>{console.log('FAIL e2e_bounce crashed: '+e.stack);process.exit(1)});
