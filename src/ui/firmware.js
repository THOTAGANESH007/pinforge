// ---------- firmware loading & build
function b64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
const image=()=>new Uint8Array(BRD.flashSize).fill(0xFF);
function parseFw(b){const im=image();const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(b[0]==0x7f&&b[1]==0x45&&b[2]==0x4c&&b[3]==0x46){const ph=dv.getUint32(0x1C,true),es=dv.getUint16(0x2A,true),n=dv.getUint16(0x2C,true);for(let k=0;k<n;k++){const o=ph+k*es;if(dv.getUint32(o,true)!=1)continue;const off=dv.getUint32(o+4,true),pa=dv.getUint32(o+12,true),fs=dv.getUint32(o+16,true);if(pa>=BRD.flashBase&&pa+fs<=BRD.flashBase+BRD.flashSize)im.set(b.subarray(off,off+fs),pa-BRD.flashBase)}}
 else if(b[0]==0x3A){const t=new TextDecoder().decode(b);let bs=0;for(const ln of t.split(/\r?\n/)){if(ln[0]!=':')continue;const len=parseInt(ln.substr(1,2),16),ad=parseInt(ln.substr(3,4),16),ty=parseInt(ln.substr(7,2),16);if(ty==4)bs=parseInt(ln.substr(9,4),16)*65536;else if(ty==0)for(let i=0;i<len;i++){const a=bs+ad+i-BRD.flashBase;if(a>=0&&a<BRD.flashSize)im[a]=parseInt(ln.substr(9+i*2,2),16)}}}
 else im.set(b.subarray(0,BRD.flashSize));
 if(im.every(x=>x==0xFF))throw Error('no data in the Flash range 0x'+BRD.flashBase.toString(16).padStart(8,'0')+' to 0x'+(BRD.flashBase+BRD.flashSize-1).toString(16).padStart(8,'0'));
 if(BRD.patchLoad&&BRD.patchLoad(im))log('Boot checksum written into the vector table (an ISP tool does this when programming a real LPC chip).');return im}
