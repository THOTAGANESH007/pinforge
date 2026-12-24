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
function netDyn(){let L=parts;if(run&&M){if(!circOk(DYNP))DYNP=circMark({a:parts.filter(t=>t.type=='btn'||t.type=='kp'||t.type=='sw'||(typeof I2CD!='undefined'&&I2CD[t.type]&&I2CD[t.type].links))});L=DYNP.a;if(!L.length)return''}
 let k='';for(const t of L){if(t.type=='btn')k+=btnClosed(t)?'1':'0';else if(t.type=='kp')k+=(t.kdown||[]).join(',')+';';else if(t.type=='sw')k+=t.pos?'1':'0';
 const L=typeof I2CD!='undefined'&&I2CD[t.type]&&I2CD[t.type].links;if(L)k+='|'+L(t).join(';')}return k}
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
 parts.forEach(t=>{if(t.type=='res'&&!nr)u(t.id+':1',t.id+':2');if(t.type=='btn'){u(t.id+':1.l',t.id+':1.r');u(t.id+':2.l',t.id+':2.r');if(btnClosed(t))u(t.id+':1.l',t.id+':2.l')}if(t.type=='kp')(t.kdown||[]).forEach(k=>u(t.id+':R'+(1+(k>>2)),t.id+':C'+(1+(k&3))));if(t.type=='sw')u(t.id+':2',t.id+':'+(t.pos?3:1));const L=typeof I2CD!='undefined'&&I2CD[t.type]&&I2CD[t.type].links;if(L)L(t).forEach(([x,y])=>u(t.id+':'+x,t.id+':'+y))});return f}   // links: contacts a part closes (relay)
function sense(f,n){const r=f(n),o={hi:0,lo:0,an:null,lvl:0};
 (netMembers(f).get(r)||[]).forEach(m=>{
  if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));if(l=='GND')o.lo=1;else if(l=='3V3'||l=='5V'){o.hi=1;o.lvl=1}else{const s=S[l],bd=BRD.pinDrv?BRD.pinDrv(l):null;if(bd===0)o.lo=1;else if(bd===1){o.hi=1;o.lvl=Math.max(o.lvl,1)}   // the board's own parts on a pin (NUCLEO B1 on PC13)
   if(s&&s.m=='OUTPUT'&&!s.od){const v=s.pw!=null?s.pw:s.o;if(v>0){o.hi=1;o.lvl=Math.max(o.lvl,v)}else o.lo=1}
   else{const q=/^P(\d)\.(\d+)$/.exec(l),an=q&&M&&M.pinAn?M.pinAn(+q[1],+q[2]):null;if(an!=null)o.an=an}}}
  else if(anOf(m)!=null){o.an=anOf(m)}else{const dv=drvOf(m);if(dv===1){o.hi=1;o.lvl=Math.max(o.lvl,1)}else if(dv===0)o.lo=1}});return o}
function aread(p){const o=sense(netf(),BID+':'+p);return o.an!=null?o.an:o.hi?4095:0}
// Thevenin resistance (ohms) of what drives the net of board pin p: 0 for something stiff (a supply pin, a GPIO output, the DAC, a part without a
// known value), the part's own value for a potentiometer (R x(1-x)) or a sensor module divider, Infinity when nothing drives the net (floating).
// The LPC1768 ADC uses it with the pin's pull resistor (adc-lpc17.js), so a pull-up left on shifts the reading as on a board.
function ares(p){const f=netf(),r=f(BID+':'+p);let g=0;
 nodes().forEach(m=>{if(f(m)!=r)return;let R=null;
  if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));if(l=='GND'||l=='3V3'||l=='5V')R=0;else{const s=S[l],q=/^P(\d)\.(\d+)$/.exec(l);
   if(s&&s.m=='OUTPUT'&&!s.od)R=0;else if(q&&M&&M.pinAn&&M.pinAn(+q[1],+q[2])!=null)R=0}}
  else{const x=anROf(m);if(x!=null)R=x;else if(anOf(m)!=null)R=0;else{const dv=drvOf(m);if(dv===0||dv===1)R=0}}
  if(R!=null)g+=R<=0?Infinity:1/R});
 return g?1/g:Infinity}
function ledB(f,t){if(DV[t.id]&&DV[t.id].burnt)return 0;const a=sense(f,t.id+':A'),c=sense(f,t.id+':C');return a.hi&&c.lo?Math.max(.2,a.lvl):0}   // a burnt-out LED (damage.js) stays dark
