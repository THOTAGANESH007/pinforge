// ===================== I2C bus: electrical model, device framework, monitor =====================
let I2CON={},LANAME={},I2CSEL=[null,null,null],I2CC={},I2CDG={};const I2CLOG=[],I2CLS=[{},{},{}];
const i2cPins=k=>BRD.i2cPins(k);
const I2CD={};                                   // part type -> device model (see the sensor section)
const hex2=v=>(v&255).toString(16).toUpperCase().padStart(2,'0');
const bcd=v=>((v/10|0)<<4)|(v%10),unbcd=v=>(v>>4)*10+(v&15),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sv=(p,k,d)=>{const v=parseFloat((p.attrs||{})[k]);return isNaN(v)?d:v};
const I2CDGL=[];
function i2cDiag(key,msg,t){if(I2CDG[key])return;I2CDG[key]=1;I2CDGL.push({t:t==null?devNow():t,msg});if(I2CDGL.length>40)I2CDGL.shift()}
// supply voltage seen at a node: 5 V, 3.3 V or 0
function netHasGnd(f,node){const r=f(node);for(const m of netMembers(f).get(r)||[])if(m.startsWith(BID+':')&&base(m.slice(BID.length+1))=='GND')return true;return false}
function railV(f,node){const r=f(node);let v=0;for(const m of netMembers(f).get(r)||[]){if(m==BID+':5V'||m.startsWith(BID+':5V.'))v=Math.max(v,5);   // 5V, or 5V.n on a board with several 5 V pins (NUCLEO)
 else if(m.startsWith(BID+':3V3'))v=Math.max(v,3.3);else if(!m.startsWith(BID+':')){const i=m.lastIndexOf(':'),q=part(m.slice(0,i));if(q&&q.type=='psu5'&&m.slice(i+1)=='5V')v=Math.max(v,5);else if(q&&I2CD[q.type]&&I2CD[q.type].rail&&!I2CD[q.type].derived)v=Math.max(v,I2CD[q.type].rail(q,m.slice(i+1))||0)}}return v}   // part sources: 5 V supply, DC supply
// Bridges (23 Dec 2026, parts group 8): a part can pass signals from one net to another: a level shifter's channels (d.sigBridge(p): pin pairs
// such as ['LV1','HV1'], both ways, while it is powered) or an I2C mux's switched channels (d.i2cBridge(p): [[scl, sda], [scl2, sda2]] pin pairs,
// while that channel is on). sigReach: the nets a net reaches through signal bridges (itself first), each with the parts it passes.
function sigReach(f,r){const c=f._sr||(f._sr=new Map());let L=c.get(r);if(L)return L;L=[{r,via:[]}];const br=parts.filter(p=>I2CD[p.type]&&I2CD[p.type].sigBridge);
 for(let i=0;i<L.length;i++){const a=L[i];for(const p of br)for(const [x,y] of I2CD[p.type].sigBridge(p)||[])for(const [u,v] of [[x,y],[y,x]])
  if(f(p.id+':'+u)===a.r){const r2=f(p.id+':'+v);if(!L.some(q=>q.r===r2))L.push({r:r2,via:a.via.concat([p])})}}
 c.set(r,L);return L}
const sigSame=(f,a,b)=>a===b||sigReach(f,a).some(q=>q.r===b);
// the I2C bus pairs (SCL net, SDA net) reachable from board bus k: the board's own pair first, then through bridges; via = the parts on the way
function i2cPairs(k){const pins=i2cPins(k),key='q'+k+pins.join();if(I2CC[key])return I2CC[key];const f=netf(),L=[{c:f(BID+':'+pins[0]),d:f(BID+':'+pins[1]),via:[]}];
 const br=[];for(const p of parts){const d=I2CD[p.type];if(!d)continue;if(d.i2cBridge)for(const b of d.i2cBridge(p)||[])br.push([p,b]);
  if(d.sigBridge){const S=d.sigBridge(p)||[];for(const x of S)for(const y of S)if(x!==y)br.push([p,[[x[0],y[0]],[x[1],y[1]]]])}}
 for(let i=0;i<L.length&&L.length<40;i++){const a=L[i];for(const [p,[x,y]] of br)for(const [s1,s2] of [[x,y],[y,x]])
  if(f(p.id+':'+s1[0])===a.c&&f(p.id+':'+s1[1])===a.d){const c=f(p.id+':'+s2[0]),d=f(p.id+':'+s2[1]);if(!L.some(q=>q.c===c&&q.d===d))L.push({c,d,via:a.via.concat([p]),far:s2,by:p})}}
 return I2CC[key]=L}