const API=(window.PINFORGE_API||'')+'/api';
// the debug information of an ELF file (for the debugger's C source level), or null
function dbgInfo(u8){try{return DWF.parse(u8)}catch(e){console.warn('debug information not read: '+e.message);return null}}
// opt: 'Os' (Build and Run) or 'O0' (the debugger's build that keeps every variable visible); FW.opt says which one FW.bytes is
async function doBuild(opt){opt=opt==='O0'?'O0':'Os';if(!CAN||building||!FW||FW.src==null)return;building=true;ERRL={};sync();chips();setDock('build');blog('Compiling main.c with arm-none-eabi-gcc (-'+opt+(opt=='O0'?', the debug build: every variable visible':'')+')…',true);
 try{const r=await fetch(API+'/compile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:FW.src,opt,target:BRD.target})}),j=await r.json();
  if(j.log)blog(j.log);
  if(!j.ok){blog('\nBuild failed.');const E=buildErrors(j.log);E.forEach(e=>{if(!ERRL[e.line])ERRL[e.line]=e.text});
   if(E.length){const b=$('blog');b.textContent='Build failed · line '+E[0].line+': '+E[0].text+'\n\n'+b.textContent;if(fileTab!=='c')showFile('c');sync();
    if(innerWidth<760&&view!=='code')setView('code');setTimeout(()=>srcReveal(E[0].line),40)}
   building=false;chips();$('chipBuild').className='chip err';$('chipBuild').textContent='Build failed'+(E.length?' · line '+E[0].line:'');return}
  const im=image();im.set(b64(j.bin));FW.bytes=im;FW.dirty=false;FW.info={size:j.size,text:j.text,data:j.data,bss:j.bss};FW.dbg=j.dbg?dbgInfo(b64(j.dbg)):null;FW.opt=opt;blog('\nBuild OK: '+j.size+' bytes (text '+j.text+', data '+j.data+', bss '+j.bss+')'+(run?'\nStop and press Run to load the new build.':''))}
 catch(e){blog('Build failed: could not reach the compile server ('+e.message+')')}
 building=false;chips()}
// Run is the one button a beginner needs: when the code changed (or was never built), or the last build was the -O0 debug build, it builds
// the normal -Os program first and starts it if the build worked. Build alone only checks the code.
function doRun(){audioEnsure();if(run||building||!FW)return;
 if(FW.src!=null&&CAN&&(FW.dirty||!FW.bytes||FW.opt&&FW.opt!=='Os')){const f0=FW;doBuild('Os').then(()=>{if(FW===f0&&!FW.dirty&&FW.bytes&&FW.opt==='Os'&&!run&&!building)bootFw()});return}
 if(!FW.bytes)return;if(FW.dirty){blog('Source changed since the last build — press Build first.',false);setDock('build');chips();return}bootFw()}
// a failed build in plain words: the first error and its line, marked in the code (ERRL: line -> message, drawn by editor.js sync())
let ERRL={};
const ERR_PLAIN=[[/undefined reference to [`'](\w+)'/,m=>'`'+m[1]+'` is used but never defined. Check its spelling, or write it.'],
 [/'(\w+)' undeclared/,m=>'`'+m[1]+'` is not declared. Check its spelling, or declare it before this line.'],
 [/implicit declaration of function '(\w+)'/,m=>'`'+m[1]+'()` is not declared. Check its spelling, or the #include at the top.'],
 [/expected ';'/,()=>'A ; is missing, at the end of this line or the line before.'],
 [/expected '[)\]}]'|expected declaration or statement at end of input/,()=>'A bracket is missing: every ( { [ needs its ) } ].'],
 [/has no member named '(\w+)'/,m=>'There is no `'+m[1]+'` here. Check the register or field name.'],
 [/too (few|many) arguments to function '(\w+)'/,m=>'`'+m[2]+'()` is given too '+m[1]+' values.'],
 [/stray '.+' in program/,()=>'A character C does not know (often a curly quote copied from a web page).'],
 [/redefinition of '(\w+)'|conflicting types for '(\w+)'/,m=>'`'+(m[1]||m[2])+'` is defined twice.']];
function buildErrors(log){const errs=[],warns=[];for(const l of String(log||'').split('\n')){const m=/^main\.c:(\d+):(?:\d+:)?\s*(?:(fatal error|error|warning|note):)?\s*(.+)$/.exec(l);if(!m||m[2]==='note')continue;
  const e={line:+m[1],msg:m[3].replace(/\s*\[-W[^\]]*\]$/,'')};(m[2]==='warning'?warns:errs).push(e)}
 return(errs.length?errs:warns).map(e=>{for(const[re,f]of ERR_PLAIN){const m=re.exec(e.msg);if(m)return{line:e.line,text:f(m)}}return{line:e.line,text:e.msg}})}
function initS(){S={};BN.forEach(b=>{if(BRD.gpio.test(b.l))S[b.l]={m:'INPUT',o:0,pw:null}})}
// a pin's level from its net, worked out only when that pin is read (lvAt): the stamp moves on when anything is written or a contact
// changes (ver), and, with a part that drives a pin as a function of time, every 512 cycles (readPin)
function lvPin(f,p,i){const n=pn(p,i);if(!S[n]){LV[p][i]=0;return}const o=sense(f,BID+':'+n);LV[p][i]=o.lo?0:o.hi?1:o.an!=null?(o.an>2047?1:0):i2cPulled(f,BID+':'+n)?1:2}
function lvAt(p,i){if(lvVer!==ver){lvVer=ver;lvStamp++}const s=LVS[p];if(s[i]!==lvStamp){lvPin(netf(),p,i);s[i]=lvStamp}return LV[p][i]}
function refreshLV(){const f=netf();if(lvVer!==ver){lvVer=ver;lvStamp++}for(let p=0;p<BRD.ports;p++)for(let i=0;i<BRD.npins;i++){lvPin(f,p,i);LVS[p][i]=lvStamp}lvv=ver}
const simNow=()=>M?simT+(M.cy-tickC0)/tickClk:simT;
let chipTemp=25;   // C: the Blue Pill's die temperature, changed with the "chip temperature" slider (works while running)
const HOST={
 gpio(p,i,q){const s=S[pn(p,i)];if(!s)return;let m='INPUT',o=q.odr;if(q.mode){if(q.cnf&1){if(q.odr)m='INPUT';else{m='OUTPUT';o=0}}else m='OUTPUT'}else if(q.cnf==2)m=q.odr?'INPUT_PULLUP':'INPUT';
  s.m=m;s.o=o;s.af=!!(q.mode&&q.cnf>=2);s.od=!!(q.mode&&q.cnf==3);if(s.od){s.m='OUTPUT';s.o=1}s.pd=!q.mode&&q.cnf==2&&!q.odr;{const pu=q.pu===1;if(!!s.pu!==pu){s.pu=pu;if(typeof i2cRewire=='function')i2cRewire()}}if(m!='OUTPUT')s.pw=null;verLvl();laSample(pn(p,i));scSample();devStep(simNow());rdraw()},
 pwm(p,i,d){const n=pn(p,i),s=S[n];if(!s)return;s.pw=d;if(d===null){delete PWMON[n];s.pl=null}verLvl();rdraw()},
 pwmEdge(p,i,v){const n=pn(p,i);PWMON[n]=1;if(S[n])S[n].pl=v;laRec(n,simNow(),v);verLvl();devStepPin(simNow(),n)},
 uartTx(k,c,brr,fmt){if(!M||!brr)return;const n=UTX[k],bit=brr/M.sysclk(),t=Math.max(simNow(),txEnd[k]||0),f={...fmtOf(fmt),c},nb=fBits(f);termTx(k,c,t,bit,fmt);if(dwOn)dwUartTx(k,c,fmt);if(typeof partUartTx=='function')partUartTx(k,c,t,bit,fmt);if(!S[n]){txEnd[k]=t+nb*bit;return}UARTON[n]=1;laRec(n,Math.max(0,t-bit),1);for(let b=0;b<=nb-f.sb;b++)laRec(n,t+b*bit,fBit(f,b));const dq=LADEC[n]||(LADEC[n]=[]);dq.push([t,t+nb*bit,c,bit]);if(dq.length>6000)dq.splice(0,2000);txEnd[k]=t+nb*bit},   // LADEC: the frames, for the bytes written on the Logic Analyzer   // fmt: the chip's frame format (8N1 if not given)
 pinStamp(){if(DRVP&&(M.cy>>9)!==drvC){drvC=M.cy>>9;NCv=-1;lvStamp++}if(lvVer!==ver){lvVer=ver;lvStamp++}return lvStamp},   // changes whenever a pin level from outside may have changed
 readPin(p,i,cnf,odr){if(DRVP&&(M.cy>>9)!==drvC){drvC=M.cy>>9;NCv=-1;lvStamp++}const v=lvAt(p,i);return v==2?(cnf==2?odr:0):v},
 analog(ch){const n=BRD.adcPin(ch);return n?aread(n):0},
 analogR(ch){const n=BRD.adcPin(ch);return n?ares(n):Infinity},
 dieTemp(){return chipTemp},          // the chip's temperature in C (Blue Pill: the ADC's temperature sensor, channel 16); set in the bar under the board   // source resistance (ohms) of what drives that ADC pin; Infinity = floating
 aout(){scSample()},                   // an analog output (the DAC) changed: a scope probe on that net records the new level
 clock(o,f,cy){simT+=(cy-tickC0)/tickClk;tickC0=cy;tickClk=f},   // the CPU clock changed at cycle cy: the time line goes on at the new rate
 serial(){},   // shown through uartTx: the Serial Monitor samples the TX line at its own baud rate (terminal.js)
 diag(m,note){if(note)return;const c=$('con');if(sbuf){c.textContent+=sbuf;sbuf=''}if(c.textContent&&!c.textContent.endsWith('\n'))c.textContent+='\n';log('⚠ '+m)}};   // the chip's notes on mistakes real silicon punishes (and events such as a watchdog reset)
function fwTick(){if(!M||!run)return;if(DBG.on&&DBG.paused)return;const w0=performance.now(),clk=M.sysclk(),want=clk*0.01;tickC0=M.cy;tickClk=clk;let n=0;btnTick();M.setPin();
 if(DBG.on)dbgLoop(want,w0);else M.runFor(want,8,w0);
 const dt=(M.cy-tickC0)/tickClk;simT+=dt;tickC0=M.cy;devStep(simT);spd=spd*.9+0.1*Math.min(1,dt/0.01);   // tickClk: the clock since the last change (HOST.clock)
 termPoll(simNow());if(sbuf){const c=$('con');c.textContent+=sbuf;sbuf='';c.scrollTop=1e9}
 if(M.halted){if(!/^✖/.test(M.halted))log('CPU halted: '+M.halted);stopSim();return}
 if(DBG.on&&DBG.paused)dbgShow()}   // a damaged board (damage.js) has already said why
function bootFw(){initS();lvStamp++;devReset();dmgReset();btnReset();$('con').textContent='';rx='';sbuf='';termReset();LA={};LADEC={};SC={};SCALIAS={};SCC={};SCS={};PWMON={};UARTON={};txEnd=[0,0,0,0];LAalias={};I2CON={};SPION={};SPLS={};LANAME={};I2CLOG.length=0;I2CDGL.length=0;I2CLS[0]={};I2CLS[1]={};I2CLS[2]={};I2CSEL=[null,null,null];I2CC={};I2CDG={};DRVP=parts.some(p=>I2CD[p.type]&&I2CD[p.type].drive&&!I2CD[p.type].evt);i2cMonLast='';
 M=BRD.create(HOST);M.load(FW.bytes,BRD.flashBase);const sp=M.rd32(BRD.flashBase),rv=M.rd32(BRD.flashBase+4);
 if(!BRD.vecOk(sp,rv)){log('Invalid firmware: bad vector table (SP=0x'+sp.toString(16)+', reset=0x'+rv.toString(16)+')');M=null;return}
 simT=0;tickC0=0;spd=1;sel=sel&&sel.k=='p'?sel:null;run=true;log('Running '+FW.name);M.reset();tickC0=M.cy;laSample();scSample();fwTimer=setInterval(fwTick,10);setDock(dockT=='build'||(!DBG.on&&!dkPlain(dockT))?'serial':dockT);chips();draw()}   // 'Running' first: a fault found at reset (damage.js) comes after it
function stopSim(){if(!run&&!M)return;if(DBG.on)dbgEnd();clearInterval(fwTimer);run=false;M=null;pend=null;Object.keys(S).forEach(p=>S[p]={m:'INPUT',o:0,pw:null});chips();draw()}
$('bBuild').onclick=()=>doBuild();$('bRun').onclick=doRun;$('bStop').onclick=()=>{if(run){stopSim();log('Simulation stopped.')}};
function setFw(f){if(run)stopSim();FW=f;if(fileTab=='c')showFile('c');chips();$('stFlash').textContent='Flash '+(f.info?f.info.size:f.used||'–')+' / '+BRD.flashSize+' B'}
function loadExample(i){const e=EXS[i];if(!e)return;if((e.board||'bluepill')!==BRD.id)setBoard(e.board||'bluepill');EXCUR=i;   // an example always runs on its own board
 setBaud(e.baud||(BRD&&BRD.baud)||9600);setFmt(e.fmt||'8N1');if(e.circuit&&!run)applyCircuit(e.circuit);setFw({name:e.id+'.bin',bytes:b64(e.b64),src:e.src,dirty:false,used:b64(e.b64).length});blog('Prebuilt example — press Run, or edit and Build.',true)}
$('ld').onclick=()=>$('fl').click();
$('fl').onchange=async ev=>{const f=ev.target.files[0];if(!f)return;try{const u8=new Uint8Array(await f.arrayBuffer()),im=parseFw(u8);EXCUR=-1;pfProjectName(f.name);setFw({name:f.name,bytes:im,src:null,dirty:false,dbg:u8[0]==0x7f&&u8[1]==0x45?dbgInfo(u8):null,used:im.lastIndexOf?(()=>{let n=65536;while(n>0&&im[n-1]==0xFF)n--;return n})():0})}catch(e){blog('Could not load '+f.name+': '+e.message,true);setDock('build')}ev.target.value=''};
