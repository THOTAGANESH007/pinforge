// ===== Oscilloscopes: a digital storage oscilloscope (DSO, 4 channels, measurements, cursors) and an analog-style CRO (2 channels, phosphor, X-Y) =====
// One engine, two front panels. Each channel probes a net; its voltage is recorded as a step series at the exact simulated time of every GPIO / device event
// (scSample, called wherever the logic analyzer is sampled and from the sensors' event queue). PWM, UART and I2C pins reuse the logic analyzer's synthesized
// waveforms (LA). Rendering draws min / max per pixel column, so a 12 us pulse is visible at 1 ms/div. Trigger: edge, level, auto / normal / single.
const SC_COL=['#ffd84a','#4de1ff','#ff6bd6','#7dff7a'],SC_TD=[1e-6,2e-6,5e-6,1e-5,2e-5,5e-5,1e-4,2e-4,5e-4,1e-3,2e-3,5e-3,1e-2,2e-2,5e-2,.1,.2,.5,1,2],SC_VD=[.01,.02,.05,.1,.2,.5,1,2,5,10];
let SC={},SCALIAS={},SCC={},SCS={},scLast=0;
const scParts=()=>parts.filter(p=>p.type=='dso'||p.type=='cro'),scN=p=>p.type=='dso'?4:2;
const scWired=(p,k)=>wires.some(w=>w[0]==p.id+':CH'+(k+1)||w[1]==p.id+':CH'+(k+1));
const scKey=(p,k)=>p.id+':CH'+(k+1);
const scFmtT=s=>{const a=Math.abs(s);return a>=1?+s.toFixed(3)+' s':a>=1e-3?+(s*1e3).toFixed(3)+' ms':a>=1e-6?+(s*1e6).toFixed(3)+' µs':+(s*1e9).toFixed(1)+' ns'};
const scFmtV=v=>{const a=Math.abs(v);return a>=1?+v.toFixed(2)+' V':+(v*1e3).toFixed(0)+' mV'};
const scFmtF=f=>f>=1e6?+(f/1e6).toFixed(3)+' MHz':f>=1e3?+(f/1e3).toFixed(3)+' kHz':+f.toFixed(2)+' Hz';
// ---- voltage of a probed net: 0 when pulled low, the rail / driver supply when high, a count-based voltage for analog sources, null when floating
function scDriverV(f,r,nd){for(const q of parts){const d=I2CD[q.type];if(!d||!d.drive||!D[q.type])continue;for(const pin of Object.keys(D[q.type].pins)){if(f(q.id+':'+pin)!==r)continue;if(d.drive(q,devOf(q),pin,simNow())===1){const pw=devPower(q);return pw.v||3.3}}}return 0}
function scVolt(f,key,nd){const r=f(key),o=sense(f,key);
 if(o.lo)return 0;
 // the true voltage of the net (a pot on 5 V, a 5 V sensor output, a 0-10 V converter, a supply): sense() gives analog sources as ADC counts,
 // which stop at 3.3 V, so a 5 V or 10 V signal would look cut off at 3.3 V on the screen (g7volt: plantio.js, netVolt: motors.js)
 if(o.an!=null||o.hi){const v=g7volt(key);if(v!=null&&Number.isFinite(v))return v}
 if(o.an!=null)return o.an/4095*3.3;
 if(o.hi){const v=railV(f,key);return v>0?v:(scDriverV(f,r,nd)||3.3)}
 for(const m of netMembers(f).get(r)||[]){if(!m.startsWith(BID+':'))continue;const q=S[base(m.slice(BID.length+1))];if(q&&q.m=='INPUT_PULLUP')return 3.3;if(q&&q.pd)return 0}
 return NaN}
function scRec(key,t,v){const s=SC[key]||(SC[key]={t:[],v:[]}),n=s.t.length;if(n){const a=s.v[n-1];if((Number.isNaN(a)&&Number.isNaN(v))||Math.abs(a-v)<5e-4)return;if(t<s.t[n-1])t=s.t[n-1]}
 s.t.push(t);s.v.push(v);if(s.t.length>120000){s.t.splice(0,40000);s.v.splice(0,40000)}}
// a probe on a pin whose waveform the UI synthesizes (PWM, UART TX, I2C) reads the logic analyzer's series: which pin that is can only be known once the peripheral is active
function scAlias(p,k){const f=netf(true),r=f(scKey(p,k));for(const m of netMembers(f).get(r)||[]){if(!m.startsWith(BID+':'))continue;const l=base(m.slice(BID.length+1));if(PWMON[l]||UARTON[l]||I2CON[l]||SPION[l])return l}return null}
function scSample(){const ps=scParts();if(!ps.length||(!run&&!M))return;const t=simNow(),f=netf(),nd=nodes();
 for(const p of ps)for(let k=0;k<scN(p);k++){if(!scWired(p,k))continue;const key=scKey(p,k),alias=scAlias(p,k);
  if(alias){SCALIAS[key]=alias;continue}SCALIAS[key]=null;
  if(!netHasGnd(f,p.id+':GND')){scRec(key,t,NaN);continue}
  scRec(key,t,scVolt(f,key,nd))}}
function scSer(p,k){const key=scKey(p,k);let a=SCALIAS[key];if(!a&&scWired(p,k)){a=scAlias(p,k);if(a)SCALIAS[key]=a}
 if(a){const la=LA[a]||[],c=SCC[key];if(c&&c.n===la.length&&c.a===a)return c;const hi=3.3,t=[],v=[];
  const idle=UTX.includes(a)||I2CON[a];   // UART TX and I2C lines idle high: the analyzer's initial "floating" marker is the idle level
  if(idle&&la.length&&la[0][1]===0){t.push(la[0][0]-1);v.push(hi)}
  for(const e of la){t.push(e[0]);v.push(e[1]===1?hi:e[1]===0?0:idle?hi:NaN)}return SCC[key]={n:la.length,a,t,v}}
 return SC[key]||(SC[key]={t:[],v:[]})}