function i2cDevsOn(k){const pins=i2cPins(k),key='d'+k+pins.join();if(I2CC[key])return I2CC[key];const f=netf(),P=i2cPairs(k);
 return I2CC[key]=parts.filter(p=>D[p.type].i2c&&P.some(q=>f(p.id+':SCL')===q.c&&f(p.id+':SDA')===q.d))}
const i2cPairOf=(k,p)=>{const f=netf();return i2cPairs(k).find(q=>f(p.id+':SCL')===q.c&&f(p.id+':SDA')===q.d)};
// a bridge changed its channels (an I2C mux's control register): forget the device lists
const i2cRewire=()=>{for(const k in I2CC)if(/^[dbq]/.test(k))delete I2CC[k]};
// pull-up resistors on one net (g: nets without resistors as wires): resistors to a supply rail, modules' own pull-ups (on SCL / SDA, or a part's
// pullPins: [pin, ohm, volt] such as a level shifter's 10 k on each channel)
function pullsOn(g,gr,line){const R=[],rails=x=>railV(g,x);
 parts.forEach(t=>{if(t.type!='res')return;const a=g(t.id+':1'),b=g(t.id+':2'),val=Math.max(1,+(t.attrs||{}).value||220);
  if(a==gr){const v=rails(t.id+':2');if(v)R.push([val,v])}else if(b==gr){const v=rails(t.id+':1');if(v)R.push([val,v])}});
 parts.forEach(p=>{const d=I2CD[p.type];if(!d)return;if(d.pull&&D[p.type].i2c&&(p.attrs||{}).pullups!='off'&&g(p.id+':'+line)==gr){const pw=devPower(p);if(pw.v&&pw.gnd)R.push([d.pull,pw.v])}
  if(d.pullPins)for(const [pin,r,v] of d.pullPins(p)||[])if(v>0&&g(p.id+':'+pin)==gr)R.push([r,v])});
 // the chip's own pull-ups on an I2C pin (STM32F4 PUPDR = 01 on an alternate-function pin, about 40 kOhm): slow, but the bus works
 // (NUCLEO-F411RE board part 3 I1-I14: with only the internal pull-ups the address phase ends with a clean NACK)
 for(const n in S){const st=S[n];if(st&&st.pu&&st.af&&g(BID+':'+n)==gr)R.push([40000,3.3])}
 return R}
const pullComb=R=>{if(!R.length)return null;let a=0,b=0;R.forEach(([r,v])=>{a+=1/r;b+=v/r});return{r:1/a,v:b/a}};
// is a module powered? Above its operating maximum it still works, with a note; above its absolute maximum (damage.js) it is destroyed for the rest of
// the run, like the real part (a part marked slow, a motor, burns out over a few seconds instead: its own tick does that)
function devPower(p){const c=I2CC['pw'+p.id];if(c)return c;const d=I2CD[p.type],f=netf(),v=railV(f,p.id+':'+(d.vccPin||'VCC')),gnd=netHasGnd(f,p.id+':'+(d.gndPin||'GND')),st=devOf(p),vmax=(d.vmaxOf?d.vmaxOf(p):d.vmax),
  vmin=d.vminOf?d.vminOf(p):d.vmin,vabs=typeof vabsOf=='function'?vabsOf(p):vmax+0.25;
 if(gnd&&v>vmax+0.005&&M){if(v<=vabs+0.005||d.slow)ovWarn(p,st,v,vmin,vmax,vabs);
  if(v>vabs+0.005&&!st.burnt&&!d.slow){{st.burnt=true;i2cDiag('burn'+p.id,p.id+' ('+d.name+'): '+fmtV(v)+' V on '+(d.vccPin||'VCC')+', above its '+vabs+' V absolute maximum (operating range '+vmin+'-'+vmax+' V). It is destroyed for this run (a real part would be damaged)');
    log('✖ '+p.id+' ('+d.name+'): '+fmtV(v)+' V on '+(d.vccPin||'VCC')+', above its '+vabs+' V absolute maximum (operating range '+vmin+'-'+vmax+' V). It is destroyed for this run (a real part would be damaged).');st.why=fmtV(v)+' V on '+(d.vccPin||'VCC')+' (absolute maximum '+vabs+' V)'}}}
 return I2CC['pw'+p.id]={v,gnd,on:gnd&&!st.burnt&&v>=vmin&&(d.slow||v<=vabs+0.005)}}
