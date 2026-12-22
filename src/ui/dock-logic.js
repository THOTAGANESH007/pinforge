// ---------- logic analyzer
let UTX=['PA9','PA2','PB10'];
const laRec=(k,t,v)=>{const a=LA[k]||(LA[k]=[]);if(a.length&&a[a.length-1][1]===v)return;a.push([t,v]);if(a.length>90000)a.splice(0,30000)};
function laLevel(n){const s=S[n];if(!s)return null;if(s.m=='OUTPUT'){if(s.af)return(UTX.includes(n)||s.od)?1:3;return s.pw!=null?(s.pw>0?1:0):s.o}
 const pi=BRD.parse(n);if(!pi)return null;const v=lvAt(pi[0],pi[1]);return v==2?(s.m=='INPUT_PULLUP'?1:s.pd?0:3):v}
const probes=()=>{const o=[];parts.filter(p=>p.type=='la').forEach(p=>{for(let k=0;k<8;k++){const node=p.id+':D'+k;if(wires.some(w=>w[0]==node||w[1]==node))o.push({key:node,k})}});return o};
// the probes and the wired board pins do not change while a program runs: made once per run (LAC)
let LAC=null;
// an input pin with no wire: its pull, or the analog level the chip itself puts on it (the LPC1768 DAC); as laLevel would give
function laSolo(n,s){if(M&&M.pinAn){const pi=BRD.parse(n),an=pi?M.pinAn(pi[0],pi[1]):null;if(an!=null)return an>2047?1:0}return s.m=='INPUT_PULLUP'?1:s.pd?0:3}
function laWired(){const wired=new Set();wires.forEach(w=>[w[0],w[1]].forEach(x=>{if(x.startsWith(BID+':'))wired.add(base(x.slice(BID.length+1)))}));return wired}
// only: the one pin a GPIO write changed. Then only it and the wired pins can have a new level (an output elsewhere keeps its level, a pin with
// no wire has only its own setting): the others are left out
function laSample(only){if(!run&&!M)return;const t=simNow();let pr,wired,wl=null;
 if(run&&M){if(!circOk(LAC))LAC=circMark({pr:probes(),w:laWired()});pr=LAC.pr;wired=LAC.w;if(only)wl=LAC.wl||(LAC.wl=[...wired].filter(n=>S[n]))}else{pr=probes();wired=laWired()}
 if(!pr.length){
  const one=n=>{const s=S[n];if(!s||PWMON[n]||UARTON[n]||I2CON[n]||SPION[n])return;const w=wired.has(n);if(!(s.m=='OUTPUT'||s.m=='INPUT_PULLUP'||w||LA[n]))return;
   const v=w||s.m=='OUTPUT'?laLevel(n):laSolo(n,s);if(v!==null)laRec(n,t,v)};
  if(wl){one(only);for(const n of wl)if(n!==only)one(n)}else for(const n in S)one(n);return}
 const f=netf(),g=netf(true);pr.forEach(({key})=>{const r=f(key);let alias=null;for(const m of netMembers(g).get(g(key))||[]){if(!m.startsWith(BID+':'))continue;const l=base(m.slice(BID.length+1));if(PWMON[l]||UARTON[l]||I2CON[l]||SPION[l]){alias=l;break}}
  LAalias[key]=alias;if(alias)return;const o=sense(f,key);let v=o.an!=null?100+o.an:(o.hi&&!o.lo)?1:(o.lo&&!o.hi)?0:3;
  if(v==3&&!o.hi&&!o.lo)for(const m of netMembers(f).get(r)||[]){if(!m.startsWith(BID+':'))continue;const q=S[base(m.slice(BID.length+1))];if(q&&q.m=='INPUT_PULLUP'){v=1;break}if(q&&q.pd){v=0;break}}
  laRec(key,t,v)})}
