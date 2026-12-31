// ---------- electrical model
// While a program runs the circuit is locked (no wire, part or board change), so the node list and the nets are worked out once per run (per M)
// and again only when a contact changes: a button, a keypad key, a switch, a relay (netDyn). sense() then looks only at its own net's nodes.
// (17 Dec 2026: every GPIO write re-made the nets and looked at every node for every pin; a bit-banged program ran at 3 % of real time.)
// circOk(c): c was made in this run for the same wire and part lists (the page locks them while running; a test can still change them)
function circOk(c){return!!c&&c.m===M&&c.cw===wires&&c.cwl===wires.length&&c.cp===parts&&c.cpl===parts.length}
function circMark(o){o.m=M;o.cw=wires;o.cwl=wires.length;o.cp=parts;o.cpl=parts.length;return o}
let NODEC=null;const NETC={n:null,r:null};
function nodes(){if(run&&M&&circOk(NODEC))return NODEC.a;const a=BN.map(b=>BID+':'+b.id);parts.forEach(t=>Object.keys(D[t.type].pins).forEach(k=>a.push(t.id+':'+k)));if(run&&M)NODEC=circMark({a});return a}
// the parts whose contacts can change while running (made once per run)
let DYNP=null;
function netDyn(){let L=parts;if(run&&M){if(!circOk(DYNP))DYNP=circMark({a:parts.filter(t=>t.type=='btn'||t.type=='kp'||t.type=='sw'||t.type=='fsr'||(typeof I2CD!='undefined'&&I2CD[t.type]&&(I2CD[t.type].links||I2CD[t.type].weakKey)))});L=DYNP.a;if(!L.length)return''}
 let k='';for(const t of L){if(t.type=='btn')k+=btnClosed(t)?'1':'0';else if(t.type=='kp')k+=(t.kdown||[]).join(',')+';';else if(t.type=='sw')k+=t.pos?'1':'0';else if(t.type=='fsr')k+='f'+resOhm(t);
 const d=typeof I2CD!='undefined'&&I2CD[t.type],L=d&&d.links;if(L)k+='|'+L(t).join(';');if(d&&d.weakKey)k+='w'+d.weakKey(t)}return k}
// netf is asked many times between two changes of the circuit's state (ver): the answer is kept for that ver while running (every contact change bumps ver)
const NFV={n:null,r:null};
function netf(nr){const c0=nr?NFV.r:NFV.n;if(run&&M&&c0&&c0.v===ver&&circOk(c0))return c0.f;const f0=netf1(nr);if(run&&M){const o=circMark({v:ver,f:f0});if(nr)NFV.r=o;else NFV.n=o}return f0}
// a change of pin levels only (a GPIO write, a PWM edge): ver moves on (levels are read again) but the nets stay the same, so the netf answer is kept
function verLvl(){const v=ver++,n=NFV.n,r=NFV.r;if(n&&n.v===v)n.v=ver;if(r&&r.v===v)r.v=ver}
// the last few states of the contacts are kept (a relay or an optocoupler going on and off at 1 kHz: the two sets of nets are made once, not 2000 times a second)
function netf1(nr){let key=null;if(run&&M){key=netDyn();let c=nr?NETC.r:NETC.n;if(!circOk(c)){c=circMark({l:[]});if(nr)NETC.r=c;else NETC.n=c}
  const l=c.l;for(let i=0;i<l.length;i++)if(l[i].k===key){const e=l[i];if(i){l.splice(i,1);l.unshift(e)}return e.f}}
 const f=netf0(nr);if(key!=null){const l=(nr?NETC.r:NETC.n).l;l.unshift({k:key,f});if(l.length>24)l.length=24}return f}