// pull-ups, rise time and drive strength of the bus (external resistors to a rail + modules' on-board resistors)
function busInfo(k){const pins=i2cPins(k),key='b'+k+pins.join();if(I2CC[key])return I2CC[key];
 const g=netf(true),devs=i2cDevsOn(k);
 const lines=[0,1].map(i=>pullsOn(g,g(BID+':'+pins[i]),i==0?'SCL':'SDA')),comb=pullComb;
 const L=lines.map(comb),o={devs,scl:L[0],sda:L[1],cb:(15+10*devs.length)*1e-12};
 if(L[0]&&L[1]){o.tr=.8473*Math.max(L[0].r,L[1].r)*o.cb;o.v=Math.min(L[0].v,L[1].v);o.strong=Math.min(L[0].r,L[1].r)<(o.v-.4)/.003*.9}
 return I2CC[key]=o}
// a net that holds the SDA or SCL pin of a powered module with on-board pull-up resistors is HIGH when nothing pulls it LOW: what a GPIO read
// of that line gives on a board (an external resistor to a supply rail is already part of the net)
function i2cPulled(f,node){const r=f(node);return parts.some(p=>{const d=I2CD[p.type];if(!d||!d.pull||!D[p.type].i2c||(p.attrs||{}).pullups=='off')return false;
 if(f(p.id+':SDA')!==r&&f(p.id+':SCL')!==r)return false;const pw=devPower(p);return pw.v>0&&pw.gnd})}
HOST.i2cRise=k=>{const b=busInfo(k);return b.tr||0};
HOST.i2cLow=k=>{const c=netCache();return i2cPins(k).some(n=>{const o=c.m[c.f(BID+':'+n)];return o&&o.lo})};
HOST.i2cPhy=function(k,o){const pins=i2cPins(k),b=busInfo(k);
 if(!pins.every(n=>S[n]&&S[n].af)){if(!b.scl||!b.sda)return{f:'hang'};let z=0;for(let i=7;i>=0;i--)if(!((o.bits>>i)&1)){z=7-i;break}return{f:'arlo',bit:z,pins:true}}   // pins still plain GPIO: the peripheral cannot drive the lines
 if(!b.scl)return{f:'hang'};
 if(!b.sda)return o.dir=='tx'&&o.bits!=0?{f:'arlo'}:{};
 if(b.strong){i2cDiag('strong'+k,'pull-up resistors are too strong ('+(Math.min(b.scl.r,b.sda.r)|0)+' ohm): the devices cannot pull the lines low (3 mA limit), so transfers are garbled');return{f:'garble'}}
 const lim=o.hz>100e3?300e-9:1000e-9;if(b.tr>lim*1.5){i2cDiag('slow'+k,'rise time '+(b.tr*1e9|0)+' ns is far beyond the '+(lim*1e9)+' ns allowed at '+(o.hz>100e3?'400':'100')+' kHz: pull-up resistors too weak for this bus capacitance, transfers are garbled');return{f:'garble'}}
 if(b.tr>lim)i2cDiag('slowm'+k,'rise time '+(b.tr*1e9|0)+' ns exceeds the '+(lim*1e9)+' ns limit: marginal, a real bus may work or may not');
 return{}};
// the chip's own I2C peripherals that can answer as slaves on bus k: another I2C of the chip (with slave mode, M.i2c[k2].slv) whose SCL and SDA pins
// are wired to this bus and switched to their I2C function (ST's "OneBoard" examples: I2C1 master to I2C2 slave; NXP's I2C master / slave example)
function i2cChipSlaves(k){if(!M||!M.i2c)return[];const f=netf(),P=i2cPairs(k),out=[];
 for(let k2=0;k2<M.i2c.length;k2++){if(k2===k||!M.i2c[k2].slv)continue;const p2=i2cPins(k2);if(!p2||!p2.every(n=>S[n]&&S[n].af))continue;
  if(P.some(q=>f(BID+':'+p2[0])===q.c&&f(BID+':'+p2[1])===q.d))out.push(k2)}return out}