function laChannels(){const pr=probes();if(pr.length){const f=netf(),nd=nodes();return pr.map(({key,k})=>{const r=f(key);let lab=null,other=null;for(const m of nd){if(m==key||f(m)!=r)continue;if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));if(!['GND','3V3','5V'].includes(l)){lab=l;break}other=other||l}else other=other||m.replace(':','.')}
  return{key,name:'D'+k+' '+(lab||other||'—'),pin:LAalias[key]||lab,probe:'D'+k,ser:()=>LAalias[key]?LA[LAalias[key]]||[]:LA[key]||[]}}).reduce((a,c)=>(a.push(c),a),laVarCh())}
 return laVarCh().concat(Object.keys(LA).filter(n=>!n.includes(':')).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(n=>({key:n,name:LANAME[n]||n,pin:n,ser:()=>LA[n]||[]})))}// (variables first: they are what the debugger added)
// variables (debugger, debugger-x.js): their value at every write, drawn as a step line scaled to the values in view
const laVarCh=()=>DBG.on?DX.laVars.map(c=>({key:'var:'+c.expr,name:c.expr,ser:()=>c.ser,v:c})):[];
const fmtF=f=>f>=999995?(f/1e6).toFixed(2)+' MHz':f>=999.995?(f/1e3).toFixed(2)+' kHz':f.toFixed(2)+' Hz';   // (999.999 Hz reads 1.00 kHz, not 1000.00 Hz)
const fmtT=(t,step)=>step<0.001?(t*1e6).toFixed(0)+' µs':step<1?(t*1e3).toFixed(step<0.01?1:0)+' ms':t.toFixed(step<1?1:0)+' s';
function measure(a,t0,t1){const rise=[],fall=[];let prev=null;for(const[t,v]of a){const hi=v==1?1:v==0?0:null;if(hi===null){prev=null;continue}if(prev!==null&&hi!==prev&&t>=t0&&t<=t1)(hi?rise:fall).push(t);prev=hi}
 if(rise.length<3)return'';const per=[];for(let i=1;i<rise.length;i++)per.push(rise[i]-rise[i-1]);if(Math.max(...per)/Math.min(...per)>1.05)return'';const P=(rise[rise.length-1]-rise[0])/(rise.length-1),hs=[];
 for(const r of rise){const f=fall.find(x=>x>r);if(f!==undefined&&f-r<P*1.5)hs.push(f-r)}return fmtF(1/P)+(hs.length?' · '+Math.round(hs.reduce((x,y)=>x+y,0)/hs.length/P*100)+'%':'')}
const LCOL_D=['#3bf0c0','#7dff9a','#7dd3fc','#f9c74f','#f78fb3','#b8a4ff','#ffa94d','#9ae6b4'],LCOL_L=['#0f766e','#15803d','#0369a1','#b45309','#be185d','#6d28d9','#c2410c','#047857'];
// colours for the current theme (html[data-pf-theme]); light is the default
function laPal(){const d=document.documentElement.getAttribute('data-pf-theme')=='dark';return d?{col:LCOL_D,grid:'#1f2b3b',tick:'#8496ad',name:'#e3ecf7',sub:'#9aabc2',hiz:'#6b7a8f',sep:'#1c2734',head:'#141c26',alt:'#111821',bg:'#0d131b',big:'#f1f6fc',chip:['#1d3b33','#bff5e2'],chipI:['#173540','#bfe9f5'],tip:['#1b2532','#e3ecf7','#2e3b4c'],cur:'#7aa7ff'}
 :{col:LCOL_L,grid:'#e3e9e6',tick:'#4b5b55',name:'#10201a',sub:'#4b5b55',hiz:'#9aa8a2',sep:'#e6ece9',head:'#f4f7f5',alt:'#f8faf9',bg:'#ffffff',big:'#10201a',chip:['#fde7d6','#7c2d12'],chipI:['#d5f2ee','#134e4a'],tip:['#ffffff','#10201a','#c5d3cc'],cur:'#2563eb'}}