// the members of every net of f, in node order (made once per f)
function netMembers(f){if(f._mem)return f._mem;const m=new Map();for(const x of nodes()){const r=f(x);let l=m.get(r);if(!l)m.set(r,l=[]);l.push(x)}f._mem=m;return m}
function netf0(nr){const p={};const f=x=>{p[x]=p[x]||x;while(p[x]!==x){p[x]=p[p[x]]||p[x];x=p[x]}return x},u=(a,b)=>{p[f(a)]=f(b)};
 wires.forEach(w=>u(w[0],w[1]));BN.forEach(b=>{if(['GND','3V3','5V'].includes(b.l)||(b.id!==b.l&&b.l!=='NC'))u(BID+':'+b.id,BID+':'+b.l)});   // a pin that is on two headers (NUCLEO: PA5 on CN10 and D13) is one net
 const RS=[],WK=[];parts.forEach(t=>{if(RESP[t.type]&&!nr)RS.push(t);if(!nr&&typeof I2CD!='undefined'&&I2CD[t.type]&&I2CD[t.type].weak)WK.push(t);if(t.type=='btn'){u(t.id+':1.l',t.id+':1.r');u(t.id+':2.l',t.id+':2.r');if(btnClosed(t))u(t.id+':1.l',t.id+':2.l')}if(t.type=='kp')(t.kdown||[]).forEach(k=>u(t.id+':R'+(1+(k>>2)),t.id+':C'+(1+(k&3))));if(t.type=='sw')u(t.id+':2',t.id+':'+(t.pos?3:1));const L=typeof I2CD!='undefined'&&I2CD[t.type]&&I2CD[t.type].links;if(L)L(t).forEach(([x,y])=>u(t.id+':'+x,t.id+':'+y))});   // links: contacts a part closes (relay)
 // resistors (25 Dec 2026): one between two signal nets (a series resistor, GPIO -> 220 R -> LED) joins them like a wire; one that ties a net to a
 // supply (a pull-up or pull-down) is a weak pull of that net instead (f._wk), so a button that shorts the net to the other supply does not join
 // GND to 3V3 (which made every net hanging on a supply read both high and low: a pull-down button read 0 when pressed)
 // resistive sensors (31 Dec 2026, parts group 9: the FSR 402) count as resistors of their present value (resOhm); one of 1 Mohm or more between
 // two signal nets is left open (it does not join them like a wire)
 if(RS.length||WK.length){const rail=new Map();for(const [l,v] of [['GND',0],['3V3',3.3],['5V',5]])if(BN.some(b=>b.l===l))rail.set(f(BID+':'+l),v);
  for(const t of parts)if(t.type=='psu5')rail.set(f(t.id+':5V'),5);
  for(const t of RS){const a=f(t.id+':1'),b=f(t.id+':2'),va=rail.get(a),vb=rail.get(b),R=resOhm(t);
   if(va==null&&vb==null){if(R<1e6)u(t.id+':1',t.id+':2');continue}if(va!=null&&vb!=null)continue;(f._wk||(f._wk=[])).push({n:t.id+(va==null?':1':':2'),v:va==null?vb:va,r:R})}
  // a module's own pull resistors (31 Dec 2026, parts group 9): d.weak(t, railOf) gives [pin, ohms, volts] for each; volts 'vcc' = the module's own
  // supply (only while its supply pin is on a rail and its ground pin on ground). They hold a net only while nothing else drives it, like a resistor.
  const railOf=n=>{const v=rail.get(f(n));return v==null?null:v};
  for(const t of WK){const d=I2CD[t.type],vcc=railOf(t.id+':'+(d.vccPin||'VCC')),gnd=railOf(t.id+':'+(d.gndPin||'GND'))===0;
   for(const [pin,R,v0] of d.weak(t,n=>railOf(t.id+':'+n))||[]){const v=v0==='vcc'?(gnd&&vcc>0?vcc:null):v0;if(v==null)continue;(f._wk||(f._wk=[])).push({n:t.id+':'+pin,v,r:R})}}}
 return f}
// the parts that act as resistors in the nets, and their resistance
const RESP={res:1,fsr:1};
function resOhm(t){if(t.type=='fsr')return fsrOhm(t);return Math.max(1,+(t.attrs||{}).value||220)}
// the weak pulls (resistors to a supply) of the net with root r in f: their Thevenin equivalent {v, r} (volts, ohms), or null
function weakOf(f,r){if(!f._wk)return null;if(!f._wm){const m=new Map();for(const w of f._wk){const k=f(w.n);let l=m.get(k);if(!l)m.set(k,l=[]);l.push(w)}f._wm=m}
 const l=f._wm.get(r);if(!l)return null;let g=0,i=0;for(const w of l){g+=1/w.r;i+=w.v/w.r}return{v:i/g,r:1/g}}