const scIdx=(T,t)=>{let lo=0,hi=T.length-1,r=-1;while(lo<=hi){const m=(lo+hi)>>1;if(T[m]<=t){r=m;lo=m+1}else hi=m-1}return r};
// piecewise-constant segments [ta, tb, v] of a series inside a window
function scSegs(s,t0,t1){const T=s.t,V=s.v,o=[];if(!T.length)return o;const i=scIdx(T,t0);let tc=t0,vc=i<0?V[0]:V[i];
 for(let j=i+1;j<T.length&&T[j]<t1;j++){if(T[j]>tc)o.push([tc,T[j],vc]);tc=T[j];vc=V[j]}if(t1>tc)o.push([tc,t1,vc]);return o}
// measurements over a window
function scMeasure(p,k,win){const segs=scSegs(scSer(p,k),win.t0,win.t1).filter(s=>!Number.isNaN(s[2]));if(!segs.length)return null;
 let vmax=-1e9,vmin=1e9,sum=0,sq=0,dur=0;for(const[a,b,v]of segs){vmax=Math.max(vmax,v);vmin=Math.min(vmin,v);sum+=v*(b-a);sq+=v*v*(b-a);dur+=b-a}
 const m={vmax,vmin,vpp:vmax-vmin,vavg:sum/dur,vrms:Math.sqrt(sq/dur),freq:null,period:null,duty:null},mid=(vmax+vmin)/2;
 if(m.vpp>0.02){const rise=[];for(let i=1;i<segs.length;i++)if(segs[i-1][2]<mid&&segs[i][2]>=mid)rise.push(segs[i][0]);
  if(rise.length>=2){m.period=(rise[rise.length-1]-rise[0])/(rise.length-1);m.freq=1/m.period;let hi=0;for(const[a,b,v]of segs){const lo=Math.max(a,rise[0]),up=Math.min(b,rise[rise.length-1]);if(up>lo&&v>=mid)hi+=up-lo}m.duty=hi/(rise[rise.length-1]-rise[0])*100}}
 return m}
// pulse edges of a channel (for tests and cursors): [[t, v], ...]
const scEdges=(p,k)=>{const s=scSer(p,k);return s.t.map((t,i)=>[t,s.v[i]])};
// ---- trigger / frame
function scState(p){return SCS[p.id]||(SCS[p.id]={hold:false,win:null,trig:false})}
function scFrame(p){const st=scState(p);if(st.hold&&st.win)return st.win;
 const tdiv=sv(p,'tdiv',1e-3),W=10*tdiv,now=simNow(),k=Math.max(0,Math.min(scN(p)-1,sv(p,'tsrc',1)-1)),a=p.attrs||{},mode=a.tmode||'auto',s=scSer(p,k),lev=sv(p,'tlev',1.5),rise=(a.tslope||'rise')!='fall',off=.5*W+sv(p,'hpos',0)*tdiv;
 // Like a real scope: edges that cross the level trigger a sweep, then a hold-off of one sweep length ignores further edges; the newest complete sweep is shown.
 let ttr=null;
 if(s.t.length&&scWired(p,k)){const tmin=Math.max(st.armT||0,now-Math.max(40*W+1,3));let last=-1e9;
  for(let i=Math.max(1,scIdx(s.t,tmin)+1);i<s.t.length;i++){const t=s.t[i];if(t<tmin)continue;const x=s.v[i-1],y=s.v[i];
   if(Number.isNaN(x)||Number.isNaN(y)||!(rise?(x<lev&&y>=lev):(x>=lev&&y<lev)))continue;
   if(t<last+W)continue;last=t;if(t-off+W>now)break;ttr=t}}
 if(ttr!=null){st.win={t0:ttr-off,t1:ttr-off+W,ttr};st.trig=true;if(mode=='single'){st.hold=true;st.armT=0}}
 else{st.trig=false;if(mode=='auto'||!st.win)st.win={t0:now-W,t1:now,ttr:null}}
 return st.win}
// ---- autoset: vertical scale and position per active channel, time base for ~3 periods of the first active channel
function scAutoset(p){const n=scN(p),act=[];for(let k=0;k<n;k++)if(scWired(p,k)&&(p.attrs['e'+(k+1)]!='0'))act.push(k);if(!act.length)return;
 const now=simNow(),w={t0:Math.max(0,now-.3),t1:now},A=p.attrs;let per=null;
 act.forEach((k,i)=>{const m=scMeasure(p,k,w),band=8/act.length,vpp=m?Math.max(m.vpp,0.05):3.3;let vd=SC_VD[SC_VD.length-1];for(const c of SC_VD)if(vpp<=c*band*.8){vd=c;break}
  A['v'+(k+1)]=String(vd);A['p'+(k+1)]=String(+(4-band*(i+.5)-(m?m.vmin/vd:0)).toFixed(2));if(per==null&&m&&m.period)per=m.period});
 if(per){let td=SC_TD[SC_TD.length-1];for(const c of SC_TD)if(c*10>=per*3){td=c;break}A.tdiv=String(td)}
 const k0=act[0],m0=scMeasure(p,k0,w);A.tsrc=String(k0+1);if(m0){A.tlev=String(+((m0.vmax+m0.vmin)/2).toFixed(2));A.tslope='rise'}A.tmode='auto';scState(p).hold=false}
