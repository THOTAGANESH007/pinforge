// Board pin names on the circuit (pin-tags.js): every board pin's name as plain text (not on the LPC1768, which keeps its own print: user, 27 Dec 2026), readable at 100 % zoom, no name touching another
// name or a pin; the NUCLEO shows what the real board prints (the Arduino headers' silkscreen: SCK/D13, A0, +3V3 ..., in its blue and
// font; nothing beside the Morpho headers); the board's own tiny print is hidden meanwhile; the pin under the mouse grows a highlighted
// 12 px tag (a printed name adds the chip's pin: "SCK/D13 · PA5"); the white NUCLEO board has a clear edge on the light canvas.
const {load}=require('./harness');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,500)));if(c)P++;else fails++};
(async()=>{
 const T=await load();const J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 // screen pixels per circuit unit at 100 % in a 1536 x 864 window, Circuit tab (measured in Chrome), and on a 1366 x 768 one
 const SC={bluepill:[0.825,0.67],lpc1768:[1.269,1.03],nucleo:[0.594,0.483]},MIN={bluepill:10,lpc1768:10,nucleo:8};
 for(const b of ['bluepill','lpc1768','nucleo']){
  T.ev(`setBoard("${b}")`);T.ev('draw()');
  if(J('!!BRD.ownPrint')){   // the LPC1768 keeps its own print (user, 27 Dec 2026: the big names on it looked awkward); only the pin under the mouse gets a tag
   ck(`${b}: no plain names over the board, its own print shown as before (no #cvl names, .pn-art visible)`,J('document.querySelectorAll("#cvl > text").length')==0&&!J('cv.classList.contains("pn-on")')&&J('document.querySelectorAll(".pn-art").length')>0&&J('[...document.querySelectorAll(".pn-art")].every(e=>getComputedStyle(e).display!="none")'));
   continue}
  const n=J('BN.length'),want=J('BN.filter(p=>BRD.print?BRD.print(p.id):true).length'),shown=J('[...document.querySelectorAll("#cvl > text")].map(t=>t.textContent)');
  ck(`${b}: ${want} pin names shown${want<n?` (the ${n-want} on headers the real board leaves unnamed: none)`:''}, plain text (no boxes), always (no click needed)`,shown.length==want&&J('document.querySelectorAll("#cvl rect").length')==0,shown.length);
  ck(`  the board's own tiny printed names are hidden meanwhile`,J('cv.classList.contains("pn-on")')&&J('document.querySelectorAll(".pn-art").length')>0&&J('[...document.querySelectorAll(".pn-art")].every(e=>getComputedStyle(e).display=="none")'));
  ck(`  each name reads what is printed there (${b=='nucleo'?'the real board\'s silkscreen':'the pin\'s name'})`,J(`(()=>{const L=ptBoardLayout(1);return BN.every(p=>{const want=BRD.print?BRD.print(p.id):(p.l||ptName(p.id)),t=L.tags.find(t=>t.n==BID+':'+p.id);return want?t&&t.text==want:!t})})()`));
  for(const s of [...SC[b],2]){
   const r=J(`(()=>{const L=ptBoardLayout(${s}),T=L.tags,hit=(a,b)=>a.x0<b.x0+b.w&&b.x0<a.x0+a.w&&a.y0<b.y0+b.h&&b.y0<a.y0+a.h;let tt=0,tp=0;
    for(let i=0;i<T.length;i++){for(let j=i+1;j<T.length;j++)if(hit(T[i],T[j]))tt++;
     for(const p of BN){if(BID+':'+p.id==T[i].n)continue;if(hit(T[i],{x0:p.x-4.5,y0:p.y-4.5,w:9,h:9}))tp++}}
    return{tt,tp,px:L.F*${s},one:new Set(T.map(t=>t.n)).size==T.length&&T.length==${want}}})()`);
   ck(`  at ${s} px per unit: no name touches another name or any pin (named or not), one name per named pin, ${r.px.toFixed(1)} px text`,r.tt==0&&r.tp==0&&r.one,JSON.stringify(r));
  }
  const px=J(`ptBoardLayout(${SC[b][0]}).F*${SC[b][0]}`);
  ck(`  at 100 % zoom (1536 x 864 window) the names are ${MIN[b]} px or more`,px>=MIN[b]-.05,px);
 }
 // where the names go
 T.ev('setBoard("bluepill")');
 const bp=J(`(()=>{const L=ptBoardLayout(0.825),g=id=>L.tags.find(t=>t.n==BID+':'+id),p=id=>BN.find(q=>q.id==id);return{pb12:[g('PB12').x0,p('PB12').x],pb11:[g('PB11').x0+g('PB11').w,p('PB11').x]}})()`);
 ck('Blue Pill: the names sit on the board, inside the two pin columns (where it prints them, clear of the wires)',bp.pb12[0]>bp.pb12[1]&&bp.pb11[0]<bp.pb11[1],JSON.stringify(bp));
 T.ev('setBoard("nucleo");draw()');
 const nu=J(`(()=>{const L=ptBoardLayout(0.594),g=id=>L.tags.find(t=>t.n==BID+':'+id);return{tags:L.tags.map(t=>t.text),morpho:L.tags.filter(t=>t.px<=80||t.px>=540).length,a0:g('PA0.2'),d13:g('PA5.2'),d11:g('PA7.2'),ioref:g('3V3.6')}})()`);
 ck('NUCLEO: the Arduino headers read as the real board prints them (SCL/D15 … RX/D0, NC IOREF RESET +3V3 +5V GND GND VIN, A0 … A5)',nu.tags.join(' ')=='NC IOREF RESET +3V3 +5V GND GND VIN A0 A1 A2 A3 A4 A5 SCL/D15 SDA/D14 AVDD GND SCK/D13 MISO/D12 PWM/MOSI/D11 PWM/CS/D10 PWM/D9 D8 D7 PWM/D6 PWM/D5 D4 PWM/D3 D2 TX/D1 RX/D0',nu.tags.join(' '));
 ck('  the Morpho headers CN7 / CN10 have no names beside them, at any zoom (the real board prints none)',nu.morpho==0&&J('ptBoardLayout(3).tags.filter(t=>t.px<=80||t.px>=540).length')==0);
 ck('  CN6 / CN8 names to the right of their pins, CN5 / CN9 names to the left, on the board and clear of the headers\' plastic',!!(nu.a0&&nu.ioref&&nu.d13&&nu.d11)&&nu.a0.x0>=130&&nu.ioref.x0>=130&&nu.d13.x0+nu.d13.w<=490&&nu.d11.x0+nu.d11.w<=490&&nu.d11.x0>J('BRD.pcb[0]'),JSON.stringify([nu.a0,nu.ioref,nu.d13,nu.d11]));
 const ink=J('[...document.querySelectorAll("#cvl > text")].map(t=>[t.getAttribute("fill"),t.getAttribute("style")||""])');
 ck('  in the board\'s silkscreen blue and font (Arial), with a white halo',ink.length==32&&ink.every(x=>x[0]=='#2d6fd0'&&/font-family:\s*Arial/.test(x[1]))&&J('[...document.querySelectorAll("#cvl > text")].every(t=>t.getAttribute("stroke")=="#ffffff")'),JSON.stringify(ink.slice(0,3)));
 // the pin under the mouse
 const mv=(sel,type)=>T.ev(`(()=>{const el=${sel?`document.querySelector('${sel}')`:'cv'};el.dispatchEvent(new MouseEvent('${type}',{bubbles:true,clientX:5,clientY:5}))})()`);
 const lit=()=>J('[...document.querySelectorAll("#cvt .pt-on text")].map(t=>t.textContent).join()');
 mv('#cvd .pin[data-n="nucleo:PA5.2"]','pointermove');
 ck('the mouse over D13: its printed name grows into a highlighted 12 px tag with the chip\'s pin, "SCK/D13 · PA5", and a ring marks the pin',J('PT.hover')=='nucleo:PA5.2'&&lit()=='SCK/D13 · PA5'&&Math.abs(J('+document.querySelector("#cvt .pt-on text").getAttribute("font-size")')-12)<.01&&J('!!document.querySelector("#cvt .pt-ring")'),lit());
 ck('  only that one is lit (the other PA5, on CN10, is a different pin of the same signal); its small name gives way to the tag',J('document.querySelectorAll("#cvt .pt-on").length')==1&&J('document.querySelectorAll("#cvl > text").length')==31);
 mv('#cvd .pin[data-n="nucleo:3V3.6"]','pointermove');
 ck('  the mouse over IOREF (a supply pin): just "IOREF"',lit()=='IOREF',lit());
 mv('#cvd .pin[data-n="nucleo:PC10"]','pointermove');
 ck('the mouse over a Morpho pin (CN7 PC10), with no name printed: its name shows as the highlighted tag',lit()=='PC10'&&J('!!document.querySelector("#cvt .pt-ring")'),lit());
 mv(null,'pointerleave');
 ck('  the mouse leaves the canvas: nothing lit, all names back',J('PT.hover')==null&&J('document.querySelectorAll("#cvt .pt-on").length')==0&&!J('!!document.querySelector("#cvt .pt-ring")')&&J('document.querySelectorAll("#cvl > text").length')==32);
 T.ev('parts.push({id:"led1",type:"led",x:660,y:120,rot:0,attrs:{color:"red"}});ver++;draw()');
 mv('#cvd .pin[data-n="led1:A"]','pointermove');
 ck('the mouse over a part\'s pin: its name shows, lit',lit()=='A',J('document.getElementById("cvt").textContent'));
 mv(null,'pointerleave');
 T.ev('PT.hold={n:"nucleo:PA5.2",x:0,y:0};ptDraw()');const big=J('document.querySelector("#cvt .pt-hi")?document.querySelector("#cvt .pt-hi").textContent:""');T.ev('PT.hold=null;ptDraw()');
 ck('a board pin held down still shows the big tag with its functions',/PA5/.test(big)&&/SPI1_SCK|TIM2_CH1|D13|LD2/.test(big),big);
 // contrast and colours
 const bg=J('$("cvb").innerHTML');
 ck('the white NUCLEO board has a clear dark edge and a shadow (it stood out too little on the light canvas)',/stroke="#5f6b75" stroke-width="3.5" filter="url\(#nu-sh\)"/.test(bg)&&/<feDropShadow[^>]*flood-opacity=".42"/i.test(bg));
 {T.ev('setBoard("lpc1768");draw()');
  mv('#cvd .pin[data-n="lpc1768:P0.0"]','pointermove');
  ck('the LPC1768: the mouse over P0.0 lights a 12 px "P0.0" tag and a ring; still no plain names over the board',lit()=='P0.0'&&J('!!document.querySelector("#cvt .pt-ring")')&&Math.abs(J('+document.querySelector("#cvt .pt-on text").getAttribute("font-size")')*J('ptScale()')-12)<.01&&J('document.querySelectorAll("#cvl > text").length')==0,lit());
  mv(null,'pointerleave');
  ck('  the mouse leaves: nothing lit, the board\'s own print still shown',J('document.querySelectorAll("#cvt .pt-on").length')==0&&J('[...document.querySelectorAll(".pn-art")].every(e=>getComputedStyle(e).display!="none")'))}
 ck('no page errors',T.errs.length==0,T.errs.join('\n'));
 console.log(`${P} passed, ${fails} failed`);process.exit(fails?1:0)})();