// a slave of the chip holds SCL low (ADDR set, a received byte not read yet, nothing to send yet): the master waits
// a part can stretch the clock too (d.held: the SHT31 in its clock-stretching single-shot mode holds SCL low until the measurement is done)
HOST.i2cHeld=k=>{const l=I2CSEL[k];return !!(l&&M&&l.some(s=>s.chip!=null?!!(M.i2c&&M.i2c[s.chip].held()):!!(s.p&&I2CD[s.p.type]&&I2CD[s.p.type].held&&I2CD[s.p.type].held(s.p,devOf(s.p),simNow()))))};
// slave side
HOST.i2c=function(k,op,x,hz){
 const stopAll=rs=>{const l=I2CSEL[k];I2CSEL[k]=null;if(l)l.forEach(s=>{if(s.chip!=null){M.i2c[s.chip].slv('stop',rs?1:0);return}const d=I2CD[s.p.type];if(d.stop)d.stop(s.p,devOf(s.p),simNow(),s.sub)})};
 if(op=='stop'){stopAll();return}
 if(op=='addr'){stopAll(true);if(!i2cPins(k).every(n=>S[n]&&S[n].af))return false;const b=busInfo(k),t=simNow(),hit=[];
  for(const p of b.devs){const d=I2CD[p.type],pw=devPower(p),st=devOf(p),vmax=d.vmaxOf?d.vmaxOf(p):d.vmax;
   // a part behind a bridge (level shifter, I2C mux) sees its own side's pull-ups, not the board's
   let bv=b.v,far=null;const pr=i2cPairOf(k,p);if(pr&&pr.via.length){const g=netf(true),fc=pullComb(pullsOn(g,g(p.id+':SCL'),'SCL')),fd=pullComb(pullsOn(g,g(p.id+':SDA'),'SDA'));far={fc,fd};bv=fc&&fd?Math.min(fc.v,fd.v):0}
   if(bv>vmax+0.3&&pw.v>0&&!st.burnt){st.burnt=true;I2CC['pw'+p.id]=null;i2cDiag('burnio'+p.id,p.id+' ('+d.name+'): the bus lines are pulled up to '+bv.toFixed(1)+' V but this part tolerates at most '+vmax+' V on its pins. It is destroyed for this run')}
   if(!pw.on)continue;const sub=d.match(p,x>>1);if(!sub)continue;
   if(far){const{fc,fd}=far;
    if(!fc||!fd){i2cDiag('farpull'+p.id,p.id+' ('+d.name+') sits behind '+pr.via.map(q=>q.id).join(' and ')+', but its side of the bus has no pull-up resistors on '+(!fc&&!fd?'SCL and SDA':!fc?'SCL':'SDA')+': the lines cannot go high there, so it never answers. Add pull-ups (or use a module that has them) on that side');continue}
    const lim=pr.via.reduce((m,q)=>Math.min(m,I2CD[q.type].i2cMaxHz?I2CD[q.type].i2cMaxHz(q):Infinity),Infinity);
    if(hz>lim*1.02){i2cDiag('brhz'+p.id,p.id+' ('+d.name+') sits behind '+pr.via.map(q=>q.id).join(' and ')+', which passes I2C at most '+lim/1e3+' kHz, but SCL runs at '+(hz/1e3|0)+' kHz: the edges are too slow on the far side, so it does not answer');continue}}
   if(d.vih!==false&&bv&&bv<.7*pw.v){i2cDiag('vih'+p.id,p.id+' ('+d.name+') runs at '+pw.v+' V but the bus is pulled up to only '+bv.toFixed(1)+' V: that is below its 0.7xVDD input-high level, so it cannot see a 1');continue}
   if(hz>d.maxHz*1.02){i2cDiag('hz'+p.id,p.id+' ('+d.name+') supports at most '+d.maxHz/1e3+' kHz but SCL runs at '+(hz/1e3|0)+' kHz: it does not answer (real parts glitch or ignore the bus)');continue}
   if(d.start(p,st,x&1,t,sub)===false)continue;hit.push({p,sub})}
  for(const k2 of i2cChipSlaves(k))if(M.i2c[k2].slv('addr',x))hit.push({chip:k2,p:{id:'I2C'+(k2+BRD.i2c0)}});
  if(hit.length>1)i2cDiag('dup'+(x>>1)+k,hit.map(h=>h.p.id).join(' and ')+' both answer at address 0x'+hex2(x>>1)+' on the same bus: on real hardware they answer together, writes reach both and reads are corrupted (wired-AND)');
  I2CSEL[k]=hit;return hit.length>0}
 const sel=I2CSEL[k];if(!sel||!sel.length)return op=='write'?false:0xFF;const t=simNow();
 if(op=='write'){let ack=false;sel.forEach(s=>{if((s.chip!=null?M.i2c[s.chip].slv('write',x):I2CD[s.p.type].write(s.p,devOf(s.p),x,t,s.sub))!==false)ack=true});return ack}
 let v=0xFF;sel.forEach(s=>{v&=s.chip!=null?M.i2c[s.chip].slv('read',x)&255:I2CD[s.p.type].read(s.p,devOf(s.p),x,t,s.sub)});return v};