// ---- drawing (x = a CanvasRenderingContext2D, or anything that has the same calls)
// The DSO screen follows the user's design (22 Dec 2026): a big dark screen, a chip with the scale in plain words ("Each square: 1 ms across · 2 V up"),
// the state ("Live · steady", "Frozen", "Waiting for the trigger"), the time under each square, Measure as two cursors A and B with the time between them,
// and the voltages under the pointer. Each channel's readings are on its card beside the screen (scCardInfo). The CRO keeps its analog front panel.
let scHover=null,scGeo=null;
const SG_EYE='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',SG_EYEX='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 4.4-1"/></svg>';
let scMx=null;const scChipW=t=>{const m=scMx&&scMx.measureText(t);return Math.max(t.length*6.6,m&&m.width||0)+14};   // chips use an 11 px monospace font: about 6.6 px a letter
function scChip(x,X,Y,t,bg,fg){scMx=x.measureText?x:null;const w=scChipW(t);x.fillStyle=bg;if(x.beginPath){x.beginPath();if(x.roundRect)x.roundRect(X,Y,w,20,5);else x.rect(X,Y,w,20);x.fill()}x.fillStyle=fg;x.fillText(t,X+7,Y+14);return w}
function scRender(x,W,H,p){const cro=p.type=='cro',n=scN(p),a=p.attrs||{},fr=scFrame(p),tdiv=sv(p,'tdiv',1e-3),Wt=10*tdiv,t0=fr.t0,st=scState(p);
 const act=[];for(let k=0;k<n;k++)if(scWired(p,k)&&a['e'+(k+1)]!='0')act.push(k);const nAct=act.length;
 const curOn=!cro&&a.cur=='1',vcur=!cro&&a.vcur=='1',pad=cro?20:8,sw=W-2*pad,lines=cro?2:0,below=cro?16+14*(lines-1)+6:24,sh=cro?Math.min(H-pad-below,sw*.8):H-pad-below,L=pad,T=pad,dw=sw/10,dh=sh/8,cy=T+sh/2;
 scGeo={L,T,sw,sh,dw,dh,cy,t0,Wt,W,H};
 x.fillStyle=cro?'#1b1f17':'#0b0e13';x.fillRect(0,0,W,H);
 if(cro){x.fillStyle='#0a0d08';x.fillRect(L-10,T-10,sw+20,sh+20)}
 const scrn=cro?'#031a0b':'#050709';
 if(cro&&a.persist!='0'){x.fillStyle='rgba(3,26,11,.42)';x.fillRect(L,T,sw,sh)}else{x.fillStyle=scrn;x.fillRect(L,T,sw,sh)}
 x.save();x.beginPath();x.rect(L,T,sw,sh);x.clip();
 // graticule
 x.lineWidth=1;x.strokeStyle=cro?'rgba(80,200,120,.28)':'rgba(120,140,170,.22)';x.beginPath();
 for(let i=0;i<=10;i++){x.moveTo(L+i*dw,T);x.lineTo(L+i*dw,T+sh)}for(let j=0;j<=8;j++){x.moveTo(L,T+j*dh);x.lineTo(L+sw,T+j*dh)}x.stroke();
 x.strokeStyle=cro?'rgba(110,255,150,.5)':'rgba(170,190,220,.42)';x.beginPath();x.moveTo(L+5*dw,T);x.lineTo(L+5*dw,T+sh);x.moveTo(L,cy);x.lineTo(L+sw,cy);x.stroke();
 x.beginPath();for(let i=0;i<50;i++){const px=L+i*dw/5;x.moveTo(px,cy-3);x.lineTo(px,cy+3)}for(let j=0;j<40;j++){const py=T+j*dh/5;x.moveTo(L+5*dw-3,py);x.lineTo(L+5*dw+3,py)}x.stroke();
 // traces
 const vOf=(k)=>sv(p,'v'+(k+1),1),pos=k=>sv(p,'p'+(k+1),0),yOf=(k,v,dc)=>cy-((v-dc)/vOf(k)+pos(k))*dh,cp=a.xy=='1'&&cro;
 const dcOf=(k,s)=>{const c=a['c'+(k+1)]||'DC';if(c=='DC')return 0;const m=scMeasure(p,k,{t0,t1:t0+Wt});return c=='GND'?null:(m?m.vavg:0)};
 if(cp&&act.length>=2){const s0=scSer(p,0),s1=scSer(p,1);x.strokeStyle='#6dff8a';x.lineWidth=1.6;x.shadowColor='#6dff8a';x.shadowBlur=8;x.beginPath();
  for(let i=0;i<=800;i++){const t=t0+Wt*i/800,v0=scVoltAt(s0,t),v1=scVoltAt(s1,t);const px=L+sw/2+(v0/vOf(0)+pos(0))*dw*1,py=cy-(v1/vOf(1)+pos(1))*dh;if(i)x.lineTo(px,py);else x.moveTo(px,py)}x.stroke();x.shadowBlur=0}
 else act.forEach(k=>{const s=scSer(p,k),col=cro?'#6dff8a':SC_COL[k],dc=dcOf(k,s),gnd=dc===null;
  x.strokeStyle=col;x.lineWidth=cro?1.7:2;if(cro){x.shadowColor=col;x.shadowBlur=7}x.beginPath();let first=true;const ym=v=>gnd?cy-pos(k)*dh:yOf(k,Number.isNaN(v)?0:v,dc||0);
  for(let c=0;c<=sw;c++){const ta=t0+Wt*c/sw,tb=t0+Wt*(c+1)/sw,i=scIdx(s.t,ta);let v0=i<0?(s.v[0]??0):s.v[i],lo=v0,hi=v0,vl=v0;
   for(let j=i+1;j<s.t.length&&s.t[j]<tb;j++){const v=s.v[j];if(!Number.isNaN(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}vl=v}
   if(first){x.moveTo(L+c,ym(v0));first=false}else x.lineTo(L+c,ym(v0));if(hi!==lo||vl!==v0){x.lineTo(L+c,ym(lo));x.lineTo(L+c,ym(hi));x.lineTo(L+c,ym(vl))}}
  x.stroke();x.shadowBlur=0});
 // trigger level
 const tk=Math.max(0,Math.min(n-1,sv(p,'tsrc',1)-1));if(act.includes(tk)&&!cp){const ty=yOf(tk,sv(p,'tlev',1.5),0);x.strokeStyle=cro?'rgba(110,255,150,.7)':'rgba(255,216,74,.45)';x.setLineDash&&x.setLineDash([5,5]);x.beginPath();x.moveTo(L,ty);x.lineTo(L+sw,ty);x.stroke();x.setLineDash&&x.setLineDash([])}
 // Measure: time cursors A and B (and the voltage cursors, from More settings)
 if(curOn||vcur){x.strokeStyle='#93c5fd';x.lineWidth=1.5;x.setLineDash&&x.setLineDash([6,5]);x.beginPath();if(curOn)for(const c of['x1','x2']){const px=L+(5+sv(p,c,0))*dw;x.moveTo(px,T);x.lineTo(px,T+sh)}if(vcur)for(const c of['y1','y2']){const py=cy-sv(p,c,0)*dh;x.moveTo(L,py);x.lineTo(L+sw,py)}x.stroke();x.setLineDash&&x.setLineDash([])}
 x.restore();
 // channel markers at the left edge, trigger marker on top
 x.font='bold 10px monospace';x.textBaseline='middle';
 act.forEach(k=>{if(cp)return;const col=cro?'#6dff8a':SC_COL[k],py=Math.max(T+6,Math.min(T+sh-6,cy-pos(k)*dh));x.fillStyle=col;x.beginPath();x.moveTo(L-1,py-5);x.lineTo(L-9,py);x.lineTo(L-1,py+5);x.fill();x.fillStyle='#000';x.fillText(String(k+1),L-8,py)});
 if(st.win&&st.win.ttr!=null){const px=L+(st.win.ttr-t0)/Wt*sw;x.fillStyle=cro?'#6dff8a':'#ffd84a';x.beginPath();x.moveTo(px-6,T);x.lineTo(px+6,T);x.lineTo(px,T+8);x.fill()}
 x.textBaseline='alphabetic';
 if(cro){x.font='11px monospace';const by=T+sh+16;x.fillStyle='#7be39a';x.fillText('TIME/DIV '+scFmtT(tdiv)+(cp?'   X-Y':'   TRIG '+(a.tslope=='fall'?'−':'+')+' CH'+(tk+1)+(st.trig?' LOCK':' FREE')),L,by);act.forEach(k=>x.fillText('CH'+(k+1)+' '+scFmtV(vOf(k))+'/div '+(a['c'+(k+1)]||'DC'),L+(k?sw/2:0),by+14))}
 else{
  // chips on the screen: the scale in plain words, the state, the A-B measurement
  x.font='600 11px "JetBrains Mono",ui-monospace,monospace';scMx=x.measureText?x:null;const vds=[...new Set(act.map(k=>vOf(k)))],narrow=sw<520;
  const scale='Each square: '+scFmtT(tdiv)+' across'+(vds.length==1?' · '+scFmtV(vds[0])+' up':'');const w1=scChip(x,L+8,T+8,scale,'rgba(30,38,50,.92)','#e8eef6');
  const stt=st.hold?'Frozen':st.trig?'Live · steady':a.tmode=='single'?'Waiting for one trigger':a.tmode=='normal'?'Waiting for the trigger':'Live · free running';
  const sx=narrow?L+8:L+sw-8-scChipW(stt),sy=narrow?T+32:T+8;scChip(x,sx,sy,stt,st.hold?'#7f1d1d':st.trig?'#14532d':'#3f3a12',st.hold?'#fecaca':st.trig?'#bbf7d0':'#fde68a');
  let cyy=narrow?T+56:T+32;
  if(curOn){const dt=Math.abs(sv(p,'x2',0)-sv(p,'x1',0))*tdiv,t='A → B: '+scFmtT(dt)+(dt?' = '+scFmtF(1/dt):'');const cw=scChipW(t),cx0=Math.max(L+8,Math.min(L+sw-8-cw,narrow?L+8:L+sw/2-cw/2));scChip(x,cx0,narrow?cyy:T+8+(cx0<L+8+w1+8&&!narrow?24:0),t,'#1e3a8a','#ffffff');if(narrow)cyy+=24}
  if(vcur){const dv=Math.abs(sv(p,'y1',0)-sv(p,'y2',0))*vOf(act[0]||0),t='V1 → V2: '+scFmtV(dv);scChip(x,L+8,cyy,t,'#1e3a8a','#ffffff');cyy+=24}
  // the time under each square
  x.font='500 11px "JetBrains Mono",ui-monospace,monospace';x.fillStyle='#9fb0c7';let lastR=-1;const step=sw<420?2:1;
  for(let i=0;i<=10;i+=step){const l=i?scFmtT(i*tdiv):'0',w=l.length*6.6,gx=Math.max(0,Math.min(W-w,L+i*dw-w/2));if(gx<=lastR+4)continue;x.fillText(l,gx,T+sh+16);lastR=gx+w}
  // the pointer: what each channel shows there
  if(scHover&&scHover.x>=L&&scHover.x<=L+sw&&scHover.y>=T&&scHover.y<=T+sh&&act.length){const t=t0+(scHover.x-L)/sw*Wt,ls=['At '+scFmtT(t-t0)];let row=[];act.forEach(k=>{row.push('CH'+(k+1)+' '+scFmtV(scVoltAt(scSer(p,k),t)));if(row.length==2){ls.push(row.join(' · '));row=[]}});if(row.length)ls.push(row.join(' · '));
   x.font='500 12px "JetBrains Mono",ui-monospace,monospace';const bw=Math.max(...ls.map(l=>l.length*7.2))+20,bh=ls.length*17+12,bx=Math.max(L+4,L+sw-bw-8),byy=T+sh-bh-8;
   x.strokeStyle='rgba(147,197,253,.6)';x.lineWidth=1;x.setLineDash&&x.setLineDash([3,3]);x.beginPath();x.moveTo(scHover.x+.5,T);x.lineTo(scHover.x+.5,T+sh);x.stroke();x.setLineDash&&x.setLineDash([]);
   x.fillStyle='rgba(255,255,255,.94)';x.fillRect(bx,byy,bw,bh);x.fillStyle='#10201a';ls.forEach((l,i)=>x.fillText(l,bx+10,byy+18+i*17))}}
 const miss=[];for(let k=0;k<n;k++)if(scWired(p,k)&&!netHasGnd(netf(),p.id+':GND'))miss.push(k);
 if(miss.length){x.fillStyle='#ff8a7a';x.font='11px monospace';const msg='probe GND is not connected to the circuit ground: connect the GND pin';x.fillText(sw<msg.length*6.6+20?'probe GND is not connected':msg,L+8,cro?T+16:T+sh-10)}
 if(!nAct&&!cro){x.fillStyle='#9fb0c7';x.font='13px Inter,system-ui,sans-serif';x.fillText(n&&[...Array(n).keys()].some(k=>scWired(p,k))?'All channels are switched off: switch one on on its card.':'Wire a probe (CH1 to CH'+n+') to a signal and GND to the circuit ground.',L+12,cy)}}
function scVoltAt(s,t){const i=scIdx(s.t,t);const v=i<0?s.v[0]:s.v[i];return Number.isNaN(v)||v===undefined?0:v}
// ---- the Oscilloscope screen in the bottom panel (Signals ▾ > Oscilloscope): toolbar, a card per channel, the screen, the trigger as a sentence
let scSel=null;
const scCur=()=>{const ps=scParts();return ps.find(q=>q.id==scSel)||(sel&&sel.k=='p'&&ps.find(q=>q.id==sel.id))||ps[0]};
const scOpts=(list,cur,fmt)=>list.map(v=>`<option value="${v}"${Math.abs(v-cur)<=Math.abs(v)*1e-9?' selected':''}>${fmt(v)}</option>`).join('');
const scSelO=(list,cur)=>list.map(([v,l])=>`<option value="${v}"${v==cur?' selected':''}>${l}</option>`).join('');
// More settings: everything the cards and the toolbar do not show
function scCtl(p){const a=p.attrs,n=scN(p),cro=p.type=='cro';let h='';
 const g=(t,b)=>`<div class="scg"><b>${t}</b>${b}</div>`,row=(l,c)=>`<label>${l}${c}</label>`,sl=(k,mn,mx,s)=>`<input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${s}" value="${sv(p,k,0)}">`;
 h+=g('Screen','<button data-b="clear" class="tb">Clear the screen</button>');
 h+=g('Horizontal',row(cro?'TIME/DIV':'Time/div',`<select data-k="tdiv">${scOpts(SC_TD,sv(p,'tdiv',1e-3),scFmtT)}</select>`)+row('Position',sl('hpos',-5,5,.1))+(cro?row('X-Y',`<input type="checkbox" data-c="xy"${a.xy=='1'?' checked':''}>`)+row('Persistence',`<input type="checkbox" data-c="persist"${a.persist!='0'?' checked':''}>`):''));
 h+=g('Trigger',row('Source',`<select data-k="tsrc">${scSelO([...Array(n).keys()].map(k=>[k+1,'CH'+(k+1)]),sv(p,'tsrc',1))}</select>`)+row('Slope',`<select data-k="tslope">${scSelO([['rise','rising'],['fall','falling']],a.tslope||'rise')}</select>`)+row('Mode',`<select data-k="tmode">${scSelO([['auto','Auto'],['normal','Normal'],['single','Single']],a.tmode||'auto')}</select>`)+row('Level',sl('tlev',-12,12,.05)));
 for(let k=0;k<n;k++){const c=cro?'#6dff8a':SC_COL[k];h+=g(`<span style="color:${c}">CH${k+1}</span>`,row('On',`<input type="checkbox" data-c="e${k+1}"${a['e'+(k+1)]!='0'?' checked':''}>`)+row(cro?'VOLTS/DIV':'V/div',`<select data-k="v${k+1}">${scOpts(SC_VD,sv(p,'v'+(k+1),1),scFmtV)}</select>`)+row('Position',sl('p'+(k+1),-6,6,.1))+row('Coupling',`<select data-k="c${k+1}">${scSelO([['DC','DC'],['AC','AC'],['GND','GND']],a['c'+(k+1)]||'DC')}</select>`))}
 if(!cro)h+=g('Cursors',row('A and B (Measure)',`<input type="checkbox" data-c="cur"${a.cur=='1'?' checked':''}>`)+row('A',sl('x1',-5,5,.05))+row('B',sl('x2',-5,5,.05))+row('Voltage cursors',`<input type="checkbox" data-c="vcur"${a.vcur=='1'?' checked':''}>`)+row('V1',sl('y1',-4,4,.05))+row('V2',sl('y2',-4,4,.05)));
 return h}
// where a probe is: the board pin on its net (and what drives it), else the part pin
function scWhere1(p,k){const key=scKey(p,k),f=netf(),r=f(key);let pin=null,other=null;for(const m of nodes()){if(m==key||f(m)!=r)continue;if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));if(!['GND','3V3','5V'].includes(l)){pin=l;break}other=other||l}else if(!m.startsWith(p.id+':'))other=other||m.replace(':',' ')}
 return pin?{pin,role:laRole(pin)}:{pin:other||'a wire',role:''}}
