// ---------- board registry: everything that differs between boards lives in one object (board-bluepill.js, board-lpc1768.js, board-nucleo.js)
// A board provides: id, name, BN (pins: id, label, x, y, d = wire direction, tip), DUP, svg() (dynamic layer), bg (static layer), vb (viewBox),
// ports / npins (GPIO geometry), gpio (regex of GPIO labels), pn(p,i) / parse(label) (port,pin <-> label), utx (UART TX pin per UART),
// create(host) (chip), flashBase / flashSize / vecOk(sp,reset), target (compile server), status, serialName, diagType, noParts / noI2C,
// i2cPins(k), adcPin(ch), examples are the EXS entries whose "board" matches.
const BOARDS={};let BRD,BID,BN=[],DUP=new Set(),LV=[],LVS=[],lvStamp=1,lvVer=-1;   // LV: each pin's level from its net; LVS: the stamp it was worked out at
const base=n=>{const m=/^(.*)\.\d$/.exec(n);return m&&DUP.has(m[1])?m[1]:n};
// groups of pins -> BN. A label that occurs more than once (GND, 3V3) gets a .N suffix so every physical pin has its own id.
function makePins(groups,tip){const cl={},sn={},bn=[];groups.forEach(g=>g.ls.forEach(l=>cl[l]=(cl[l]||0)+1));
 groups.forEach(g=>g.ls.forEach((l,i)=>bn.push({id:cl[l]>1?l+'.'+(sn[l]=(sn[l]||0)+1):l,l,x:g.x+(g.dx||0)*i,y:g.y+(g.dy||0)*i,d:g.d,side:g.d[0]<0?'l':'r',tip:tip&&tip(l)||l})));
 return{BN:bn,DUP:new Set(Object.keys(cl).filter(k=>cl[k]>1))}}
function useBoard(b){BRD=b;BID=b.id;BN=b.BN;DUP=b.DUP;LV=[...Array(b.ports)].map(()=>new Int8Array(b.npins));LVS=[...Array(b.ports)].map(()=>new Int32Array(b.npins));lvStamp++}
const pn=(p,i)=>BRD.pn(p,i);
const partOk=t=>!BRD.noParts.has(t)&&!(BRD.noI2C&&D[t]&&D[t].i2c)&&!(BRD.noSPI&&D[t]&&D[t].spi);

// A fresh copy of the emulator for every run. V8 optimises a function best while only one closure of it exists; with a new CPU object built
// by the same code at every Run, the hot code (step, exec, the bus, the peripherals' ticks) lost that and ran about 6 times slower from the
// second Run on (17 Dec 2026: blink 17.8 M cycles/s on the first Run, 3.0 on the next). Each copy is compiled from the emulator <script>'s
// own text, so copies share nothing; if that text cannot be found, the page's own CM3 / LPC1768 are used.
let ENG_SRC=null;
function pfEngine(){pfEngine.n=pfEngine.n||0;if(ENG_SRC==null){const s=[...document.scripts].find(x=>!x.src&&x.textContent.includes('function CortexM('));ENG_SRC=s?s.textContent:''}
 // (the comment with a counter makes each source unique: V8 caches the code of identical source text, and the copies would share it again)
 if(ENG_SRC)try{return new Function(ENG_SRC+'\n;return{CM3,LPC1768,STM32F411}\n//'+(++pfEngine.n))()}catch(e){console.warn('emulator copy: '+e.message)}
 return{CM3,LPC1768,STM32F411}}