// ---------- the Logic Analyzer screen (Signals ▾ > Logic Analyzer; the user's design, 22 Dec 2026): one tall row per pin, its name and what drives it
// on the left, the wave with its high time shaded, the bytes a UART or I2C bus carried written on the wave, the reading (frequency and duty) on the right
let LADEC={},laWin=2,laMeasOn=false,laA=null,laB=null,laDown=false,laGeo=null;
const LA_WINS=[1e-4,2e-4,5e-4,1e-3,2e-3,5e-3,.01,.02,.05,.1,.2,.5,1,2,5,10];
const fmtSpan=t=>t>=1?+t.toFixed(2)+' s':t>=1e-3?+(t*1e3).toFixed(2)+' ms':+(t*1e6).toFixed(1)+' µs';
// what drives a board pin, in plain words
function laRole(n){if(!n)return '';const nm=LANAME[n];if(nm&&nm.includes('· '))return nm.split('· ')[1];
 if(UARTON[n]){const k=UTX.indexOf(n);return (BID=='lpc1768'?'UART'+k:'USART'+(k+1))+' TX'}if(PWMON[n])return 'PWM output';if(SPION[n])return 'SPI';const s=S[n];if(!s)return '';
 if(s.m=='OUTPUT')return s.af?'peripheral output':'GPIO output';if(s.m=='INPUT_PULLUP')return 'input, pulled up';if(s.pd)return 'input, pulled down';return 'input'}
// frequency and duty of a periodic 0/1 series in a window (null: not periodic); measure() gives the same as one line of text
function measureX(a,t0,t1){const m=measure(a,t0,t1);if(!m)return null;const r=/^(.*?)(?: · (\d+)%)?$/.exec(m);return{f:r[1],duty:r[2]!=null?+r[2]:null}}
const laChar=c=>c>=32&&c<127?"'"+String.fromCharCode(c)+"'":'0x'+c.toString(16).toUpperCase().padStart(2,'0');
// the bytes written on a row: UART frames sent on that pin, I2C transfers on that bus (SDA row: address and bytes, SCL row: the clock count)
function laChips(pin,t0,t1){const o=[];if(!pin)return o;const u=LADEC[pin];
 if(u){let i=u.length-1;while(i>0&&u[i][0]>t1)i--;for(;i>=0&&o.length<400;i--){const e=u[i];if(e[1]<t0)break;if(e[0]<=t1)o.push({t0:e[0],t1:e[1],l:laChar(e[2]),u:1})}}
 if(I2CON[pin]&&typeof i2cPins=='function'){for(let k=0;k<3;k++){let pp;try{pp=i2cPins(k)}catch(e){continue}if(!pp||!pp.includes(pin))continue;const sda=pp[1]==pin;
  for(let i=I2CLOG.length-1;i>=0&&o.length<400;i--){const e=I2CLOG[i];if(e.k!==k)continue;const e1=e.t1||e.t;if(e1<t0)break;if(e.t>t1)continue;
   const by=e.bytes.map(b=>b[0].toString(16).toUpperCase().padStart(2,'0'));
   o.push({t0:e.t,t1:Math.max(e1,e.t),l:e.addr==null?'START':sda?'0x'+e.addr.toString(16).toUpperCase().padStart(2,'0')+(e.rw?' read ':' write ')+(e.rw?by.length+' byte'+(by.length==1?'':'s'):by.slice(0,3).join(' ')+(by.length>3?' …':''))+(e.ack===false?' (no ACK)':''):(e.rw?'read':'write')+' · '+(by.length+1)+' bytes'})}}}
 return o}