// a channel card's readings (also used by the tests)
function scCardInfo(p,k){const fr=scFrame(p),m=scMeasure(p,k,{t0:fr.t0,t1:fr.t0+10*sv(p,'tdiv',1e-3)});if(!m)return{big:'–',small:'no signal yet'};
 const fv=v=>Math.abs(v)<.005?'0 V':scFmtV(v),rng=fv(m.vmin)+' to '+fv(m.vmax),pin=scWhere1(p,k).pin,u=LADEC[pin];
 if(u&&u.length&&UARTON[pin]){const e=u[u.length-1];return{big:Math.round(1/e[3])+' baud',small:'last byte '+laChar(e[2])+' · '+rng}}
 if(m.freq)return{big:m.freq>=999.5e3?(m.freq/1e6).toFixed(3)+' MHz':m.freq>=999.5?(m.freq/1e3).toFixed(3)+' kHz':m.freq.toFixed(2)+' Hz',small:(m.duty!=null?'high '+Math.round(m.duty)+' % of the time · ':'')+rng};
 return{big:fv(m.vavg),small:m.vpp<0.05?'steady level':rng}}
function scCards(p){const n=scN(p),a=p.attrs,cro=p.type=='cro';let h='';
 for(let k=0;k<n;k++){const w=scWired(p,k),on=a['e'+(k+1)]!='0',c=cro?'#6dff8a':SC_COL[k];
  if(!w){h+=`<div class="scc off"><div class="hd"><span class="sw" style="background:${c}"></span><b>CH${k+1}</b><span>not wired: wire its probe to a pin</span></div></div>`;continue}
  const wh=scWhere1(p,k);
  h+=`<div class="scc${on?'':' off'}" data-ch="${k}"><div class="hd"><span class="sw" style="background:${c}"></span><b>CH${k+1}</b><span>on <b class="mono">${wh.pin}</b>${wh.role?' · '+wh.role:''}</span><button type="button" class="eye" data-cb="e" data-ch="${k}" aria-pressed="${on}" aria-label="${on?'Hide':'Show'} CH${k+1}" title="${on?'Hide':'Show'} this channel">${on?SG_EYE:SG_EYEX}</button></div>`
   +`<div class="row"><span class="big" data-v="big">–</span><span class="scl" title="Volts per square for CH${k+1}"><button type="button" data-cb="v" data-d="1" data-ch="${k}" aria-label="CH${k+1}: more volts per square">−</button><b data-v="vd">${scFmtV(sv(p,'v'+(k+1),1))}</b><button type="button" data-cb="v" data-d="-1" data-ch="${k}" aria-label="CH${k+1}: fewer volts per square">+</button></span></div><span class="sm" data-v="small"></span></div>`}
 return h}