// a net driven only through resistors: high or low past the logic thresholds, an analog level (a divider) in between
const weakSet=(o,w)=>{o.wv=w.v;o.wa=Math.round(Math.max(0,Math.min(3.3,w.v))/3.3*4095);if(w.v>=2.31){o.hi=1;o.lvl=Math.max(o.lvl||0,1)}else if(w.v<=0.99)o.lo=1;else o.an=Math.round(Math.min(3.3,w.v)/3.3*4095)};
function sense(f,n){const r=f(n),o={hi:0,lo:0,an:null,lvl:0};
 (netMembers(f).get(r)||[]).forEach(m=>{
  if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));if(l=='GND')o.lo=1;else if(l=='3V3'||l=='5V'){o.hi=1;o.lvl=1}else{const s=S[l],bd=BRD.pinDrv?BRD.pinDrv(l):null;if(bd===0)o.lo=1;else if(bd===1){o.hi=1;o.lvl=Math.max(o.lvl,1)}   // the board's own parts on a pin (NUCLEO B1 on PC13)
   if(s&&s.m=='OUTPUT'&&!s.od){const v=s.pw!=null?s.pw:s.o;if(v>0){o.hi=1;o.lvl=Math.max(o.lvl,v)}else o.lo=1}
   else{const q=/^P(\d)\.(\d+)$/.exec(l),an=q&&M&&M.pinAn?M.pinAn(+q[1],+q[2]):null;if(an!=null)o.an=an}}}
  else if(anOf(m)!=null){o.an=anOf(m)}else{const dv=drvOf(m);if(dv===1){o.hi=1;o.lvl=Math.max(o.lvl,1)}else if(dv===0)o.lo=1}});
 if(!o.hi&&!o.lo&&o.an==null){const w=weakOf(f,r);if(w)weakSet(o,w)}return o}
// a net held only by resistors keeps its exact divider voltage for the ADC (o.wa): weakSet sorts it into high / low / analog for the logic
// inputs, and a divider above 2.31 V read full scale (31 Dec 2026: an FSR with a 10 k resistor at 2.5 V read 4095 instead of 3103)
function aread(p){const o=sense(netf(),BID+':'+p);return o.an!=null?o.an:o.wa!=null?o.wa:o.hi?4095:0}
// Thevenin resistance (ohms) of what drives the net of board pin p: 0 for something stiff (a supply pin, a GPIO output, the DAC, a part without a
// known value), the part's own value for a potentiometer (R x(1-x)) or a sensor module divider, Infinity when nothing drives the net (floating).
// The LPC1768 ADC uses it with the pin's pull resistor (adc-lpc17.js), so a pull-up left on shifts the reading as on a board.
function ares(p){const f=netf(),r=f(BID+':'+p);let g=0;
 nodes().forEach(m=>{if(f(m)!=r)return;let R=null;
  if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));if(l=='GND'||l=='3V3'||l=='5V')R=0;else{const s=S[l],q=/^P(\d)\.(\d+)$/.exec(l);
   if(s&&s.m=='OUTPUT'&&!s.od)R=0;else if(q&&M&&M.pinAn&&M.pinAn(+q[1],+q[2])!=null)R=0}}
  else{const x=anROf(m);if(x!=null)R=x;else if(anOf(m)!=null)R=0;else{const dv=drvOf(m);if(dv===0||dv===1)R=0}}
  if(R!=null)g+=R<=0?Infinity:1/R});
 {const w=weakOf(f,r);if(w)g+=1/w.r}   // pull-up / pull-down resistors load the source too
 return g?1/g:Infinity}
function ledB(f,t){if(DV[t.id]&&DV[t.id].burnt)return 0;const a=sense(f,t.id+':A'),c=sense(f,t.id+':C');return a.hi&&c.lo?Math.max(.2,a.lvl):0}   // a burnt-out LED (damage.js) stays dark
