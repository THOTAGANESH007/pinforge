// ===================== SPI bus: SSP0 / SSP1 master <-> parts, chip select, waveforms =====================
// A part is registered with regSpi(type, spec). Besides the usual part fields (name, vmin / vmax, attrs, svg, box, pins, cat, wk, ins, drive ...) the spec has
//   spi:{sck:'PIN', mosi:'PIN'|null, miso:'PIN'|null, cs:'PIN'|null, csActive:0|1, latch:'PIN'|null, modes:[0,3], maxHz:(p,vdd)=>Hz|null}
// and the protocol hooks (all run at exact CPU cycles, nothing is polled):
//   reply(p,st,o)   frame the part puts on MISO while the master sends o.out (o = {bits, cpol, cpha, bc, out, hz, idleLv()}); only for parts with a miso pin; no state changes here; null = output is high impedance
//   recv(p,st,w,o)  the frame has been clocked in completely (called at the end of the frame, and only if the part was still selected then)
//   idleClk(p,st,o)  optional: a frame was clocked while the part was NOT selected (an SD card counts its wake-up clocks);
//   csOn / csOff(p,st)   chip select goes active / inactive;   onLatch(p,st)  rising edge of the latch pin (74HC595 RCLK, MAX7219 LOAD)
// A part answers only if it is powered, its chip select (if it has one) is active and the SPI mode and clock speed are inside its data sheet limits;
// several selected parts that drive MISO at once are reported (wired-AND), like on a real bus. The chip itself reads the MISO pin (pull-up) when no part answers.
// Wrong mode or too fast a clock make the part ignore the frame and answer nothing useful (a real part returns garbage; the exact garbage depends on the part and is not modelled).
let SPION={},SPLS={};
const spiPinIds=k=>BRD.spiPins?BRD.spiPins(k):null;
const spiNm=k=>BRD.spiName?BRD.spiName(k):k==2?'SPI':'SSP'+k;   // LPC1768: SSP0 / SSP1, port 2 is the legacy SPI (it does not drive SSEL: an input there)
// register hints in the messages, per chip (LPC1768 SSP: CR0 / CPSR; STM32F1 SPI: CR1)
const spiHint=w=>(BRD.spiHint||{mode:'CR0.CPOL / CR0.CPHA',slow:'increase CPSDVSR / SCR',busy:'SSP BSY = 0'})[w];
function regSpi(ty,sp){sp.nobus=1;sp.evt=1;I2CD[ty]=sp;D[ty]={t:sp.wk,i2c:0,spi:1,lblb:1,pins:sp.pins,box:sp.box};CAT.push([ty,sp.cat,sp.group||'SPI devices']);DEVDRAW[ty]=t=>sp.svg(t,devPower(t));DEVPOS[ty]=sp.pos||[420,140];
 DEVT[ty]=(p,st,t)=>spiTick(p,st,sp)}
const spiTouch=()=>{ver++;if(M&&M.setPin)M.setPin();scSample();rdraw()};
// a part that drives no net (display, ADC, card, flash) only needs a repaint after a frame: spiTouch() would make the simulator re-evaluate the level of every pin of the circuit for every byte (about 70 % of the run time of a TFT example)
const spiShow=()=>{scSample();rdraw()};
const spiLv=(p,pin)=>pin?lvl(p.id+':'+pin):null;
// chip select / latch edges, seen whenever a pin of the circuit changes
function spiTick(p,st,d){if(!M)return;const s=d.spi,pw=devPower(p);if(!pw.on){st.csv=undefined;st.lv=undefined;return}
 if(s.cs){const v=spiLv(p,s.cs),pv=st.csv;st.csv=v;
  if(pv!==undefined&&pv!==v){if(v===s.csActive){if(d.csOn)d.csOn(p,st)}else if(pv===s.csActive&&v!==null){if(st.fr&&M.cy<st.fr.end)st.fr.cut=true;if(d.csOff)d.csOff(p,st)}}}
 if(s.latch){const v=spiLv(p,s.latch),pv=st.lv;st.lv=v;if(pv===0&&v===1&&d.onLatch)d.onLatch(p,st)}
 if(d.tick)d.tick(p,st,devNow())}