function scFoot(p){const n=scN(p),a=p.attrs,opts=[...Array(n).keys()].filter(k=>scWired(p,k)).map(k=>[k+1,'CH'+(k+1)+' ('+scWhere1(p,k).pin+')']);
 return `<b>Keep the picture still:</b> start each sweep when <select data-k="tsrc" aria-label="Trigger channel">${scSelO(opts.length?opts:[[1,'CH1']],sv(p,'tsrc',1))}</select> goes <select data-k="tslope" aria-label="Trigger direction">${scSelO([['rise','up'],['fall','down']],a.tslope||'rise')}</select> past <input data-k="tlev" type="number" step="0.05" value="${sv(p,'tlev',1.5)}" aria-label="Trigger level in volts"> V<span class="sp"></span><span class="sgtip" id="scTip">${a.cur=='1'?'Drag on the screen to place A and B.':'Point at the screen to read the volts · mouse wheel zooms'}</span>`}
function scDraw(force){if(dockT!='scope'||$('dock').classList.contains('min'))return;const now=performance.now();if(!force&&now-scLast<45)return;scLast=now;
 const p=scCur(),c=$('scope'),box=$('scBody'),cur=$('scCtl');if(!c)return;
 const sig=p?p.id+p.type+[...Array(scN(p)).keys()].map(k=>(scWired(p,k)?1:0)+(p.attrs['e'+(k+1)]!='0'?'e':'')+sv(p,'v'+(k+1),1)).join()+wires.length:'';
 if(cur.dataset.sig!==sig){cur.dataset.sig=sig;cur.innerHTML=p?scCtl(p):'';$('scCards').innerHTML=p?scCards(p):'';$('scFoot').innerHTML=p?scFoot(p):'';
  $('scName').textContent=p?(p.type=='dso'?'Oscilloscope · ':'CRO · ')+p.id:'Oscilloscope'}
 if(p){const st=scState(p);$('scTd').textContent=scFmtT(sv(p,'tdiv',1e-3));$('scLive').setAttribute('aria-pressed',String(!st.hold));$('scFrz').setAttribute('aria-pressed',String(!!st.hold));
  const mb=$('p-scope').querySelector('[data-b=meas]');mb.setAttribute('aria-pressed',String(p.attrs.cur=='1'));mb.hidden=p.type=='cro';
  $('scCards').querySelectorAll('.scc[data-ch]').forEach(el=>{const k=+el.dataset.ch,i=scCardInfo(p,k);el.querySelector('[data-v=big]').textContent=i.big;el.querySelector('[data-v=small]').textContent=i.small})}
 if(!p){const x=c.getContext&&c.getContext('2d');if(x){c.width=c.clientWidth||400;c.height=c.clientHeight||200;x.fillStyle='#0b0e13';x.fillRect(0,0,c.width,c.height);x.fillStyle='#9fb0c7';x.font='13px sans-serif';x.fillText('Add an oscilloscope (DSO or CRO) with + Add a part, wire a probe to a signal and its GND pin to ground.',16,30)}return}
 const W=box.clientWidth||c.clientWidth||600,H=Math.max(200,box.clientHeight||320),dpr=devicePixelRatio||1,x=c.getContext&&c.getContext('2d');if(!x)return;
 if(c.width!=W*dpr||c.height!=H*dpr){c.width=W*dpr;c.height=H*dpr;c.style.width=W+'px';c.style.height=H+'px'}
 x.setTransform(dpr,0,0,dpr,0,0);scRender(x,W,H,p)}
