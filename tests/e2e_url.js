// The simulator's link to the website (site-link.js): start settings from the URL (board, example, blank project, name), the theme switch.
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(!c)fails++};
(async()=>{
 const T=await load();const J=js=>{const r=T.ev(`JSON.stringify((()=>{${js}})())`);return r===undefined?null:JSON.parse(r)};
 const st=()=>J('return {board:BRD.id,ex:EXCUR,exId:(EXS[EXCUR]||{}).id,src:FW.src,bytes:!!FW.bytes,dirty:!!FW.dirty,name:$("pname").textContent,title:document.title,parts:parts.map(p=>p.type).join(),run:run}');
 ck('no URL settings: Blue Pill and the first example, "Playground", no examples menu (examples are on the Community page)',(s=>s.board==='bluepill'&&s.exId==='hdr'&&s.name==='Playground')(st())&&T.ev('document.getElementById("ex")')===null,JSON.stringify(st()));
 T.ev('urlStart(new URLSearchParams("board=lpc1768"))');
 ck('board=lpc1768 switches to the LPC1768 and its first example',(s=>s.board==='lpc1768'&&s.exId==='lpc_start'&&s.bytes)(st()),JSON.stringify(st()));
 T.ev('urlStart(new URLSearchParams("example=lcd_clock"))');
 ck('example=lcd_clock (a Blue Pill example, as Community links it) switches back to the Blue Pill and loads it, with its circuit, named after it',(s=>s.board==='bluepill'&&s.exId==='lcd_clock'&&s.bytes&&/lcd/.test(s.parts)&&s.name===T.ev('EXS.find(e=>e.id=="lcd_clock").title.split(": ")[0]'))(st()),JSON.stringify(st()));
 T.ev('urlStart(new URLSearchParams("board=lpc1768&example=lpc_spi_tft&name=TFT%20demo"))');
 ck('board + example + name: the example opens and the project name shows in the header and the tab title',(s=>s.board==='lpc1768'&&s.exId==='lpc_spi_tft'&&s.name==='TFT demo'&&s.title==='TFT demo · PinForge')(st()),JSON.stringify(st()));
 T.ev('urlStart(new URLSearchParams("board=bluepill&example=lpc_start"))');
 ck('an example from the other board is ignored: the board asked for wins',(s=>s.board==='bluepill'&&s.exId==='hdr')(st()),JSON.stringify(st()));
 T.ev('urlStart(new URLSearchParams("board=bluepill&start=blank"))');
 ck('Blue Pill blank project: the "blank" example',(s=>s.board==='bluepill'&&s.exId==='blank')(st()),JSON.stringify(st()));
 T.ev('urlStart(new URLSearchParams("board=lpc1768&start=blank"))');
 const b=st();
 ck('LPC1768 blank project: an empty main.c with lpc17xx.h, no parts, nothing built yet (Run waits for Build)',b.board==='lpc1768'&&/#include "lpc17xx.h"/.test(b.src)&&/int main\(void\)/.test(b.src)&&!b.bytes&&b.dirty&&b.parts===''&&b.name==='Blank project'&&b.ex===-1,JSON.stringify(b));
 T.ev('doRun()');ck('LPC1768 blank project: Run does nothing before a build',T.ev('run')===false);
 T.ev('urlStart(new URLSearchParams("board=nope&example=nope&name="))');
 ck('unknown board / example and an empty name change nothing',(s=>s.board==='lpc1768'&&s.name==='Blank project'&&s.ex===-1)(st()),JSON.stringify(st()));
 T.ev('urlStart(new URLSearchParams("name="+"x".repeat(200)))');ck('a long name is cut to 60 characters',T.ev('$("pname").textContent.length')===60);
 // theme
 T.ev('document.documentElement.setAttribute("data-pf-theme","light");pfThemeLabel()');
 ck('theme: the toggle says it switches to dark',T.ev('$("thm").getAttribute("aria-label")')==='Switch to the dark theme');
 T.ev('$("thm").click()');
 ck('theme: clicking the toggle switches the page to dark and says it switches back',T.ev('document.documentElement.getAttribute("data-pf-theme")')==='dark'&&T.ev('$("thm").getAttribute("aria-label")')==='Switch to the light theme');
 ck('theme: the choice is stored for the website pages too (localStorage pf-theme), when storage works',T.ev('(()=>{try{return localStorage.getItem("pf-theme")}catch(e){return "dark"}})()')==='dark');
 ck('theme: the logic analyzer uses the dark colours in dark and the light ones in light',(()=>{const d=T.ev('laPal().name');T.ev('pfSetTheme("light")');const l=T.ev('laPal().name');return d!==l&&l==='#10201a'})());
 T.ev('if(run)stopSim();loadExample(EXS.findIndex(e=>e.id=="blink"))');T.ev('$("bDebug").click()');
 ck('Debug starts the debugger on this page (paused, debug screen shown)',T.ev('DBG.on&&DBG.paused&&document.body.classList.contains("dbg")'));T.ev('dbgStop()');
 ck('the logo goes back to the website home page',T.ev('document.querySelector("#top .logo").getAttribute("href")')==='/');
 console.log(fails?fails+' FAILED':'ALL PASSED');process.exit(fails?1:0)})().catch(e=>{console.log('FAIL crashed: '+e.message);process.exit(1)});
