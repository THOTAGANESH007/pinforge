// ---------- Serial Monitor as a real terminal (a USB-serial adapter and a terminal program): it listens and sends at its own baud rate, chosen next to Send.
// Every character the chip sends is a frame on its TX line (start bit, data bits LSB first, parity bit if any, stop bits) at the chip's own bit time and format. The monitor samples that
// line like a UART receiver running at its rate and frame format (8N1 unless chosen next to the rate): within 3 % of each other (what real UARTs tolerate) it reads the characters; further apart it shows what a
// terminal shows (wrong characters, � for framing errors), with one note naming both rates. Typed text goes out one character time apart at the monitor's
// rate and reaches the chip garbled the same way if the chip listens at another rate.
const BAUDS=[1200,2400,4800,9600,19200,38400,57600,115200,230400,460800,921600];
// frame formats a terminal program offers: data bits, parity (N none, E even, O odd), stop bits
const FMTS=['8N1','8E1','8O1','8N2','7E1','7O1','7N1'];
let MONB=9600,MONF='8N1';
const TERM={r:[],warn:{}};
function termReset(){TERM.r=[0,1,2,3].map(()=>({fr:[],pos:0}));TERM.warn={}}
termReset();
const baudOk=(a,b)=>Math.abs(a/b-1)<=0.03;
const uartName=k=>BRD&&BRD.uartName?BRD.uartName(k):BRD&&BRD.id=='lpc1768'?'UART'+k:'USART'+(k+1);
// a format {n: data bits, par: 'N' | 'E' | 'O' | '1' (mark) | '0' (space), sb: stop bits}; written as 8N1, 7E1, 8M1 (parity forced to 1), 8S2 ...
const fmtOf=x=>typeof x=='string'?{n:+x[0],par:x[1],sb:+x.slice(2)}:x||{n:8,par:'N',sb:1};
const fmtName=f=>f.n+({'1':'M','0':'S'}[f.par]||f.par)+f.sb;
const parBit=(c,n,par)=>{if(par=='1')return 1;if(par=='0')return 0;let x=0;for(let i=0;i<n;i++)x^=(c>>i)&1;return par=='E'?x:x^1};
const fN=f=>f.n||8,fP=f=>f.par||'N';
// level of bit b of a frame: 0 start, 1..n data (LSB first), then the parity bit if any, then stop bits (high)
function fBit(f,b){const n=fN(f);if(b==0)return 0;if(b<=n)return (f.c>>(b-1))&1;if(b==n+1&&fP(f)!='N')return parBit(f.c,n,fP(f));return 1}
const fBits=f=>1+fN(f)+(fP(f)!='N'?1:0)+(f.sb||1);   // length in bit times
// line level at time x of a list of frames {t: start-bit time, bit: bit time, c: data bits, n, par, sb, e: end}
function termLevel(fr,x){for(const f of fr){if(x<f.t)return 1;if(x<f.e)return fBit(f,Math.floor((x-f.t)/f.bit))}return 1}
// the first high-to-low edge at or after pos (where a receiver detects a start bit)
function termFall(fr,pos){for(const f of fr){if(f.e<=pos)continue;if(f.t>=pos)return f.t;let lv=0;const last=1+fN(f)+(fP(f)!='N'?1:0);
 for(let b=1;b<=last+1;b++){const nl=fBit(f,b),x=f.t+b*f.bit;if(lv&&!nl&&x>=pos)return x;lv=nl}}return null}
// receive at bit time tb, in format rf (default 8N1), every frame whose stop bit is sampled by time H (the line is known up to H).
// out(value, framingError, parityError, parityBit, time of the stop-bit sample): what a UART receiver set to rf makes of the line
function termRun(r,tb,H,out,rf){rf=fmtOf(rf);const hasP=rf.par!='N',stop=1.5+rf.n+(hasP?1:0);
 for(;;){while(r.fr.length&&r.fr[0].e<=r.pos)r.fr.shift();
 const x=termFall(r.fr,r.pos);if(x===null||x+stop*tb>H)return;
 if(termLevel(r.fr,x+0.5*tb)){r.pos=x+0.5*tb;continue}   // too short to be a start bit
 let v=0;for(let i=0;i<rf.n;i++)v|=termLevel(r.fr,x+(1.5+i)*tb)<<i;
 const p=hasP?termLevel(r.fr,x+(1.5+rf.n)*tb):undefined;
 out(v,!termLevel(r.fr,x+stop*tb),hasP&&p!==parBit(v,rf.n,rf.par),p,x+stop*tb);r.pos=x+stop*tb}}