const scSet=(p,k,v)=>{p.attrs[k]=String(v);$('scCtl').dataset.sig='';scDraw(true)};
$('p-scope').addEventListener('input',e=>{const p=scCur(),g=e.target;if(!p||!g.dataset.k)return;if(g.type=='number'&&!Number.isFinite(+g.value))return;p.attrs[g.dataset.k]=g.value;if(g.type!='number')scDraw(true)});
$('p-scope').addEventListener('change',e=>{const p=scCur(),g=e.target;if(!p)return;if(g.dataset.c){p.attrs[g.dataset.c]=g.checked?'1':'0';$('scCtl').dataset.sig='';scDraw(true)}else if(g.dataset.k){p.attrs[g.dataset.k]=g.value;if(g.dataset.k=='tmode')scState(p).hold=false;$('scCtl').dataset.sig='';scDraw(true)}});
$('p-scope').addEventListener('click',e=>{const p=scCur();if(!p)return;const st=scState(p),cb=e.target.closest('[data-cb]');
 if(cb){const k=+cb.dataset.ch,d=+cb.dataset.d||0;if(cb.dataset.cb=='e')scSet(p,'e'+(k+1),p.attrs['e'+(k+1)]!='0'?'0':'1');
  else if(cb.dataset.cb=='v'){const i=SC_VD.findIndex(v=>Math.abs(v-sv(p,'v'+(k+1),1))<v*1e-9),j=Math.max(0,Math.min(SC_VD.length-1,(i<0?6:i)+d));scSet(p,'v'+(k+1),SC_VD[j])}
  else if(cb.dataset.cb=='p')scSet(p,'p'+(k+1),+Math.max(-6,Math.min(6,sv(p,'p'+(k+1),0)+d*.5)).toFixed(2));return}
 const b=e.target.closest('[data-b]');if(!b)return;const k=b.dataset.b;
 if(k=='live'){st.hold=false}else if(k=='freeze'){if(!st.hold){scFrame(p);st.hold=true}}
 else if(k=='tz'){const i=SC_TD.findIndex(v=>Math.abs(v-sv(p,'tdiv',1e-3))<v*1e-9),j=Math.max(0,Math.min(SC_TD.length-1,(i<0?9:i)+(+b.dataset.d)));p.attrs.tdiv=String(SC_TD[j])}
 else if(k=='single'){p.attrs.tmode='single';st.hold=false;st.win=null;st.armT=simNow()}else if(k=='auto')scAutoset(p);
 else if(k=='meas'){p.attrs.cur=p.attrs.cur=='1'?'0':'1';if(p.attrs.cur=='1'&&p.attrs.x1==null){p.attrs.x1='-1';p.attrs.x2='1'}}
 else if(k=='more'){const h=!$('scCtl').hidden;$('scCtl').hidden=h;b.setAttribute('aria-pressed',String(!h))}
 else if(k=='clear'){for(const q of scParts())for(let i=0;i<scN(q);i++){delete SC[scKey(q,i)]}st.win=null}
 else if(k=='png'){const c=$('scope'),a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='oscilloscope.png';a.click()}
 $('scCtl').dataset.sig='';scDraw(true)});