// waveform on SCL/SDA for the logic analyzer + transaction log for the monitor
HOST.i2cEv=function(o){if(o.ev=='diag'){i2cDiag(o.key,'I2C'+(o.k+BRD.i2c0)+': '+o.msg);return}
 const k=o.k,[scl,sda]=i2cPins(k),cT=c=>simT+(c-tickC0)/tickClk,t0=cT(o.c0),tb=o.tb/tickClk,h=tb/2,hd=tb*.08,ls=I2CLS[k];
 I2CON[scl]=I2CON[sda]=1;LANAME[scl]=scl+' · I2C'+(k+BRD.i2c0)+' SCL';LANAME[sda]=sda+' · I2C'+(k+BRD.i2c0)+' SDA';
 const set=(n,t,v)=>{t=Math.max(t,ls[n]||0);ls[n]=t;laRec(n,t,v)};
 if(!ls.init){ls.init=1;set(scl,Math.max(0,t0-1e-6),1);set(sda,Math.max(0,t0-1e-6),1)}
 let cur=ls.cur;
 if(o.ev=='S'||o.ev=='Sr'){if(o.ev=='Sr'){set(sda,t0+hd,1);set(scl,t0+h,1);set(sda,t0+tb,0);set(scl,t0+1.5*tb,0)}else{set(sda,t0,0);set(scl,t0+h,0)}
  cur=ls.cur={t:t0,t1:t0+tb,k,rep:o.ev=='Sr',addr:null,rw:0,ack:null,bytes:[],done:false};I2CLOG.push(cur);if(I2CLOG.length>400)I2CLOG.shift()}
 else if(o.ev=='P'){set(sda,t0+hd,0);set(scl,t0+h,1);set(sda,t0+tb,1);if(cur){cur.done=true;cur.t1=t0+tb}}
 else if(o.ev=='hang'){set(scl,t0,0)}
 else{const d=o.ev=='addr'||o.ev=='arlo'?o.a:o.b,bits=[];for(let i=7;i>=0;i--)bits.push((d>>i)&1);bits.push(o.ack?0:1);
  const n=o.ev=='arlo'?o.bit+1:9;if(o.ev=='arlo')bits[o.bit]=0;
  for(let i=0;i<n;i++){set(sda,t0+i*tb+hd,bits[i]);set(scl,t0+(i+.5)*tb,1);set(scl,t0+(i+1)*tb,0)}
  if(cur){cur.t1=t0+n*tb;if(o.ev=='addr'||o.ev=='arlo'){cur.addr=o.a>>1;cur.rw=o.a&1;cur.ack=o.ev=='arlo'?false:o.ack;if(o.ev=='arlo')cur.arlo=true}else cur.bytes.push([o.b,o.ack])}}};
function i2cMonText(){const dg=I2CDGL.map(e=>e.t.toFixed(6).padStart(10)+' s  ⚠ '+e.msg),head=dg.length?dg.join('\n')+'\n'+'─'.repeat(64)+'\n':'';
 if(!I2CLOG.length)return head+(run?'No I2C traffic yet.':'Run a program that uses I2C1/I2C2 (PB6/PB7, PB8/PB9 remapped, or PB10/PB11).');
 return head+I2CLOG.slice(-120).map(e=>{const hx=e.bytes.map(b=>hex2(b[0])+(b[1]?'':'!'));const body=hx.length>16?hx.slice(0,14).join(' ')+' … ('+hx.length+' bytes)':hx.join(' ');
  return e.t.toFixed(6).padStart(10)+' s  I2C'+(e.k+BRD.i2c0)+'  '+(e.rep?'Sr ':'S  ')+(e.addr===null?'      ':'0x'+hex2(e.addr)+(e.rw?' R ':' W '))+(e.addr===null?'':(e.arlo?'ARLO':e.ack?'ACK ':'NACK'))+'  '+body+(e.done?'  P':'')}).join('\n')}