// the reading on the right of a row: big text and small text
function laRead(cx,a,t0,t1){const last=a.length?a[a.length-1][1]:null;
 if(cx.v){let lo=Infinity,hi=-Infinity;for(const e of a){if(e[0]<t0)continue;if(e[0]>t1)break;lo=Math.min(lo,e[1]);hi=Math.max(hi,e[1])}return{b:last==null?'–':String(+(+last).toPrecision(7)),s:isFinite(lo)?'from '+(+lo.toPrecision(4))+' to '+(+hi.toPrecision(4)):'variable'}}
 if(last!=null&&last>=100)return{b:((last-100)/4095*3.3).toFixed(2)+' V',s:'ADC '+(last-100)};
 const m=measureX(a,t0,t1);if(m)return{b:m.f,s:m.duty!=null?'high '+m.duty+' % of the time':'repeating'};
 if(cx.pin&&I2CON[cx.pin]){const cs=laChips(cx.pin,t0,t1).filter(c=>c.l!='START');if(cs.length){const sda=/0x/.test(cs[0].l);return{b:sda?cs[0].l.split(' ').slice(0,2).join(' '):'I²C clock',s:cs.length+' transfer'+(cs.length==1?'':'s')+' in view'}}}
 const u=cx.pin&&LADEC[cx.pin];if(u&&u.length){const e=u[u.length-1];return{b:laChar(e[2])+(e[2]>=32&&e[2]<127?' 0x'+e[2].toString(16).toUpperCase().padStart(2,'0'):''),s:Math.round(1/e[3])+' baud · '+u.length+' sent'}}
 let n=0;for(const e of a)if(e[0]>=t0&&e[0]<=t1)n++;
 return{b:last==null?'–':last==1?'HIGH':last==0?'LOW':'floating',s:n>1?(n-1)+' changes in view':'steady'}}