function spiDevsOn(k){const pp=spiPinIds(k);if(!pp)return[];const key='sp'+k+Object.values(pp).join();if(I2CC[key])return I2CC[key];const f=netf();
 return I2CC[key]=parts.filter(p=>{const d=I2CD[p.type];return d&&d.spi&&sigSame(f,f(BID+':'+pp.sck),f(p.id+':'+d.spi.sck))})}   // sigSame: also through a level shifter
// logic analyzer / scope waveform of one frame on SCK, MOSI and MISO (and SSEL when the pin is switched to SSEL), drawn as in the user manual (figures 77-80), SPI format:
// SSEL falls at the start; CPHA = 0: data is valid half a bit later and the first (capture) edge of SCK comes one bit after the start; CPHA = 1: data and the first SCK edge come half a bit after the start, capture is on the second edge;
// SSEL rises one bit time after the last capture (HOST.spiEnd), and stays low between back-to-back words of a CPHA = 1 burst. The analyzer shows the synthesized edges, polling is switched off for these pins.
const spiSet=(n,t,v)=>{t=Math.max(t,SPLS[n]||0);SPLS[n]=t;laRec(n,t,v)};
const spiCT=c=>simT+(c-tickC0)/tickClk;
function spiWave(k,o,pp,rx){if(o.frf!==0)return;const t0=spiCT(o.cy),tb=o.bc/tickClk,hb=tb/2,idle=o.cpol,nm={sck:'SCK',mosi:'MOSI',miso:'MISO',ssel:'SSEL'},ss=k!=2&&!BRD.spiNssPin&&!!(S[pp.ssel]&&S[pp.ssel].af);   // spiNssPin: the chip drives its NSS pin itself (STM32 SSOE)
 ['sck','mosi','miso'].concat(ss?['ssel']:[]).forEach(r=>{SPION[pp[r]]=1;LANAME[pp[r]]=pp[r]+' · '+spiNm(k)+' '+nm[r]});
 if(!SPLS.init){SPLS.init=1;spiSet(pp.sck,Math.max(0,t0-1e-6),idle);if(ss)spiSet(pp.ssel,Math.max(0,t0-1e-6),1)}
 if(ss&&!o.cont)spiSet(pp.ssel,t0,0);
 for(let i=0;i<o.bits;i++){const sh=o.bits-1-i,mo=(o.out>>sh)&1,mi=(rx>>sh)&1,d=t0+hb+i*tb;
  if(o.cpha==0){spiSet(pp.mosi,d,mo);spiSet(pp.miso,i==0&&!o.cont?t0:d,mi);spiSet(pp.sck,t0+(i+1)*tb,idle^1);spiSet(pp.sck,t0+(i+1)*tb+hb,idle)}
  else{spiSet(pp.sck,d,idle^1);spiSet(pp.mosi,d,mo);spiSet(pp.miso,d,mi);spiSet(pp.sck,t0+(i+1)*tb,idle)}}}