let i2cMonLast='';function i2cMonDraw(){if(!dkOn('i2c'))return;const el=$('i2cmon'),t=i2cMonText();if(t!==i2cMonLast){i2cMonLast=t;el.textContent=t;const p=$('p-i2c');p.scrollTop=p.scrollHeight}}
// pin driven by a part (interrupt outputs): used by sense() / netCache()
let drvBusy=false;
function drvOf(m){if(drvBusy)return null;const i=m.indexOf(':'),id=m.slice(0,i);if(id==BID)return null;const t=part(id),d=t&&I2CD[t.type];if(!d||!d.drive)return null;drvBusy=true;try{return d.drive(t,devOf(t),m.slice(i+1),devNow())}finally{drvBusy=false}}
const drvDirty=()=>{ver++;NCv=-1};
// generic register-file slave: first byte after the address = register pointer, pointer auto-increments
function regDev(o){return Object.assign({
 start(p,st,rw,t,sub){st.fresh=rw?0:1;if(o.begin)return o.begin(p,st,rw,t,sub)},
 write(p,st,b,t,sub){if(st.fresh){st.fresh=0;st.ptr=b;return true}const r=o.wreg(p,st,st.ptr,b,t,sub);st.ptr=o.next?o.next(st.ptr,st):(st.ptr+1)&255;return r!==false},
 read(p,st,ack,t,sub){const v=o.rreg(p,st,st.ptr,t,sub);st.ptr=o.next?o.next(st.ptr,st):(st.ptr+1)&255;return v&255},
 stop(){}},o)}
// small SVG helpers for breakout boards
const svPcb=(id,x,y,w,h,c1,c2)=>`<defs><linearGradient id="pg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="url(#pg${id})" stroke="#0006" stroke-width="1.5"/><rect x="${x+2.5}" y="${y+2.5}" width="${w-5}" height="${h-5}" rx="3.5" fill="none" stroke="#fff" stroke-opacity=".16"/>`;
const svHdr=names=>`<rect x="-10" y="-6" width="${(names.length-1)*20+20}" height="12" rx="1.5" fill="#15161a"/>`+names.map((n,i)=>`<path d="M${i*20} -6V-14" stroke="#9aa0a8" stroke-width="2.4"/><text x="${i*20}" y="15.5" fill="#f2f6ff" font-size="${names.length>6?6.6:7.4}" font-weight="700" text-anchor="middle" font-family="monospace">${n}</text>`).join('');
const svHole=(x,y)=>`<circle cx="${x}" cy="${y}" r="5.2" fill="#d7b15a"/><circle cx="${x}" cy="${y}" r="3" fill="#0e1319"/>`;
const svSmd=(x,y,w,h,txt,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="${fill||'#1a1a1a'}"/><rect x="${x}" y="${y}" width="${Math.min(2.4,w/4)}" height="${h}" fill="#c9c9c9"/><rect x="${x+w-Math.min(2.4,w/4)}" y="${y}" width="${Math.min(2.4,w/4)}" height="${h}" fill="#c9c9c9"/>${txt?`<text x="${x+w/2}" y="${y+h/2+1.3}" fill="#bbb" font-size="3.6" text-anchor="middle" font-family="monospace">${txt}</text>`:''}`;
const svChip=(x,y,w,h,l1,l2,dot)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#17181b" stroke="#2b2d33"/>${dot!==false?`<circle cx="${x+5}" cy="${y+5}" r="1.6" fill="#555"/>`:''}${l1?`<text x="${x+w/2}" y="${y+h/2+(l2?-1:2)}" fill="#c4c8d0" font-size="${Math.min(7,w/6.5)}" text-anchor="middle" font-family="monospace" font-weight="700">${l1}</text>`:''}${l2?`<text x="${x+w/2}" y="${y+h/2+8}" fill="#8e939c" font-size="${Math.min(5.5,w/8)}" text-anchor="middle" font-family="monospace">${l2}</text>`:''}`;
const svLed=(x,y,on,col)=>`${on?`<circle cx="${x}" cy="${y}" r="9" fill="${col||'#35e06b'}" opacity=".35"/>`:''}<rect x="${x-3.5}" y="${y-2.5}" width="7" height="5" rx="1" fill="${on?(col||'#35e06b'):'#2a4a33'}" stroke="#0007" stroke-width=".6"/>`;
const svStatus=(x,y,msg)=>msg?`<text x="${x}" y="${y}" fill="#ffb4a8" font-size="6" text-anchor="middle" font-family="monospace">${msg}</text>`:'';
const numIn=(p,key,lab,min,max,step,dflt,unit)=>`<span>${lab}</span><input type="number" min="${min}" max="${max}" step="${step}" data-sv="${key}" value="${sv(p,key,dflt)}" style="width:74px">${unit?'<span>'+unit+'</span>':''}`;

let DRVP=false,drvC=0;