// the screen: mouse wheel = time base, pointer = the voltages there, Measure on: press and drag to place A and B
const scDivAt=ox=>scGeo?Math.max(-5,Math.min(5,(ox-scGeo.L)/scGeo.dw-5)):0;
$('scope').addEventListener('wheel',e=>{const p=scCur();if(!p)return;e.preventDefault();const i=SC_TD.findIndex(v=>Math.abs(v-sv(p,'tdiv',1e-3))<1e-12),j=Math.max(0,Math.min(SC_TD.length-1,i+(e.deltaY>0?1:-1)));p.attrs.tdiv=String(SC_TD[j]);$('scCtl').dataset.sig='';scDraw(true)},{passive:false});
let scDown=false;
$('scope').addEventListener('pointerdown',e=>{const p=scCur();if(!p||p.attrs.cur!='1')return;scDown=true;p.attrs.x1=p.attrs.x2=String(+scDivAt(e.offsetX).toFixed(3));try{$('scope').setPointerCapture(e.pointerId)}catch(x){}scDraw(true)});
$('scope').addEventListener('pointermove',e=>{const p=scCur();if(scDown&&p){p.attrs.x2=String(+scDivAt(e.offsetX).toFixed(3));scHover=null}else scHover={x:e.offsetX,y:e.offsetY};scDraw(true)});
$('scope').addEventListener('pointerup',()=>{if(scDown){scDown=false;$('scCtl').dataset.sig='';scDraw(true)}});
$('scope').addEventListener('pointerleave',()=>{scHover=null;scDraw(true)});
// ---- parts
// the probes are parts wired on the circuit; their screen opens from the Signals drop-down, in Run and in the debugger (the user, 21-22 Dec 2026)
const scWhere=()=>'Its screen opens from Signals ▾ in the bottom panel, while running and in the debugger (the button above opens it).';
function scOpen(p){if(p)scSel=p.id;$('scCtl').dataset.sig='';setDock('scope')}
const scPinTxt=(x,l,c)=>`<text x="${x}" y="14" fill="${c}" font-size="6" text-anchor="middle" font-family="monospace">${l}</text>`;
const scDef=()=>({tdiv:'0.001',hpos:'0',tmode:'auto',tsrc:'1',tslope:'rise',tlev:'1.5',v1:'2',v2:'2',v3:'2',v4:'2',p1:'2.2',p2:'0.7',p3:'-0.8',p4:'-2.3',e1:'1',e2:'1',e3:'1',e4:'1',c1:'DC',c2:'DC',c3:'DC',c4:'DC',meas:'1',cur:'0',x1:'-2',x2:'2',y1:'1',y2:'-1'});
regSensor('dso',{name:'Digital oscilloscope',vmin:0,vmax:999,group:'Instrument',attrs:scDef(),pos:[420,140],cat:'Digital oscilloscope (DSO, 4 channels)',wk:'board-dso',
 ins:()=>`<button data-sact="open" class="tb" style="padding:4px 10px">Open the oscilloscope</button><span>4 channels with trigger, auto-set, measurements (Vpp, frequency, duty ...) and cursors. Wire each CH pin to a signal and GND to the circuit ground. ${scWhere()}</span>`,
 act(p,st,a){if(a=='open')scOpen(p)},
 svg:p=>`<rect x="-14" y="-12" width="134" height="104" rx="6" fill="#2b313c" stroke="#566074"/><rect x="-6" y="20" width="118" height="62" rx="3" fill="#050709" stroke="#3b4350"/>`
  +[1,2,3,4,5,6,7,8,9].map(i=>`<path d="M${-6+i*11.8} 20v62" stroke="#1d2530"/>`).join('')+[1,2,3,4,5,6,7].map(i=>`<path d="M-6 ${20+i*7.75}h118" stroke="#1d2530"/>`).join('')
  +`<path d="M-4 66h14v-26h20v26h20v-26h20v26h18" fill="none" stroke="#ffd84a" stroke-width="1.5"/><path d="M-4 50h22v14h22v-14h22v14h24" fill="none" stroke="#4de1ff" stroke-width="1.2"/>`
  +['CH1','CH2','CH3','CH4','GND'].map((l,i)=>scPinTxt(i*20,l,i<4?SC_COL[i]:'#cfd6df')).join('')+`<text x="53" y="90" fill="#9fb0c7" font-size="6" text-anchor="middle" font-family="monospace">DSO</text>`,
 box:[-14,-12,134,104],pins:{CH1:[0,0],CH2:[20,0],CH3:[40,0],CH4:[60,0],GND:[80,0]}});