// SSEL is released one bit time after the last capture (or the burst ends)
HOST.spiEnd=function(k,o){const pp=spiPinIds(k);if(k!=2&&!BRD.spiNssPin&&pp&&S[pp.ssel]&&S[pp.ssel].af)spiSet(pp.ssel,spiCT(o.cy),1)};
// the chip calls this when a master frame starts; the return value is what the bus presents on MISO (undefined: nobody drives it)
HOST.spiXfer=function(k,o){const pp=spiPinIds(k);if(!pp||!M)return undefined;
 const hz=M.sysclk()/o.bc,mode=(o.cpol<<1)|o.cpha,f=netf(),end=o.cy+o.bits*o.bc;o.hz=hz;o.idleLv=()=>spiPull(pp.miso);   // idleLv: the level of an undriven MISO (for bits a part leaves high impedance)
 const asw=[pp.sck,pp.mosi].every(n=>S[n]&&S[n].af);   // the pins must really be switched to the SSP (PINSEL)
 let rx=null,n=0;const hit=[];
 for(const p of spiDevsOn(k)){const d=I2CD[p.type],s=d.spi,st=devOf(p),pw=devPower(p);if(!pw.on)continue;
  if(s.cs){const v=spiLv(p,s.cs);if(v===null){swarn(st,'cs',p.id+' ('+d.name+'): its '+s.cs+' pin is not connected to anything, so the part never sees a chip select and ignores the bus');continue}if(v!==s.csActive){if(d.idleClk)d.idleClk(p,st,o);continue}}
  const via=(sigReach(f,f(BID+':'+pp.sck)).find(q=>q.r===f(p.id+':'+s.sck))||{via:[]}).via,blim=via.reduce((m,q)=>Math.min(m,I2CD[q.type].sigMaxHz?I2CD[q.type].sigMaxHz(q):Infinity),Infinity);
  if(hz>blim*1.02){swarn(st,'brhz',p.id+' ('+d.name+'): SCK runs at '+(hz/1e6).toFixed(2)+' MHz through '+via.map(q=>q.id+' ('+I2CD[q.type].name+')').join(', ')+', which passes at most '+(blim/1e6).toFixed(2)+' MHz: its edges are too slow there. '+spiHint('slow')+'. A real part returns garbage');continue}
  if(s.mosi&&!sigSame(f,f(BID+':'+pp.mosi),f(p.id+':'+s.mosi))){swarn(st,'mosi',p.id+' ('+d.name+'): '+s.mosi+' is not connected to the MOSI pin of '+spiNm(k)+' ('+pp.mosi+'), the part receives nothing');continue}
  if(o.frf!==0){swarn(st,'frf',p.id+' ('+d.name+'): '+spiNm(k)+' is set to the '+(o.frf==1?'TI synchronous serial':'Microwire')+' frame format; this part speaks SPI (CR0.FRF = 0) and ignores the frame');continue}
  if(!s.modes.includes(mode)){swarn(st,'mode',p.id+' ('+d.name+'): SPI mode '+mode+' (CPOL = '+o.cpol+', CPHA = '+o.cpha+') is not supported, the part needs mode '+s.modes.join(' or ')+'. Set '+spiHint('mode')+'; a real part returns garbage here');continue}
  const lim=s.maxHz?s.maxHz(p,pw.v):null;if(lim&&hz>lim*1.02){swarn(st,'hz',p.id+' ('+d.name+'): SCK runs at '+(hz/1e6).toFixed(2)+' MHz but the part allows at most '+(lim/1e6).toFixed(2)+' MHz at '+pw.v+' V: '+spiHint('slow')+'. A real part returns garbage');continue}
  hit.push(p);
  if(s.miso&&sigSame(f,f(BID+':'+pp.miso),f(p.id+':'+s.miso))&&d.reply){const r=d.reply(p,st,o);if(r!=null){const w=r&((1<<o.bits)-1);rx=rx===null?w:(rx&w);n++}}}
 // another SPI of the same chip in slave mode on the same wires (ST's SPI_OneBoard examples): it gets the frame and may answer
 if(asw)for(const r of chipSpiSlaves(k,o,pp,f,end)){rx=rx===null?r:(rx&r);n++}
 // a wire from the chip's own MOSI to its MISO (the usual first SPI test): with no part driving MISO the chip reads back what it sends
 if(rx===null&&asw&&o.tx!==false&&pp.miso&&pp.mosi&&sigSame(f,f(BID+':'+pp.mosi),f(BID+':'+pp.miso)))rx=o.out&((1<<o.bits)-1);
 if(n>1)swarn(devOf({id:'spi'+k}),'mult',spiNm(k)+': '+n+' selected parts drive MISO at the same time; on real hardware this is bus contention (each chip select must be unique and only one part may be selected)');
 if(asw)spiWave(k,o,pp,rx===null?(spiPull(pp.miso)?(1<<o.bits)-1:0):rx);
 // the parts get the frame when its last bit has been clocked; deselecting before that cuts the frame
 hit.forEach(p=>{const d=I2CD[p.type],st=devOf(p);st.fr={end,cut:false};
  if(d.recv)(M.schedExt||M.sched)(end,()=>{const fr=st.fr;if(!fr||fr.end!==end)return;st.fr=null;if(fr.cut)return;d.recv(p,st,o.out&((1<<o.bits)-1),o);if(d.drives)spiTouch();else spiShow()})});
 return rx===null?undefined:rx};