// tick step for a window, about 6 to 11 ticks
function laStep(win,want){const raw=win/(want||8),pow=Math.pow(10,Math.floor(Math.log10(raw)));return[1,2,5,10].map(m=>m*pow).find(v=>v>=raw)}
function laDraw(){if(dockT!='logic'||$('dock').classList.contains('min'))return;const c=$('la');if(!c)return;const W=c.clientWidth,H=c.clientHeight;if(!W||!H)return;const dpr=devicePixelRatio||1;if(c.width!=W*dpr||c.height!=H*dpr){c.width=W*dpr;c.height=H*dpr}const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);const PL=laPal();
 x.fillStyle=PL.bg;x.fillRect(0,0,W,H);
 const ch=laChannels(),win=laWin,live=run?simNow():simT;if(!laHold)laFroz=live;const t1=laHold?laFroz:live,t0=Math.max(0,t1-win);
 $('laWinV').textContent=fmtSpan(win);const hasP=probes().length>0;
 $('laFoot').innerHTML=hasP?'<b>Showing the pins wired to the logic analyzer part</b> (D0 to D7).':'<b>Pins your program uses are shown for you.</b> Wire the logic analyzer part (D0 to D7) to choose exactly which pins.';
 const narrow=W<640,lw=narrow?Math.max(92,W*.26):Math.min(210,Math.max(140,W*.17)),rw=narrow?0:Math.min(170,Math.max(124,W*.13)),pw=Math.max(40,W-lw-rw),px=t=>lw+(t-t0)/win*pw,HD=24,FT=22,top=HD,bot=H-FT;
 laGeo={lw,pw,t0,win};
 // header
 x.fillStyle=PL.head;x.fillRect(0,0,W,HD);x.fillStyle=PL.sub;x.font='bold 11px Inter,system-ui,sans-serif';x.textBaseline='middle';x.fillText('PIN',12,HD/2);x.fillText('SIGNAL OVER TIME',lw+12,HD/2);if(rw)x.fillText('READING',lw+pw+12,HD/2);
 x.strokeStyle=PL.sep;x.lineWidth=1;x.beginPath();x.moveTo(0,HD-.5);x.lineTo(W,HD-.5);x.moveTo(0,bot+.5);x.lineTo(W,bot+.5);x.stroke();
 if(!ch.length){x.fillStyle=PL.sub;x.font='13px Inter,system-ui,sans-serif';x.textBaseline='alphabetic';const msg=run?'No pins have changed yet: outputs, pulled-up inputs and wired pins appear here as the program uses them.':'Press Run: the pins your program uses appear here. Or add a logic analyzer part and wire D0 to D7 to the pins you want.';
  let y=top+28;for(const ln of (W<700?msg.replace(': ',':\n').split('\n'):[msg]))(x.fillText(ln,12,y),y+=20);laTicks(x,PL,lw,pw,t0,win,bot,W,px);return}
 const rh=Math.max(30,Math.min(76,(bot-top)/ch.length)),chipH=rh>=50?18:0,shown=Math.min(ch.length,Math.floor((bot-top)/rh));
 // grid
 const st=laStep(win,narrow?4:8);x.strokeStyle=PL.grid;x.beginPath();for(let g=Math.ceil(t0/st)*st;g<=t1+1e-12;g+=st){const gx=Math.round(px(g))+.5;x.moveTo(gx,top);x.lineTo(gx,bot)}x.stroke();
 for(let k=0;k<shown;k++){const cx=ch[k],y0=top+k*rh,col=PL.col[k%8],a=cx.ser(),hi=y0+6+chipH+(chipH?4:0),lo=y0+rh-7;
  if(k%2){x.fillStyle=PL.alt;x.fillRect(0,y0,W,rh);x.strokeStyle=PL.grid;x.beginPath();for(let g=Math.ceil(t0/st)*st;g<=t1+1e-12;g+=st){const gx=Math.round(px(g))+.5;x.moveTo(gx,y0);x.lineTo(gx,y0+rh)}x.stroke()}
  x.strokeStyle=PL.sep;x.beginPath();x.moveTo(0,y0+rh-.5);x.lineTo(W,y0+rh-.5);x.moveTo(lw-.5,y0);x.lineTo(lw-.5,y0+rh);if(rw){x.moveTo(lw+pw+.5,y0);x.lineTo(lw+pw+.5,y0+rh)}x.stroke();
  // name and what drives it
  const big=rh>=40,nm=cx.v?cx.name:cx.probe?cx.probe+' · '+(cx.pin||cx.name.slice(3)):cx.pin||cx.name,role=cx.v?'variable':laRole(cx.pin)||(cx.probe?'probe':'');
  x.fillStyle=col;x.beginPath();x.arc(14,y0+(big?rh/2-8:rh/2),4.5,0,7);x.fill();
  x.fillStyle=PL.name;x.font='bold '+(big?14:12)+'px "JetBrains Mono",ui-monospace,monospace';x.textBaseline='middle';x.fillText(laFit(x,nm,lw-32),26,y0+(big?rh/2-8:rh/2));
  if(big&&role){x.fillStyle=PL.sub;x.font='12px Inter,system-ui,sans-serif';x.fillText(laFit(x,role,lw-20),12,y0+rh/2+10)}
  // the wave
  let vmin=0,vmax=1;if(cx.v){vmin=Infinity;vmax=-Infinity;let cur=a.length?a[0][1]:0;for(const e of a){if(e[0]<=t0){cur=e[1];continue}if(e[0]>t1)break;vmin=Math.min(vmin,e[1]);vmax=Math.max(vmax,e[1])}vmin=Math.min(vmin,cur);vmax=Math.max(vmax,cur);if(vmax===vmin){vmax+=1;vmin-=1}}
  const yv=cx.v?(v=>lo-(lo-hi)*((v-vmin)/(vmax-vmin))):(v=>v>=100?lo-(lo-hi)*((v-100)/4095):v==1?hi:v==0?lo:(hi+lo)/2);let cv0=a.length?a[0][1]:3;for(const e of a){if(e[0]<=t0)cv0=e[1];else break}
  const seg=[];let sx=lw,lvl=cv0;for(const e of a){if(e[0]<=t0)continue;if(e[0]>t1)break;const ex=px(e[0]);seg.push([sx,ex,lvl]);sx=ex;lvl=e[1]}seg.push([sx,lw+pw,lvl]);
  x.save();x.beginPath();x.rect(lw,y0,pw,rh);x.clip();
  if(!cx.v){x.fillStyle=col;x.globalAlpha=.14;for(const g of seg)if(g[2]==1&&g[1]>g[0])x.fillRect(g[0],hi,Math.max(1,g[1]-g[0]),lo-hi);x.globalAlpha=1}
  x.lineWidth=2;x.lineJoin='round';let prevY=null;
  for(const g of seg){const hz=g[2]==3&&!cx.v,y=yv(g[2]);x.strokeStyle=hz?PL.hiz:col;x.setLineDash(hz?[4,4]:[]);x.beginPath();if(prevY!=null&&prevY!==y){x.moveTo(g[0],prevY);x.lineTo(g[0],y)}else x.moveTo(g[0],y);x.lineTo(g[1],y);x.stroke();prevY=y}x.setLineDash([]);
  // decoded bytes
  if(chipH&&cx.pin){const cs=laChips(cx.pin,t0,t1),cc=I2CON[cx.pin]?PL.chipI:PL.chip;x.font='600 11px "JetBrains Mono",ui-monospace,monospace';
   for(const e of cs){const a0=Math.max(lw,px(e.t0)),a1=Math.min(lw+pw,px(e.t1)),wd=a1-a0;if(wd<6)continue;x.fillStyle=cc[0];laRound(x,a0,y0+5,wd,chipH,5);x.fill();
    const tw=x.measureText(e.l).width;if(tw<=wd-6){x.fillStyle=cc[1];x.fillText(e.l,a0+(wd-tw)/2,y0+5+chipH/2+.5)}}}
  x.restore();
  // reading
  if(rw){const r=laRead(cx,a,t0,t1);x.fillStyle=PL.big;x.font='bold '+(big?15:12)+'px "JetBrains Mono",ui-monospace,monospace';x.fillText(laFit(x,r.b,rw-20),lw+pw+12,y0+(big?rh/2-8:rh/2));if(big){x.fillStyle=PL.sub;x.font='12px Inter,system-ui,sans-serif';x.fillText(laFit(x,r.s,rw-20),lw+pw+12,y0+rh/2+10)}}}
 if(shown<ch.length){x.fillStyle=PL.sub;x.font='12px Inter,system-ui,sans-serif';x.fillText('+ '+(ch.length-shown)+' more: make the panel taller or use full screen',12,bot-10)}
 laTicks(x,PL,lw,pw,t0,win,bot,W,px);
 // measure: A and B
 if(laMeasOn&&laA!=null){const xa=px(laA),xb=laB!=null?px(laB):null;x.strokeStyle=PL.cur;x.lineWidth=1.5;x.setLineDash([5,5]);x.beginPath();for(const xx of[xa,xb])if(xx!=null&&xx>=lw&&xx<=lw+pw){x.moveTo(xx,top);x.lineTo(xx,bot)}x.stroke();x.setLineDash([]);
  if(laB!=null&&laB!==laA){const dt=Math.abs(laB-laA),txt='A → B: '+fmtSpan(dt)+' = '+fmtF(1/dt);x.font='600 12px "JetBrains Mono",ui-monospace,monospace';const tw=x.measureText(txt).width+16,cx0=Math.max(lw,Math.min(lw+pw-tw,(xa+xb)/2-tw/2));x.fillStyle=PL.cur;laRound(x,cx0,top+6,tw,22,6);x.fill();x.fillStyle='#ffffff';x.fillText(txt,cx0+8,top+17.5)}}
 // pointer: a dashed line and what every row shows there
 if(laMouse!==null&&laMouse>=lw&&laMouse<=lw+pw&&!laDown){const tc=t0+(laMouse-lw)/pw*win;x.strokeStyle=PL.cur;x.lineWidth=1.2;x.setLineDash([4,4]);x.beginPath();x.moveTo(laMouse+.5,top);x.lineTo(laMouse+.5,bot);x.stroke();x.setLineDash([]);
  const lines=['At '+fmtSpan(Math.max(0,tc))];let row=[];ch.slice(0,shown).forEach(cx=>{const a=cx.ser();let v=a.length?a[0][1]:3;for(const e of a){if(e[0]<=tc)v=e[1];else break}
   const lab=(cx.v?cx.name:cx.pin||cx.name)+' '+(cx.v?+(+v).toPrecision(5):v>=100?((v-100)/4095*3.3).toFixed(2)+' V':v==1?'HIGH':v==0?'LOW':'–');row.push(lab);if(row.length==2){lines.push(row.join(' · '));row=[]}});if(row.length)lines.push(row.join(' · '));
  x.font='500 12px "JetBrains Mono",ui-monospace,monospace';const tw=Math.max(...lines.map(l=>x.measureText(l).width))+20,th=lines.length*18+12;let bx=laMouse+12;if(bx+tw>W-4)bx=laMouse-12-tw;bx=Math.max(4,bx);
  x.fillStyle=PL.tip[0];x.strokeStyle=PL.tip[2];laRound(x,bx,top+6,tw,th,8);x.fill();x.stroke();x.fillStyle=PL.tip[1];lines.forEach((l,i)=>x.fillText(l,bx+10,top+6+15+i*18))}}