const termChar=(v,fe)=>fe?'�':v==10?'\n':v==13?'':v==9?'\t':v>=32&&v<127?String.fromCharCode(v):'�';
function termNote(m){const c=$('con');if(sbuf){c.textContent+=sbuf;sbuf=''}if(c.textContent&&!c.textContent.endsWith('\n'))c.textContent+='\n';log('⚠ '+m)}
// same frames on the wire? (more stop bits than the receiver needs are fine)
const sameFmt=(a,b)=>a.n==b.n&&a.par==b.par&&a.sb>=1;
const showRx=(v,fe,pe)=>sbuf+=termChar(v,fe||pe);
// a character leaves UART k: its start bit begins at t (s), bit = bit time (s), fmt = the chip's frame format (data bits in c)
// Only the console UART reaches the Serial Monitor (UART0 on the LPC1768, whose TXD0/RXD0 the mbed board wires to its USB serial port; USART1 on the Blue Pill),
// as on a real board: frames of the other UARTs appear on their TX pins (Logic Analyzer, oscilloscope) but not in the monitor.
function termTx(k,c,t,bit,fmt){if(k)return;const r=TERM.r[k];if(!r)return;const f=fmtOf(fmt),mf=fmtOf(MONF),bOk=baudOk(1/bit,MONB),fOk=sameFmt(f,mf);
 const len=fBits(f)*bit;
 if(bOk&&fOk&&!r.fr.length){r.pos=t+len;sbuf+=termChar(c,false);return}
 if(!bOk&&!TERM.warn[k]){TERM.warn[k]=1;termNote(uartName(k)+' sends at '+Math.round(1/bit)+' baud but the Serial Monitor listens at '+MONB+' baud, so the text arrives garbled, as on a real terminal. Set the monitor to the same rate (next to Send) or fix the divisor.')}
 if(bOk&&!fOk&&!TERM.warn['f'+k]){TERM.warn['f'+k]=1;termNote(uartName(k)+' sends '+fmtName(f)+' frames ('+f.n+' data bits, '+({N:'no parity',E:'even parity',O:'odd parity','1':'parity bit always 1','0':'parity bit always 0'}[f.par])+', '+f.sb+' stop bit'+(f.sb==1?'':'s')+') but the Serial Monitor is set to '+MONF+', so characters arrive wrong or as � (parity / framing errors), as on a real terminal. Choose the same format next to the baud rate, or fix the frame settings in your program.')}
 r.fr.push({t,bit,c,n:f.n,par:f.par,sb:f.sb,e:t+len});termRun(r,1/MONB,t+len,showRx,mf)}
// called as simulated time goes on: frames whose last sample time has passed are decoded
function termPoll(H){for(const r of TERM.r)if(r.fr.length)termRun(r,1/MONB,H,showRx,MONF)}
// typed text: one character every frame time at the monitor's rate and format, received by the chip at its own rate and format
function termSend(text){if(!M)return;const bitC=M.uartBit?M.uartBit(0):0,cps=M.sysclk(),tb=1/MONB,start=M.cy,mf=fmtOf(MONF);
 if(!bitC){termNote(uartName(0)+' is not set up to receive (no baud rate / not powered), so the characters are lost.');return}
 const cf=M.uartFmt?fmtOf(M.uartFmt(0)):fmtOf('8N1'),len=fBits(mf)*tb;
 const chipBaud=cps/bitC,fr=[...text].map((ch,i)=>({t:i*len,bit:tb,c:ch.charCodeAt(0)&((1<<mf.n)-1),n:mf.n,par:mf.par,sb:mf.sb,e:(i+1)*len}));
 const at=(s,f)=>(M.schedRT||M.schedExt||M.sched)(start+Math.max(1,Math.round(s*cps)),()=>{if(M)f()});   // the PC sends in real time
 const bOk=baudOk(chipBaud,MONB),fOk=sameFmt(mf,cf);
 if(bOk&&fOk){fr.forEach(f=>at(f.e,()=>M.rxByte(0,f.c,mf.par!='N'?parBit(f.c,mf.n,mf.par):undefined)));return}
 if(!bOk&&!TERM.warn.rx){TERM.warn.rx=1;termNote(uartName(0)+' listens at '+Math.round(chipBaud)+' baud but the Serial Monitor sends at '+MONB+' baud, so the program receives wrong characters.')}
 if(bOk&&!fOk&&!TERM.warn.rxf){TERM.warn.rxf=1;termNote(uartName(0)+' expects '+fmtName(cf)+' frames but the Serial Monitor sends '+MONF+', so the program receives wrong characters or parity / framing errors.')}
 const r={fr,pos:0};termRun(r,1/chipBaud,1e9,(v,fe,pe,p,ts)=>at(ts,()=>M.rxByte(0,v,p,fe)),cf)}   // the chip gets each character with its parity bit and framing error
// the rate itself: per board (remembered), and each example sets the rate its program uses
function setBaud(b,remember){MONB=+b||9600;const s=$('sbaud');if(s)s.value=String(MONB);if(remember&&BRD){try{localStorage.setItem('pf-baud-'+BRD.id,String(MONB))}catch(e){}}}
function setFmt(f,remember){MONF=FMTS.includes(f)?f:'8N1';const s=$('sfmt');if(s)s.value=MONF;if(remember&&BRD){try{localStorage.setItem('pf-fmt-'+BRD.id,MONF)}catch(e){}}}
function boardFmt(){let f=null;try{f=localStorage.getItem('pf-fmt-'+BRD.id)}catch(e){}return FMTS.includes(f)?f:'8N1'}
function boardBaud(){let b=null;try{b=localStorage.getItem('pf-baud-'+BRD.id)}catch(e){}return +b||BRD.baud||9600}
(()=>{const s=$('sbaud');if(!s)return;s.innerHTML=BAUDS.map(b=>'<option value="'+b+'">'+b+' baud</option>').join('');s.onchange=()=>setBaud(s.value,true);setBaud(typeof BRD!='undefined'&&BRD?boardBaud():MONB)})();   // the starting board's rate (an example loaded later sets its own)
(()=>{const s=$('sfmt');if(!s)return;s.innerHTML=FMTS.map(f=>'<option value="'+f+'">'+f+'</option>').join('');s.onchange=()=>setFmt(s.value,true);setFmt(typeof BRD!='undefined'&&BRD?boardFmt():MONF)})();   // the frame format (8N1 unless chosen)