// slaves on the chip itself: SPI k2 (SPE = 1, MSTR = 0, selected) whose SCK is wired to the master's SCK. The slave reads the master's MOSI
// (on its MOSI, or on MISO in bidirectional mode); what it sends goes back to the master if its output pin is wired to the master's input.
// Returns the frames the slaves put on the master's input.
function chipSpiSlaves(k,o,pp,f,end){const out=[];if(!M||!M.spiSlaveInfo||!M.spis)return out;const ws=devOf({id:'spi'+k}),mnm=spiNm(k),n=o.bits,all=(1<<n)-1;
 for(let k2=0;k2<M.spis.length;k2++){if(k2===k)continue;const q=spiPinIds(k2),sl=q&&M.spiSlaveInfo(k2);if(!sl||!q.sck||!sigSame(f,f(BID+':'+pp.sck),f(BID+':'+q.sck)))continue;
  const inOk=sl.inp&&q[sl.inp]&&o.tx!==false&&sigSame(f,f(BID+':'+pp.mosi),f(BID+':'+q[sl.inp]));
  const mIn=pp[o.inPin||'miso'],drv=sl.out&&q[sl.out]&&S[q[sl.out]]&&S[q[sl.out]].af&&mIn&&sigSame(f,f(BID+':'+q[sl.out]),f(BID+':'+mIn));
  let bad=false;
  if(sl.cpol!==o.cpol||sl.cpha!==o.cpha){bad=true;swarn(ws,'smode'+k2,mnm+' and '+sl.name+' use different SPI modes (master CPOL = '+o.cpol+', CPHA = '+o.cpha+'; slave CPOL = '+sl.cpol+', CPHA = '+sl.cpha+'): the slave samples on the wrong edge and reads shifted bits. Set CPOL and CPHA the same on both.')}
  if(sl.bits!==n)swarn(ws,'sbits'+k2,mnm+' sends '+n+'-bit frames but '+sl.name+' expects '+sl.bits+'-bit frames (DFF): set DFF the same on both.');
  if(o.hz>sl.maxHz*1.02){bad=true;swarn(ws,'shz'+k2,mnm+' clocks at '+(o.hz/1e6).toFixed(2)+' MHz but '+sl.name+' as a slave follows at most f_PCLK / 2 = '+(sl.maxHz/1e6).toFixed(2)+' MHz: it reads wrong bits. Raise BR on the master.')}
  if(sl.inp&&!inOk&&o.tx!==false)swarn(ws,'sdat'+k2,sl.name+' (slave) shares SCK with '+mnm+' but its '+(sl.inp==='miso'?'MISO (its data line in bidirectional mode)':'MOSI')+' pin '+q[sl.inp]+' is not wired to '+mnm+' MOSI ('+pp.mosi+'): it receives nothing useful.');
  const st=M.spiSlaveStart(k2,!!sl.out);
  let w=inOk?o.out&all:(spiPull(q[sl.inp]||q.mosi)?all:0);if(bad)w=(w>>>1)&all;
  (M.schedExt||M.sched)(end,()=>M.spiSlaveEnd(k2,w,!!sl.inp,st.g));
  if(drv)out.push(bad?(st.out>>>1)&all:st.out&all)}
 return out}
// level the chip sees on MISO when no part drives it (pull-up from PINMODE, or the circuit)
const spiPull=n=>{const pi=BRD.parse(n);return pi?(HOST.readPin(pi[0],pi[1],2,1)?1:0):0};