function laTicks(x,PL,lw,pw,t0,win,bot,W,px){const st=laStep(win,pw<400?4:8);x.fillStyle=PL.tick;x.font='500 11px "JetBrains Mono",ui-monospace,monospace';x.textBaseline='middle';let lastR=-1;
 const dec=st>=1?0:Math.min(6,Math.ceil(-Math.log10(st)-1e-9));
 for(let g=Math.ceil(t0/st)*st;g<=t0+win+1e-12;g+=st){const l=Math.max(0,g).toFixed(dec)+' s',tw=x.measureText(l).width,gx=Math.max(lw,Math.min(lw+pw-tw,px(g)-tw/2));if(gx<=lastR+6)continue;x.fillText(l,gx,bot+11);lastR=gx+tw}}
function laFit(x,t,w){t=String(t);if(x.measureText(t).width<=w)return t;while(t.length>1&&x.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…'}
function laRound(x,X,Y,w,h,r){x.beginPath();x.moveTo(X+r,Y);x.lineTo(X+w-r,Y);x.quadraticCurveTo(X+w,Y,X+w,Y+r);x.lineTo(X+w,Y+h-r);x.quadraticCurveTo(X+w,Y+h,X+w-r,Y+h);x.lineTo(X+r,Y+h);x.quadraticCurveTo(X,Y+h,X,Y+h-r);x.lineTo(X,Y+r);x.quadraticCurveTo(X,Y,X+r,Y);x.closePath()}
const laTAt=ox=>laGeo?Math.max(0,laGeo.t0+(ox-laGeo.lw)/laGeo.pw*laGeo.win):0;
$('la').addEventListener('mousemove',e=>{laMouse=e.offsetX;if(laDown&&laMeasOn)laB=laTAt(e.offsetX);laDraw()});$('la').addEventListener('mouseleave',()=>{laMouse=null;laDraw()});
$('la').addEventListener('pointerdown',e=>{if(!laMeasOn||!laGeo||e.offsetX<laGeo.lw)return;laDown=true;laA=laTAt(e.offsetX);laB=null;try{$('la').setPointerCapture(e.pointerId)}catch(x){}laDraw()});
addEventListener('pointerup',()=>{if(laDown){laDown=false;laDraw()}});
$('la').addEventListener('wheel',e=>{e.preventDefault();laZoom(e.deltaY>0?-1:1)},{passive:false});
// Fit to screen: about four periods of the slowest repeating pin (UART frames and fast PWM then show their edges); 2 s when nothing repeats
function laAutoFit(){const live=run?simNow():simT,t1=laHold?laFroz:live;let per=0;for(const cx of laChannels()){if(cx.v)continue;const a=cx.ser(),m=measureX(a,Math.max(0,t1-2),t1);if(!m)continue;
  const r=[];let pv=null;for(const e of a){if(e[0]<t1-2)continue;const h=e[1]==1?1:e[1]==0?0:null;if(pv===0&&h===1)r.push(e[0]);if(h!==null)pv=h}if(r.length>=2)per=Math.max(per,(r[r.length-1]-r[0])/(r.length-1))}
 laWin=per?LA_WINS.find(v=>v>=per*4)||10:2;laFitted=true;laDraw()}
let laFitted=false;
function laZoom(d){laFitted=true;let i=LA_WINS.findIndex(v=>Math.abs(v-laWin)<v*1e-6);if(i<0)i=LA_WINS.length-3;i=Math.max(0,Math.min(LA_WINS.length-1,i-d));laWin=LA_WINS[i];laDraw()}
function laLive(on){laHold=!on;$('laLive').setAttribute('aria-pressed',String(on));$('laFrz').setAttribute('aria-pressed',String(!on));laDraw()}
$('laLive').onclick=()=>laLive(true);$('laFrz').onclick=()=>laLive(false);
document.querySelectorAll('#p-logic [data-lz]').forEach(b=>b.onclick=()=>laZoom(+b.dataset.lz));
$('laFit').onclick=laAutoFit;
$('laMeas').onclick=()=>{laMeasOn=!laMeasOn;$('laMeas').setAttribute('aria-pressed',String(laMeasOn));if(!laMeasOn){laA=laB=null}$('laTip').textContent=laMeasOn?'Drag across the waves to measure the time between two points.':'Point at a wave to read its time · mouse wheel zooms';laDraw()};
$('laPng').onclick=()=>{const a=document.createElement('a');a.href=$('la').toDataURL('image/png');a.download='logic-analyzer.png';a.click()};
// + Add a pin: a board pin the analyzer does not show yet (an input with no pull, say) starts being recorded
$('laAdd').addEventListener('focus',()=>{const have=new Set(laChannels().map(c=>c.pin));$('laAdd').innerHTML='<option value="">+ Add a pin</option>'+Object.keys(S).filter(n=>!have.has(n)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(n=>`<option value="${n}">${n}</option>`).join('')});
$('laAdd').addEventListener('change',e=>{const n=e.target.value;e.target.value='';if(!n||!S[n])return;const v=run&&M?laLevel(n):null;LA[n]=LA[n]||[];if(v!=null)laRec(n,simNow(),v);else LA[n].push([simNow(),3]);laDraw()});
setInterval(()=>{if(run){const s=simT;$('tm').textContent=String(s/60|0).padStart(2,'0')+':'+(s%60).toFixed(3).padStart(6,'0');$('stRun').textContent=DBG.on&&DBG.paused?'Paused (debug)':(DBG.on?'Debug · ':'Running · ')+Math.round(spd*100)+'% · '+Math.round(M.sysclk()/1e6)+' MHz';regsDraw();dmaDraw();laDraw();scDraw();i2cMonDraw();audioUpdate();if(parts.some(p=>DEVDRAW[p.type]))rdraw()}else{audioUpdate()}},120);

$('laVar').addEventListener('keydown',e=>{if(e.key!=='Enter'||!e.target.value.trim())return;try{laVarAdd(e.target.value.trim());dxCmdLog('LA '+e.target.value.trim());e.target.value=''}catch(x){log('Logic Analyzer: '+x.message)}});