regSensor('cro',{name:'Oscilloscope (CRO)',vmin:0,vmax:999,group:'Instrument',attrs:{...scDef(),v1:'1',v2:'1',p1:'1.5',p2:'-1.5',persist:'1',xy:'0'},pos:[420,140],cat:'CRO (analog oscilloscope, 2 channels)',wk:'board-cro',
 ins:()=>`<button data-sact="open" class="tb" style="padding:4px 10px">Open the CRO</button><span>Analog-style dual-trace oscilloscope with a phosphor screen, persistence and X-Y mode. Wire CH1 / CH2 to signals and GND to the circuit ground. ${scWhere()}</span>`,
 act(p,st,a){if(a=='open')scOpen(p)},
 svg:p=>`<rect x="-14" y="-12" width="114" height="104" rx="8" fill="#6b705f" stroke="#3a3d33"/><circle cx="43" cy="44" r="30" fill="#0a0d08" stroke="#2c2f27" stroke-width="4"/><circle cx="43" cy="44" r="25" fill="#06190c"/>`
  +`<path d="M22 44h42M43 22v44" stroke="#14502a"/><path d="M20 52c8-18 14-18 22 0s14 18 22 0" fill="none" stroke="#6dff8a" stroke-width="1.6"/>`
  +[[-2,66],[86,66]].map(([x,y])=>`<circle cx="${x+6}" cy="${y+8}" r="7" fill="#c9cbbf" stroke="#2c2f27"/><path d="M${x+6} ${y+3}v5" stroke="#2c2f27" stroke-width="1.5"/>`).join('')
  +['CH1','CH2','GND'].map((l,i)=>scPinTxt(i*20,l,i<2?'#e6f3d9':'#f0f0e0')).join('')+`<text x="43" y="88" fill="#e9eedb" font-size="6" text-anchor="middle" font-family="monospace">CRO</text>`,
 box:[-14,-12,114,104],pins:{CH1:[0,0],CH2:[20,0],GND:[40,0]}});
